<?php

use App\Enums\AccountType;
use App\Enums\TeacherPermission;
use App\Enums\UserType;
use App\Models\Chapter;
use App\Models\Medium;
use App\Models\MockTestAssignment;
use App\Models\MockTestAttempt;
use App\Models\MockTestStudent;
use App\Models\Pattern;
use App\Models\Question;
use App\Models\QuestionType;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\Subscription;
use App\Models\User;
use App\Support\Questions\QuestionTypeSchemaRegistry;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->customer = User::factory()->create([
        'user_type' => UserType::Customer,
        'account_type' => AccountType::Paid,
    ]);
    $this->subscription = mockTestSubscription($this->customer);
    $this->curriculum = Pattern::create(['name' => 'Federal', 'short_name' => 'Federal', 'status' => 1]);
    $this->grade = SchoolClass::create(['name' => 'Class 9', 'status' => 1]);
    $this->subject = Subject::create([
        'name_eng' => 'Mathematics', 'name_ur' => 'ریاضی', 'subject_type' => 'chapter-wise', 'status' => 1,
    ]);
    $scope = [
        'pattern_id' => $this->curriculum->id,
        'class_id' => $this->grade->id,
        'subject_id' => $this->subject->id,
    ];
    DB::table('pattern_classes')->insert(collect($scope)->except('subject_id')->all());
    DB::table('class_subjects')->insert($scope);

    $this->chapter = Chapter::create($scope + ['name' => 'Algebra', 'name_ur' => 'الجبرا', 'chapter_number' => 1, 'status' => 1]);
    $this->emptyChapter = Chapter::create($scope + ['name' => 'Geometry', 'chapter_number' => 2, 'status' => 1]);
    $this->path = "/mock-tests/tests?curriculum={$this->curriculum->id}&class={$this->grade->id}&subject={$this->subject->id}";
});

function mockTestSubscription(User $customer): Subscription
{
    return Subscription::create([
        'user_id' => $customer->id,
        'name' => 'School plan',
        'allow_mock_tests' => true,
        'amount' => '1000.00',
        'started_at' => now()->subDay(),
        'duration' => 365,
        'expired_at' => now()->addYear(),
        'status' => 'active',
        'created_by' => $customer->id,
    ]);
}

it('requires a current mock tests add-on for the picker and direct attempt creation', function () {
    $start = "/mock-tests/chapters/{$this->chapter->id}/attempts";
    $this->actingAs($this->customer);

    $this->subscription->update(['allow_mock_tests' => false, 'allow_online_mcq_tests' => true]);
    $this->get('/mock-tests')->assertForbidden()->assertInertia(fn (Assert $page) => $page
        ->component('customer/blocked')
        ->where('auth.school_context.allow_mock_tests', false));
    $this->get('/mock-tests/portal/school')->assertForbidden();
    $this->get('/mock-tests/tests')->assertForbidden();
    $this->postJson($start)->assertForbidden();

    $this->subscription->update(['allow_mock_tests' => true, 'started_at' => now()->addDay()]);
    $this->get('/mock-tests')->assertForbidden();
    $this->postJson($start)->assertForbidden();

    $this->subscription->delete();
    $this->get('/mock-tests')->assertForbidden();
    $this->postJson($start)->assertForbidden();
    expect(MockTestAttempt::query()->count())->toBe(0);
});

it('walks through the active catalogue with Mock Tests alone and selects a chapter with eligible questions', function () {
    $inactive = Pattern::create(['name' => 'Archived', 'short_name' => 'Archived', 'status' => 0]);
    Chapter::create([
        ...$this->chapter->only(['class_id', 'subject_id']),
        'pattern_id' => $inactive->id, 'name' => 'Archived chapter', 'status' => 1,
    ]);

    $type = QuestionType::create([
        'name' => 'MCQ',
        'heading_en' => 'Choose the correct answer',
        'is_objective' => true,
        'schema_key' => QuestionTypeSchemaRegistry::OBJECTIVE_MCQ,
        'status' => 1,
    ]);
    $eligible = Question::create([
        'chapter_id' => $this->chapter->id, 'question_type_id' => $type->id, 'status' => 1,
        'statement_en' => 'What is 2 + 2?', 'source' => Question::SOURCE_EXERCISE,
    ]);
    $answerOptions = [
        ['text_en' => '3', 'is_correct' => false, 'sort_order' => 1],
        ['text_en' => '4', 'is_correct' => true, 'sort_order' => 2],
    ];
    $eligible->options()->createMany($answerOptions);
    foreach (['Past Papers', null] as $source) {
        $question = $eligible->replicate(['sort_order'])->fill(['source' => $source]);
        $question->save();
        $question->options()->createMany($answerOptions);
    }
    Question::create([
        'chapter_id' => $this->chapter->id, 'question_type_id' => $type->id, 'status' => 1,
        'statement_en' => 'Question with no options', 'source' => Question::SOURCE_ADDITIONAL,
    ]);

    $this->actingAs($this->customer);
    $this->get('/mock-tests')->assertInertia(fn (Assert $page) => $page
        ->component('customer/mock-tests/portal')
        ->where('view', 'home')->missing('portal_urls.parent')
        ->where('portal_urls.school', '/mock-tests/portal/school'));
    $this->get('/mock-tests/portal/parent')->assertForbidden();
    $this->get('/mock-tests/portal/school')->assertInertia(fn (Assert $page) => $page
        ->component('customer/mock-tests/portal')->where('view', 'portal')
        ->where('students_url', '/mock-tests/students')
        ->where('tests_url', '/mock-tests/tests/create'));
    $this->get('/mock-tests/tests')->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('customer/mock-tests/picker')
            ->where('stage', 'curriculum')->has('options', 1)
            ->where('auth.school_context.allow_mock_tests', true)
            ->where('portal_url', '/mock-tests/portal/school')
            ->where('options.0.name', 'Federal'));
    $this->get("/mock-tests?curriculum={$this->curriculum->id}")
        ->assertRedirect("/mock-tests/tests?curriculum={$this->curriculum->id}");
    $this->get("/mock-tests/tests?curriculum={$this->curriculum->id}")->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('stage', 'class')->where('options.0.name', 'Class 9'));
    $this->get("/mock-tests/tests?curriculum={$this->curriculum->id}&class={$this->grade->id}")->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('stage', 'subject')->where('options.0.name_ur', 'ریاضی'));
    $this->get($this->path)->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('stage', 'chapter')
            ->where('options.0.question_count', 3)
            ->where('options.1.question_count', 0)
            ->missing('options.0.questions'));
    $this->get("{$this->path}&chapter={$this->chapter->id}")->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('customer/mock-tests/setup')
            ->where('chapter.name', 'Algebra')
            ->where('chapter.name_ur', 'الجبرا')
            ->where('chapter.question_count', 3)
            ->where('source_options', [
                ['value' => 'exercise', 'label' => 'Exercise', 'question_count' => 1],
                ['value' => 'past paper', 'label' => 'Past Paper', 'question_count' => 1],
            ])
            ->where('selection.subject.name', 'Mathematics')
            ->where('chapters_url', $this->path)
            ->missing('options'));
    $this->get("{$this->path}&chapter={$this->emptyChapter->id}")->assertNotFound();
    $this->get("/mock-tests/tests?class={$this->grade->id}")->assertNotFound();
});

it('applies teacher permissions and rejects direct links outside their curriculum scope', function () {
    $this->subscription->update([
        'allow_teachers' => true,
        'max_teachers' => 10,
    ]);
    $teacher = User::factory()->create([
        'user_type' => UserType::Teacher,
        'school_id' => $this->customer->id,
        'teacher_permissions' => [],
        'access_scope' => [],
    ]);

    $this->actingAs($teacher)->get('/mock-tests')->assertForbidden();

    $teacher->update(['teacher_permissions' => [TeacherPermission::ManageOnlineTests->value]]);
    $this->get('/mock-tests')->assertForbidden();

    $permissionUrl = route('customer.teachers.permissions.update', $teacher);
    $permissions = ['permissions' => [TeacherPermission::UseMockTests->value], 'access_scope' => []];
    $this->subscription->update(['allow_mock_tests' => false]);
    $this->actingAs($this->customer)->put($permissionUrl, $permissions)->assertSessionHasErrors('permissions.0');
    $this->subscription->update(['allow_mock_tests' => true]);
    $this->get(route('customer.teachers.permissions', $teacher))->assertInertia(fn (Assert $page) => $page
        ->where('permissionCatalog.3.name', TeacherPermission::UseMockTests->value));
    $this->put($permissionUrl, $permissions)->assertRedirect(route('customer.teachers.index'));

    $teacher->refresh();
    $this->actingAs($teacher)->get('/mock-tests/portal/school')->assertInertia(fn (Assert $page) => $page
        ->where('students_url', null)->where('tests_url', '/mock-tests/tests/create'));
    $this->get('/mock-tests/tests')->assertOk()
        ->assertInertia(fn (Assert $page) => $page->has('options', 0));
    $this->get($this->path)->assertNotFound();
    $this->post("/mock-tests/chapters/{$this->chapter->id}/attempts")->assertNotFound();

    $teacher->update(['access_scope' => null]);
    $this->actingAs($teacher)->get($this->path)->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('stage', 'chapter')->has('options', 2));

    $this->subscription->update(['allow_mock_tests' => false]);
    $this->get('/mock-tests')->assertForbidden();
});

function mockAttemptQuestion(Chapter $chapter, string $source = Question::SOURCE_EXERCISE): Question
{
    $type = QuestionType::firstOrCreate(['name' => 'Mock MCQ'], [
        'heading_en' => 'Choose an answer',
        'is_objective' => true,
        'schema_key' => QuestionTypeSchemaRegistry::OBJECTIVE_MCQ,
        'status' => 1,
    ]);
    $question = Question::create([
        'chapter_id' => $chapter->id,
        'question_type_id' => $type->id,
        'statement_en' => 'What is 2 + 2?',
        'statement_ur' => 'دو اور دو کتنے ہیں؟',
        'status' => 1,
        'source' => $source,
    ]);
    $question->options()->createMany([
        ['text_en' => '3', 'is_correct' => false, 'sort_order' => 1],
        ['text_en' => '4', 'is_correct' => true, 'sort_order' => 2],
    ]);

    return $question;
}

it('starts a source-filtered practice attempt, saves answers across reloads and submits once', function () {
    mockAttemptQuestion($this->chapter, Question::SOURCE_EXERCISE);
    $picked = mockAttemptQuestion($this->chapter, 'Past Papers');
    $start = "/mock-tests/chapters/{$this->chapter->id}/attempts";
    $configuration = [
        'start_token' => (string) Str::uuid(),
        'student_name' => 'Test Student',
        'school_name' => 'Test School',
        'parent_whatsapp' => '03001234567',
        'mode' => 'practice',
        'question_source' => Question::SOURCE_PAST_PAPER,
        'question_count' => 1,
    ];

    $this->actingAs($this->customer);
    $this->postJson($start, array_replace($configuration, ['question_count' => 2]))
        ->assertUnprocessable()->assertJsonValidationErrors('question_count');
    $this->post($start, $configuration)->assertRedirect();

    $attempt = MockTestAttempt::query()->sole();
    $path = "/mock-tests/attempts/{$attempt->id}";
    expect($attempt->expires_at)->toBeNull()
        ->and($attempt->questions[0]['question_id'])->toBe($picked->id)
        ->and($attempt->getRawOriginal('parent_whatsapp'))->not->toBe($configuration['parent_whatsapp']);
    $this->post($start, $configuration)->assertRedirect($path);
    expect(MockTestAttempt::query()->count())->toBe(1);

    $picked->delete();
    $this->get($path)->assertInertia(fn (Assert $page) => $page
        ->component('customer/mock-tests/attempt')
        ->where('attempt.remaining_seconds', null)->where('attempt.duration_seconds', null)
        ->where('questions.0.prompt_en', 'What is 2 + 2?')
        ->where('questions.0.prompt_ur', 'دو اور دو کتنے ہیں؟')
        ->missing('questions.0.correct_option_key')
        ->missing('questions.0.options.0.is_correct')
        ->missing('review')
        ->missing('attempt.parent_whatsapp'));

    $this->putJson("$path/answers/1", ['option_key' => '99'])
        ->assertUnprocessable()->assertJsonValidationErrors('option_key');
    $this->putJson("$path/answers/2", ['option_key' => '2'])->assertNotFound();
    $this->putJson("$path/answers/1", ['option_key' => '1'])->assertOk()->assertJsonPath('answers.1', '1');
    $this->putJson("$path/answers/1", ['option_key' => null])->assertOk()->assertJsonMissingPath('answers.1');
    $this->putJson("$path/answers/1", ['option_key' => '2'])->assertOk();
    $this->get($path)->assertInertia(fn (Assert $page) => $page->where('attempt.answers.1', '2'));

    $other = User::factory()->create(['user_type' => UserType::Customer, 'account_type' => AccountType::Paid]);
    mockTestSubscription($other);
    $this->actingAs($other)->get($path)->assertNotFound();
    $this->putJson("$path/answers/1", ['option_key' => '1'])->assertNotFound();
    $this->postJson("$path/submit")->assertNotFound();

    $this->actingAs($this->customer)->postJson("$path/submit")->assertOk()->assertJsonPath('finished', true);
    $submitted = $attempt->fresh()->submitted_at->toISOString();
    $this->putJson("$path/answers/1", ['option_key' => '1'])->assertOk()->assertJsonPath('finished', true);
    $this->postJson("$path/submit")->assertOk();
    expect($attempt->fresh()->submitted_at->toISOString())->toBe($submitted);
    $this->get($path)->assertInertia(fn (Assert $page) => $page
        ->component('customer/mock-tests/complete')
        ->where('attempt.score', 1)->where('attempt.answered_count', 1)
        ->where('attempt.school_name', 'Test School')
        ->where('attempt.parent_whatsapp', '03001234567')
        ->has('attempt.submitted_at')
        ->where('review.0.status', 'correct')
        ->where('review.0.correct.label', 'B')
        ->where('review.0.selected.text_en', '4')
        ->where('attempt.timed_out', false)->missing('questions'));
});

it('preserves completed results after plan expiry while blocking new and unfinished attempts', function () {
    mockAttemptQuestion($this->chapter);
    $this->subscription->update(['allow_teachers' => true]);
    $teacher = User::factory()->create([
        'user_type' => UserType::Teacher,
        'school_id' => $this->customer->id,
        'teacher_permissions' => [TeacherPermission::UseMockTests->value],
        'access_scope' => null,
    ]);
    $start = "/mock-tests/chapters/{$this->chapter->id}/attempts";
    $configuration = ['student_name' => 'Test Student', 'mode' => 'practice', 'question_count' => 1];

    $this->actingAs($teacher);
    $completed = $this->post($start, $configuration + ['start_token' => (string) Str::uuid()])->assertRedirect()->headers->get('Location');
    $this->postJson("$completed/submit")->assertOk();
    $unfinished = $this->post($start, $configuration + ['start_token' => (string) Str::uuid()])->assertRedirect()->headers->get('Location');

    $this->subscription->update(['expired_at' => now()->subMinute()]);
    $this->get('/mock-tests')->assertForbidden();
    $this->postJson($start, $configuration)->assertForbidden();
    $this->get($unfinished)->assertForbidden();
    $this->putJson("$unfinished/answers/1", ['option_key' => '2'])->assertForbidden();
    $this->postJson("$unfinished/submit")->assertForbidden();

    $this->subscription->update(['status' => 'expired']);
    $this->get($completed)->assertInertia(fn (Assert $page) => $page
        ->component('customer/mock-tests/complete')
        ->where('can_start_mock_tests', false)
        ->has('review', 1));
    $this->actingAs($this->customer)->get($completed)->assertNotFound();

    $teacher->update(['access_scope' => []]);
    $this->actingAs($teacher)->get($completed)->assertNotFound();
    $teacher->update(['teacher_permissions' => []]);
    $this->get($completed)->assertForbidden();
});

it('submits saved answers at the deadline and rejects late changes', function () {
    $this->freezeTime();
    mockAttemptQuestion($this->chapter);
    mockAttemptQuestion($this->chapter);
    mockAttemptQuestion($this->chapter);
    $start = "/mock-tests/chapters/{$this->chapter->id}/attempts";
    $configuration = [
        'start_token' => (string) Str::uuid(),
        'student_name' => 'Timed Student',
        'mode' => 'timed',
        'question_count' => 3,
    ];

    $this->actingAs($this->customer)
        ->postJson($start, $configuration)
        ->assertUnprocessable()->assertJsonValidationErrors('duration_minutes');
    $this->post($start, $configuration + ['duration_minutes' => 1])->assertRedirect();
    $attempt = MockTestAttempt::query()->sole();
    $path = "/mock-tests/attempts/{$attempt->id}";
    $this->get($path)->assertInertia(fn (Assert $page) => $page->where('attempt.duration_seconds', 60));
    $this->putJson("$path/answers/1", ['option_key' => '2'])->assertOk();
    $this->putJson("$path/answers/2", ['option_key' => '1'])->assertOk();
    $this->travel(1)->minutes();
    $this->putJson("$path/answers/3", ['option_key' => '2'])->assertOk()->assertJsonPath('finished', true);
    $this->get($path)->assertInertia(fn (Assert $page) => $page
        ->component('customer/mock-tests/complete')
        ->where('attempt.score', 1)->where('attempt.answered_count', 2)
        ->where('attempt.question_count', 3)->where('attempt.timed_out', true)
        ->where('review.1.status', 'incorrect')
        ->where('review.1.selected.label', 'A')
        ->where('review.1.correct.label', 'B')
        ->where('review.2.status', 'skipped')
        ->where('review.2.selected', null));
    expect($attempt->fresh()->submitted_at->toISOString())->toBe($attempt->expires_at->toISOString());
});

function assignmentInput($test): array
{
    return [
        'token' => (string) Str::uuid(), 'board' => $test->curriculum->id,
        'class_id' => $test->grade->id, 'subject' => $test->subject->id,
        'chapter' => $test->chapter->id, 'question_count' => 2, 'total_marks' => 15,
    ];
}

it('shows one subject name and keeps the chapter medium and paper order', function (
    string $medium, string $subject, string $chapter, ?string $chapterUrdu
) {
    $scope = $this->chapter->only(['pattern_id', 'class_id', 'subject_id']);
    DB::table('class_subjects')->where($scope)->update([
        'medium_id' => Medium::firstOrCreate(['name' => $medium])->id,
    ]);
    $this->chapter->update(['group_name' => 'B', 'group_heading' => 'Second group']);
    $first = Chapter::create($scope + [
        'name' => 'Unit no.3: Numbers', 'chapter_number' => 3,
        'group_name' => 'A', 'group_heading' => 'First group', 'status' => 1,
    ]);
    mockAttemptQuestion($this->chapter);
    mockAttemptQuestion($first);
    $this->actingAs($this->customer)->get('/mock-tests/tests/create')
        ->assertInertia(fn (Assert $page) => $page
            ->where('scopes.0.subject', $subject)->missing('scopes.0.subject_ur'));
    $this->getJson('/mock-tests/tests/chapters?'.http_build_query(assignmentInput($this)))
        ->assertOk()->assertExactJson([
            ['id' => $first->id, 'name' => 'Unit no.3: Numbers', 'name_ur' => null, 'count' => 1],
            ['id' => $this->chapter->id, 'name' => $chapter, 'name_ur' => $chapterUrdu, 'count' => 1],
        ]);
})->with([
    ['English', 'Mathematics', 'Algebra', null],
    ['Urdu', 'ریاضی', 'الجبرا', null],
    ['Both', 'Mathematics', 'Algebra', 'الجبرا'],
]);

it('keeps older individual school tests separate and shows their progress before opening results', function () {
    mockAttemptQuestion($this->chapter);
    $this->actingAs($this->customer);
    foreach (range(1, 2) as $number) {
        $this->post("/mock-tests/chapters/{$this->chapter->id}/attempts", [
            'start_token' => (string) Str::uuid(), 'student_name' => 'Alex', 'question_count' => 1, 'mode' => 'practice',
        ])->assertRedirect();
    }
    $attempt = MockTestAttempt::firstOrFail();
    $context = $attempt->context;
    unset($context['portal']);
    $attempt->update(['context' => $context]);
    $this->postJson("/mock-tests/attempts/$attempt->id/submit")->assertOk();
    $this->get('/mock-tests/portal/school?tab=tests')->assertInertia(fn (Assert $page) => $page
        ->where('stats.total', 2)->has('history.data', 2)->where('stats.completed', 1)
        ->where('history.data.0.group.students', 1)->where('history.data.1.group.students', 1)
        ->missing('history.data.0.score')->missing('history.data.1.score'));
    $this->get("/mock-tests/portal/school?test=$attempt->id")->assertInertia(fn (Assert $page) => $page
        ->where('test.group.completed', 1)->has('results.data', 1)->where('results.data.0.percentage', 0)
        ->where('results.data.0.url', "/mock-tests/attempts/$attempt->id"));
});

it('assigns one shared test across sections, isolates students and scores one submission per login', function () {
    mockAttemptQuestion($this->chapter);
    mockAttemptQuestion($this->chapter);
    $this->actingAs($this->customer);
    foreach (['A', 'B', 'C'] as $section) {
        $this->post('/mock-tests/students', [
            'name' => 'Student '.$section, 'class_id' => $this->grade->id, 'section' => $section,
            'roll_number' => '01', 'password' => '012345',
        ])->assertSessionHasNoErrors();
    }
    [$first, $second, $disabled] = MockTestStudent::orderBy('id')->get();
    $disabled->update(['is_active' => false]);
    $other = User::factory()->create();
    $copy = $first->replicate();
    $copy->fill(['owner_id' => $other->id, 'username' => 'foreign'])->save();
    $input = assignmentInput($this);
    $this->get('/mock-tests/tests/create')->assertInertia(fn (Assert $page) => $page
        ->component('customer/mock-tests/create')->has('sections', 2)->has('students', 0)->has('scopes', 1));
    $this->getJson('/mock-tests/tests/chapters?'.http_build_query($input))
        ->assertOk()->assertJsonCount(1)->assertJsonPath('0.count', 2)->assertJsonMissingPath('0.questions');
    $this->post('/mock-tests/tests', $input)->assertRedirect('/mock-tests/portal/school?tab=tests');
    $this->post('/mock-tests/tests', $input)->assertSessionHasNoErrors();
    expect(MockTestAssignment::sole()->questions)->toHaveCount(2)
        ->and(MockTestAttempt::count())->toBe(2);
    $one = $first->assignedAttempts()->sole();
    $two = $second->assignedAttempts()->sole();
    expect($one->assignment_id)->toBe($two->assignment_id);
    $this->get('/mock-tests/portal/school?tab=tests')->assertInertia(fn (Assert $page) => $page
        ->where('stats.total', 1)->where('stats.pending', 1)->has('history.data', 1)
        ->where('history.data.0.group.students', 2)->where('history.data.0.group.completed', 0)
        ->where('history.data.0.id', $one->assignment_id)->missing('history.data.0.score'));
    $details = "/mock-tests/portal/school?tab=tests&test=$one->assignment_id";
    $this->get($details)->assertInertia(fn (Assert $page) => $page->where('view', 'test')
        ->has('results.data', 2)->where('results.data.0.url', null)->missing('results.data.0.answers')
        ->where('average', null)->where('sections', ['A', 'B'])->where('results.data.0.roll_number', '01'));
    $this->get("/mock-tests/portal/school?test=$one->id")->assertNotFound();
    $this->get('/mock-tests/portal/school?test='.Str::uuid())->assertNotFound();
    $this->get("/mock-tests/attempts/$one->id")->assertNotFound();
    $this->postJson("/mock-tests/attempts/$one->id/submit")->assertNotFound();
    $this->get("/student/tests/$one->id")->assertRedirect('/student/login');
    $this->post('/student/login', ['username' => $first->username, 'password' => '012345'])->assertRedirect('/student/tests');
    $this->get('/student/tests')->assertInertia(fn (Assert $page) => $page
        ->has('tests.data', 1)->where('tests.data.0.marks', 15)->missing('tests.data.0.questions.0')->missing('auth')
        ->where('class_name', $this->grade->name)->where('section', 'A')
        ->where('counts.all', 1)->where('counts.pending', 1)->where('counts.submitted', 0)
        ->where('tests.data.0.duration_minutes', null)->missing('tests.data.0.answers')->missing('tests.data.0.score'));
    $this->get("/student/tests/$two->id")->assertNotFound();
    $this->post("/student/tests/$two->id")->assertNotFound();
    $this->postJson("/student/tests/$two->id/submit")->assertNotFound();
    $url = "/student/tests/$one->id";
    $this->get($url)->assertRedirect('/student/tests');
    $this->putJson("$url/answers/1", ['option_key' => '2'])->assertStatus(409);
    $this->postJson("$url/submit")->assertStatus(409);
    $this->post($url)->assertInertia(fn (Assert $page) => $page
        ->component('student/attempt')->has('questions', 2)->missing('questions.0.correct_option_key')
        ->where('attempt.remaining_seconds', null)->missing('attempt.parent_whatsapp')->missing('auth'));
    $this->putJson("$url/answers/1", ['option_key' => '2'])->assertOk();
    $this->get($url)->assertRedirect('/student/tests');
    expect($one->fresh()->submitted_at)->not->toBeNull()->and($one->fresh()->score)->toBe(1);
    $this->post($url)->assertRedirect('/student/tests');
    $this->get('/student/tests')->assertInertia(fn (Assert $page) => $page
        ->where('submitted_test', $one->context['subject'])->where('counts.pending', 0)->where('counts.submitted', 1));
    $this->get('/student/tests?status=pending')->assertInertia(fn (Assert $page) => $page
        ->has('tests.data', 0)->where('counts.all', 1)->where('submitted_test', null));
    $this->get('/student/tests?status=submitted')->assertInertia(fn (Assert $page) => $page
        ->has('tests.data', 1)->where('tests.data.0.submitted', true)->has('tests.data.0.submitted_at')
        ->missing('tests.data.0.score')->missing('tests.data.0.answers')->missing('tests.data.0.review'));
    $this->putJson("$url/answers/2", ['option_key' => '2'])->assertJsonPath('finished', true);
    $this->postJson("$url/submit")->assertOk();
    expect($one->fresh()->score)->toBe(1)->and($two->fresh()->score)->toBeNull();
    $this->get('/mock-tests/portal/school?tab=results')->assertInertia(fn (Assert $page) => $page
        ->where('tab', 'tests')->has('history.data', 1)->where('history.data.0.group.completed', 1)
        ->where('history.data.0.total', 15)->where('stats.average', 50)->missing('history.data.0.score'));
    $this->get($details)->assertInertia(fn (Assert $page) => $page->where('test.group.completed', 1)
        ->where('results.data.0.score', 7.5)->where('results.data.0.url', "/mock-tests/attempts/$one->id")
        ->where('results.data.1.score', null)->where('results.data.1.url', null));
    $this->get($details.'&status=pending&section=B&search=01')->assertInertia(fn (Assert $page) => $page
        ->has('results.data', 1)->where('results.data.0.student', 'Student B')->where('average', 50)
        ->where('test.group.students', 2)->where('test.group.completed', 1)->has('sections', 2));
    $this->get($details.'&status=submitted&search=Student')->assertInertia(fn (Assert $page) => $page
        ->has('results.data', 1)->where('results.data.0.percentage', 50)
        ->where('results.data.0.url', "/mock-tests/attempts/$one->id?search=Student&status=submitted"));
    $this->get("/mock-tests/attempts/$one->id?search=Student&status=submitted")->assertInertia(fn (Assert $page) => $page
        ->where('portal_url', $details.'&search=Student&status=submitted'));
    $this->get($details.'&status=pending&section=A')->assertInertia(fn (Assert $page) => $page
        ->has('results.data', 0)->where('average', 50));
    $this->get("/mock-tests/attempts/$one->id")->assertInertia(fn (Assert $page) => $page
        ->where('attempt.marks', 7.5)->where('attempt.total_marks', 15)->where('attempt.score', 1)
        ->where('portal_url', $details));
    $this->post('/mock-tests/tests', array_replace($input, ['token' => (string) Str::uuid(), 'section' => 'B']))->assertSessionHasNoErrors();
    expect($first->assignedAttempts()->count())->toBe(1)->and($second->assignedAttempts()->count())->toBe(2);
    $this->get('/mock-tests/portal/school?tab=tests')->assertInertia(fn (Assert $page) => $page
        ->where('stats.total', 2)->has('history.data', 2));
    $this->get($details)->assertInertia(fn (Assert $page) => $page->has('results.data', 2));
});

it('starts a separate clock on first opening and grades expired or abandoned assignments once', function () {
    $this->freezeSecond();
    mockAttemptQuestion($this->chapter);
    mockAttemptQuestion($this->chapter);
    $this->actingAs($this->customer);
    foreach (['A', 'B'] as $section) {
        $this->post('/mock-tests/students', [
            'name' => 'Student '.$section, 'class_id' => $this->grade->id, 'section' => $section,
            'roll_number' => '01', 'password' => '123456',
        ])->assertSessionHasNoErrors();
    }
    $input = assignmentInput($this);
    foreach ([0, -1, 1.5, 65536] as $minutes) {
        $this->post('/mock-tests/tests', $input + ['duration_minutes' => $minutes])->assertSessionHasErrors('duration_minutes');
    }
    $this->post('/mock-tests/tests', $input + ['duration_minutes' => '5'])->assertSessionHasNoErrors();
    [$first, $second] = MockTestStudent::orderBy('id')->get();
    $one = $first->assignedAttempts()->sole();
    $two = $second->assignedAttempts()->sole();
    $this->travel(10)->minutes();
    $this->post('/student/login', ['username' => $first->username, 'password' => '123456']);
    $this->get('/student/tests')->assertInertia(fn (Assert $page) => $page->where('tests.data.0.duration_minutes', 5));
    expect($one->fresh()->expires_at)->toBeNull();
    $url = "/student/tests/$one->id";
    $this->post($url)->assertInertia(fn (Assert $page) => $page->where('attempt.remaining_seconds', 300));
    $this->putJson("$url/answers/1", ['option_key' => '2'])->assertOk();
    $deadline = $one->fresh()->expires_at;
    $this->travel(6)->minutes();
    $this->get('/mock-tests/portal/school?tab=tests')->assertInertia(fn (Assert $page) => $page
        ->where('history.data.0.duration_minutes', 5)->where('history.data.0.group.completed', 1));
    $this->putJson("$url/answers/2", ['option_key' => '2'])->assertJsonPath('finished', true);
    expect($one->fresh()->timed_out)->toBeTrue()->and($one->fresh()->submitted_at->equalTo($deadline))->toBeTrue()
        ->and($one->fresh()->score)->toBe(1)->and($two->fresh()->expires_at)->toBeNull();
    $this->postJson("/mock-tests/attempts/$one->id/reattempt")->assertUnprocessable();
    $this->get("/mock-tests/portal/school?test=$one->assignment_id")->assertInertia(fn (Assert $page) => $page
        ->where('results.data.0.resume_seconds', 0)->where('results.data.0.reattempt_url', null));
    $this->post('/student/logout');
    $this->post('/student/login', ['username' => $second->username, 'password' => '123456']);
    $this->post("/student/tests/$two->id")->assertInertia(fn (Assert $page) => $page->where('attempt.remaining_seconds', 300));
    $this->get('/student/tests')->assertInertia(fn (Assert $page) => $page->where('counts.submitted', 1));
    $this->post("/student/tests/$two->id")->assertRedirect('/student/tests');
    expect($two->fresh()->score)->toBe(0)->and($two->fresh()->timed_out)->toBeFalse();
});

it('lets an owner grant one new visit with the saved answers and only the unused time', function (bool $parent, ?int $minutes) {
    $this->freezeSecond();
    mockAttemptQuestion($this->chapter);
    mockAttemptQuestion($this->chapter);
    $this->customer->update(['mock_test_parent' => $parent]);
    $this->actingAs($this->customer);
    foreach (['Alex', 'Sara'] as $name) {
        $this->post('/mock-tests/students', [
            'name' => $name, 'class_id' => $this->grade->id, 'password' => '123456',
        ] + ($parent ? [] : ['section' => 'A', 'roll_number' => $name]))->assertSessionHasNoErrors();
    }
    [$student, $other] = MockTestStudent::orderBy('id')->get();
    $this->post('/mock-tests/tests', assignmentInput($this) + ['duration_minutes' => $minutes]
        + ($parent ? ['student_id' => $student->id] : []))->assertSessionHasNoErrors();
    $original = $student->assignedAttempts()->sole();
    $grant = "/mock-tests/attempts/$original->id/reattempt";
    $portal = $parent ? 'parent' : 'school';
    $details = "/mock-tests/portal/$portal?test=$original->assignment_id";
    $this->post($grant)->assertNotFound();
    $this->post('/student/login', ['username' => $student->username, 'password' => '123456']);
    $url = "/student/tests/$original->id";
    $this->post($url)->assertOk();
    $this->putJson("$url/answers/1", ['option_key' => '2'])->assertOk();
    $this->travel(73)->seconds();
    $this->postJson("$url/submit")->assertOk();
    $left = $minutes ? $minutes * 60 - 73 : null;
    $this->get($details)->assertInertia(fn (Assert $page) => $page->where('results.data.0.reattempt_url', $grant)
        ->where('results.data.0.resume_seconds', $left));
    $student->update(['is_active' => false]);
    $this->post($grant)->assertNotFound();
    $student->update(['is_active' => true]);
    $this->travel(15)->minutes();
    $this->from($details)->post($grant)->assertRedirect($details);
    $this->post($grant)->assertNotFound();
    $next = $student->assignedAttempts()->sole();
    expect($next->id)->not->toBe($original->id)->and($next->expires_at)->toBeNull()
        ->and($next->score)->toBeNull()->and($next->submitted_at)->toBeNull()
        ->and($next->answers)->toBe([1 => '2'])->and($original->fresh()->score)->toBe(1)
        ->and($other->assignedAttempts()->count())->toBe($parent ? 0 : 1);
    $this->get($details)->assertInertia(fn (Assert $page) => $page
        ->where('test.group.students', $parent ? 1 : 2)->where('test.group.completed', 0)->where('average', null)
        ->where('results.data.0.previous_result_url', "/mock-tests/attempts/$original->id")
        ->where('results.data.0.reattempt_url', null));
    $this->get("/mock-tests/attempts/$original->id")->assertInertia(fn (Assert $page) => $page->where('attempt.score', 1));
    $this->postJson("$url/submit")->assertNotFound();
    $this->get('/student/tests')->assertInertia(fn (Assert $page) => $page
        ->has('tests.data', 1)->where('tests.data.0.can_resume', true)->where('tests.data.0.resume_seconds', $left));
    $this->travel(6)->minutes();
    $newUrl = "/student/tests/$next->id";
    $this->post($newUrl)->assertInertia(fn (Assert $page) => $page
        ->where('attempt.duration_seconds', $minutes ? $minutes * 60 : null)
        ->where('attempt.remaining_seconds', $left)->where('attempt.answers.1', '2')
        ->missing('attempt.context.approved_by')->missing('attempt.context.previous_attempt_id'));
    $this->putJson("$newUrl/answers/2", ['option_key' => '2'])->assertOk();
    $this->post($newUrl)->assertRedirect('/student/tests');
    expect($next->fresh()->score)->toBe(2);
    $this->get($details)->assertInertia(fn (Assert $page) => $page
        ->where('test.group.completed', 1)->where('average', 100)->where('results.data.0.score', 15));
})->with([[true, 5], [false, null]]);

it('restricts parent assignment to one selected active child and validates class, chapter and marks', function () {
    mockAttemptQuestion($this->chapter);
    $this->customer->update(['mock_test_parent' => true]);
    $this->actingAs($this->customer);
    foreach (['Alex', 'Sara'] as $name) {
        $this->post('/mock-tests/students', ['name' => $name, 'class_id' => $this->grade->id, 'password' => '123456']);
    }
    [$child, $other] = MockTestStudent::orderBy('id')->get();
    $this->get('/mock-tests/tests/create?child='.$child->id)->assertInertia(fn (Assert $page) => $page
        ->has('students', 2)->has('sections', 0)->where('child_id', $child->id));
    $input = assignmentInput($this);
    $url = '/mock-tests/tests';
    $this->post($url, $input)->assertSessionHasErrors('student_id');
    $input['student_id'] = $child->id;
    $input['duration_minutes'] = 15;
    $this->post($url, $input)->assertSessionHasErrors('question_count');
    $input['question_count'] = 1;
    $this->post($url, array_replace($input, ['total_marks' => 0]))->assertSessionHasErrors('total_marks');
    $this->post($url, $input + ['section' => 'A'])->assertSessionHasErrors('section');
    $this->post($url, array_replace($input, ['class_id' => 999]))->assertNotFound();
    $this->post($url, array_replace($input, ['student_id' => 999]))->assertSessionHasErrors('student_id');
    $this->post($url, array_replace($input, ['chapter' => $this->emptyChapter->id]))->assertSessionHasErrors('question_count');
    expect(MockTestAssignment::count())->toBe(0);
    $this->post($url, $input + ['section' => ''])->assertRedirect('/mock-tests/portal/parent?tab=tests&child='.$child->id);
    expect($child->assignedAttempts()->count())->toBe(1)->and($other->assignedAttempts()->count())->toBe(0);
    $id = $child->assignedAttempts()->sole()->assignment_id;
    $this->get('/mock-tests/portal/parent?tab=pending&child='.$child->id)->assertInertia(fn (Assert $page) => $page
        ->where('history.data.0.assigned', true)->where('history.data.0.group.students', 1)
        ->where('history.data.0.group.completed', 0)->where('stats.pending', 1));
    $this->get("/mock-tests/portal/parent?test=$id&child=$other->id")->assertNotFound();
    $this->get("/mock-tests/portal/parent?test=$id&child=$child->id")->assertInertia(fn (Assert $page) => $page
        ->where('test.student', 'Alex')->where('test.duration_minutes', 15)->has('results.data', 1)->where('results.data.0.url', null)
        ->where('results.data.0.answered', null)->missing('results.data.0.answers'));
    $attempt = $child->assignedAttempts()->sole();
    $attempt->update(['submitted_at' => now(), 'score' => 1, 'answers' => [1 => '2']]);
    $this->get("/mock-tests/portal/parent?test=$id&child=$child->id")->assertInertia(fn (Assert $page) => $page
        ->where('test.group.completed', 1)->where('results.data.0.percentage', 100)
        ->where('results.data.0.correct', 1)->where('results.data.0.answered', 1)->missing('results.data.0.answers')
        ->where('results.data.0.url', "/mock-tests/attempts/$attempt->id")
        ->where('portal_url', "/mock-tests/portal/parent?tab=tests&child=$child->id"));
    $this->get("/mock-tests/attempts/$attempt->id")->assertInertia(fn (Assert $page) => $page
        ->where('portal_url', "/mock-tests/portal/parent?tab=tests&child=$child->id&test=$id"));
    $this->subscription->update(['allow_mock_tests' => false]);
    $this->get('/mock-tests/tests/create')->assertForbidden();
    $this->postJson($url, $input)->assertForbidden();
});

it('filters class results across pages without exposing roster details to a test-only teacher', function () {
    mockAttemptQuestion($this->chapter);
    mockAttemptQuestion($this->chapter);
    $this->subscription->update(['allow_teachers' => true, 'max_teachers' => 5]);
    $teacher = User::factory()->create([
        'user_type' => UserType::Teacher, 'school_id' => $this->customer->id,
        'teacher_permissions' => [TeacherPermission::UseMockTests->value], 'access_scope' => null,
    ]);
    $this->actingAs($this->customer);
    $this->post('/mock-tests/students', [
        'name' => 'Alex', 'class_id' => $this->grade->id, 'section' => 'A', 'roll_number' => 'R01', 'password' => '123456',
    ])->assertSessionHasNoErrors();
    $first = MockTestStudent::sole();
    foreach (range(2, 25) as $number) {
        $first->replicate()->forceFill([
            'name' => "Student $number", 'username' => "member$number", 'roll_number' => "R$number", 'section' => 'B',
        ])->save();
    }
    $this->actingAs($teacher)->post('/mock-tests/tests', assignmentInput($this))->assertSessionHasNoErrors();
    $details = '/mock-tests/portal/school?test='.MockTestAssignment::sole()->id;
    $first->assignedAttempts()->sole()->update(['submitted_at' => now(), 'score' => 0]);
    $this->get($details.'&section=A')->assertInertia(fn (Assert $page) => $page
        ->where('test.group.students', 25)->where('average', 0)->where('can_search_roll', false)
        ->has('sections', 0)->has('results.data', 24)->where('results.total', 25)
        ->where('results.data.0.roll_number', null)->where('results.data.0.section', null));
    $this->get($details.'&search=R01')->assertInertia(fn (Assert $page) => $page->has('results.data', 0));
    $this->actingAs($this->customer)->get($details.'&search=R25')->assertInertia(fn (Assert $page) => $page
        ->has('results.data', 1)->where('results.data.0.student', 'Student 25')->where('results.data.0.section', 'B'));
    $this->delete("/mock-tests/students/$first->id")->assertRedirect();
    $this->get($details.'&status=submitted')->assertInertia(fn (Assert $page) => $page
        ->has('results.data', 1)->where('results.data.0.student', 'Alex')->where('results.data.0.roll_number', null));
});

it('requires test creation permission and class access while keeping the student roster private', function () {
    mockAttemptQuestion($this->chapter);
    mockAttemptQuestion($this->chapter);
    $this->subscription->update(['allow_teachers' => true, 'max_teachers' => 5]);
    $teacher = User::factory()->create([
        'user_type' => UserType::Teacher, 'school_id' => $this->customer->id,
        'teacher_permissions' => [TeacherPermission::ManageMockTestStudents->value], 'access_scope' => [],
    ]);
    $this->actingAs($this->customer)->post('/mock-tests/students', [
        'name' => 'Student A', 'class_id' => $this->grade->id, 'section' => 'A', 'roll_number' => '01', 'password' => '123456',
    ])->assertSessionHasNoErrors();
    $input = assignmentInput($this);
    $this->actingAs($teacher)->get('/mock-tests/tests/create')->assertForbidden();
    $this->postJson('/mock-tests/tests', $input)->assertForbidden();
    $teacher->update(['teacher_permissions' => [TeacherPermission::UseMockTests->value]]);
    $this->get('/mock-tests/tests/create')->assertInertia(fn (Assert $page) => $page->has('sections', 0));
    $this->postJson('/mock-tests/tests', $input)->assertNotFound();
    $teacher->update(['access_scope' => null]);
    $this->get('/mock-tests/tests/create')->assertInertia(fn (Assert $page) => $page
        ->has('sections', 1)->has('students', 0)->missing('sections.0.name')->missing('sections.0.username'));
    $this->post('/mock-tests/tests', $input + ['section' => 'B'])->assertSessionHasErrors('section');
    $this->post('/mock-tests/tests', $input + ['section' => 'A'])->assertSessionHasNoErrors();
    $this->actingAs($this->customer)->get('/mock-tests/portal/school?tab=tests')
        ->assertInertia(fn (Assert $page) => $page->where('history.data.0.group.students', 1));
    $details = '/mock-tests/portal/school?test='.MockTestAssignment::sole()->id;
    $this->get($details)->assertOk();
    $this->actingAs($teacher)->get($details)->assertOk();
    $teacher->update(['access_scope' => []]);
    $this->get($details)->assertNotFound();
    $teacher->update(['teacher_permissions' => [TeacherPermission::ManageMockTestStudents->value]]);
    $this->get($details)->assertForbidden();
    $this->actingAs($this->customer);
    $this->post('/student/login', ['username' => MockTestStudent::sole()->username, 'password' => '123456']);
    $this->subscription->update(['allow_mock_tests' => false]);
    $url = '/student/tests/'.MockTestAttempt::sole()->id;
    $this->get($url)->assertForbidden();
    $this->postJson($url.'/submit')->assertForbidden();
});

it('scopes practice history and setup to the selected child and class', function () {
    mockAttemptQuestion($this->chapter);
    $this->customer->update(['mock_test_parent' => true]);
    $this->actingAs($this->customer);
    foreach (['Alex', 'Ali'] as $name) {
        $this->post('/mock-tests/students', ['name' => $name, 'class_id' => $this->grade->id, 'password' => '123456'])->assertRedirect();
    }
    [$child, $other] = MockTestStudent::orderBy('id')->get();
    $this->get("/mock-tests/tests?child=$child->id&curriculum={$this->curriculum->id}")
        ->assertInertia(fn (Assert $page) => $page->where('stage', 'subject')->where('child_name', 'Alex'));
    $this->get('/mock-tests/tests?child=999999')->assertNotFound();
    $start = "/mock-tests/chapters/{$this->chapter->id}/attempts?child=$child->id";
    $this->get("{$this->path}&chapter={$this->chapter->id}&child=$child->id")
        ->assertInertia(fn (Assert $page) => $page->where('start_url', $start));
    $this->post($start, ['start_token' => (string) Str::uuid(), 'student_name' => 'Other', 'question_count' => 1, 'mode' => 'practice'])->assertRedirect();
    $attempt = MockTestAttempt::sole();
    expect($attempt->student_name)->toBe('Alex');
    $this->get("/mock-tests/portal/parent?child=$other->id")->assertInertia(fn (Assert $page) => $page->where('stats.total', 0));
    $this->get("/mock-tests/portal/parent?child=$child->id")->assertInertia(fn (Assert $page) => $page
        ->where('stats.pending', 1)->where('history.data.0.total', 1)->missing('history.data.0.questions'));
    $details = "/mock-tests/portal/parent?child=$child->id&test=$attempt->id";
    $this->get($details)->assertInertia(fn (Assert $page) => $page
        ->where('test.group.students', 1)->where('test.group.completed', 0)
        ->where('results.data.0.url', "/mock-tests/attempts/$attempt->id"));
    $this->postJson("/mock-tests/attempts/$attempt->id/submit")->assertOk();
    $this->get("/mock-tests/portal/parent?child=$child->id&tab=results")->assertInertia(fn (Assert $page) => $page
        ->where('tab', 'tests')->where('stats.completed', 1)->where('stats.average', 0)
        ->where('history.data.0.group.completed', 1)->missing('history.data.0.score'));
    $this->get($details)->assertInertia(fn (Assert $page) => $page->where('results.data.0.score', 0));
    $this->get("/mock-tests/portal/parent?child=$child->id&tab=pending")->assertInertia(fn (Assert $page) => $page->has('history.data', 0));
    $this->delete("/mock-tests/students/$child->id")->assertRedirect('/mock-tests/portal/parent');
    $this->get("/mock-tests/attempts/$attempt->id")->assertInertia(fn (Assert $page) => $page
        ->where('attempt.student_name', 'Alex')->where('portal_url', "/mock-tests/portal/parent?tab=tests&test=$attempt->id"));
    $this->get('/mock-tests/portal/parent?tab=results')->assertInertia(fn (Assert $page) => $page
        ->where('student_count', 1)->where('history.data.0.student', 'Alex'));
});

it('isolates portal chapter rules and keeps only past results visible when one standalone portal expires', function () {
    mockAttemptQuestion($this->chapter);
    mockAttemptQuestion($this->emptyChapter);
    $key = implode(':', [$this->curriculum->id, $this->grade->id, $this->subject->id]);
    $this->subscription->update(['mock_portals' => ['school' => ['inherit' => true, 'limit' => null]]]);
    $admin = User::factory()->create(['user_type' => UserType::SuperAdmin]);
    $adminUrl = '/superadmin/customers/'.$this->customer->id.'/subscriptions';
    $params = ['class_id' => $this->grade->id, 'subject_id' => $this->subject->id, 'pattern_id' => $this->curriculum->id];
    $this->actingAs($admin)->getJson($adminUrl.'/mock-chapters?'.http_build_query($params))->assertOk()->assertJsonCount(2);
    $this->post($adminUrl, [
        'name' => 'Family', 'mock_only' => true, 'amount' => 500, 'started_at' => today()->toDateString(), 'status' => 'active', 'duration' => 30,
        'mock_portals' => ['parent' => ['inherit' => false, 'scope' => null, 'limit' => 2, 'chapters' => [$key => [$this->chapter->id]]]],
    ])->assertSessionHasNoErrors();
    $plan = $this->customer->subscriptions()->where('mock_only', true)->sole();
    $this->actingAs($this->customer);
    $url = '/mock-tests/tests/chapters?'.http_build_query(['board' => $this->curriculum->id, 'subject' => $this->subject->id, 'class_id' => $this->grade->id]);
    $this->getJson($url.'&portal=parent')->assertOk()->assertJsonCount(1)->assertJsonPath('0.id', $this->chapter->id);
    $this->getJson($url.'&portal=school')->assertOk()->assertJsonCount(2);
    $this->post('/mock-tests/chapters/'.$this->emptyChapter->id.'/attempts?portal=parent')->assertNotFound();
    $this->post('/mock-tests/students?portal=parent', [
        'name' => 'Sara', 'password' => '012345', 'class_id' => $this->grade->id,
    ])->assertSessionHasNoErrors();
    $student = MockTestStudent::sole();
    $this->post('/mock-tests/tests?portal=parent', ['question_count' => 1, 'student_id' => $student->id] + assignmentInput($this))->assertSessionHasNoErrors();
    $attempt = MockTestAttempt::sole();
    $attempt->finish();
    $plan->update(['status' => 'expired']);
    $this->get('/mock-tests/portal/parent')->assertInertia(fn (Assert $page) => $page->where('archived', true)
        ->where('students_url', null)->where('tests_url', null)->has('history.data', 1));
    $this->get('/mock-tests/portal/parent?test='.$attempt->assignment_id)->assertInertia(fn (Assert $page) => $page->where('results.data.0.reattempt_url', null));
    $this->get('/mock-tests/attempts/'.$attempt->id)->assertOk();
    $this->post('/mock-tests/attempts/'.$attempt->id.'/reattempt')->assertForbidden();
    $this->post('/mock-tests/students?portal=parent')->assertForbidden();
    $this->get('/mock-tests/tests/create?portal=parent')->assertForbidden();
    $this->get('/mock-tests/tests/create?portal=school')->assertOk();
});
