<?php

use App\Enums\AccountType;
use App\Enums\UserType;
use App\Models\Chapter;
use App\Models\MockTestAttempt;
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
    $this->path = "/mock-tests?curriculum={$this->curriculum->id}&class={$this->grade->id}&subject={$this->subject->id}";
});

it('walks through the active catalogue without an online tests add-on and selects a chapter with eligible questions', function () {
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
    $this->get('/mock-tests')->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('customer/mock-tests/picker')
            ->where('stage', 'curriculum')->has('options', 1)
            ->where('options.0.name', 'Federal'));
    $this->get("/mock-tests?curriculum={$this->curriculum->id}")->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('stage', 'class')->where('options.0.name', 'Class 9'));
    $this->get("/mock-tests?curriculum={$this->curriculum->id}&class={$this->grade->id}")->assertOk()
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
    $this->get("/mock-tests?class={$this->grade->id}")->assertNotFound();
});

it('applies teacher permissions and rejects direct links outside their curriculum scope', function () {
    Subscription::create([
        'user_id' => $this->customer->id,
        'name' => 'School plan',
        'allow_teachers' => true,
        'allow_online_mcq_tests' => false,
        'max_teachers' => 10,
        'amount' => '1000.00',
        'started_at' => now()->subDay(),
        'duration' => 365,
        'expired_at' => now()->addYear(),
        'status' => 'active',
        'created_by' => $this->customer->id,
    ]);
    $teacher = User::factory()->create([
        'user_type' => UserType::Teacher,
        'school_id' => $this->customer->id,
        'teacher_permissions' => [],
        'access_scope' => [],
    ]);

    $this->actingAs($teacher)->get('/mock-tests')->assertForbidden();

    $teacher->update(['teacher_permissions' => ['manage_online_tests']]);
    $this->actingAs($teacher)->get('/mock-tests')->assertOk()
        ->assertInertia(fn (Assert $page) => $page->has('options', 0));
    $this->get($this->path)->assertNotFound();
    $this->post("/mock-tests/chapters/{$this->chapter->id}/attempts")->assertNotFound();

    $teacher->update(['access_scope' => null]);
    $this->actingAs($teacher)->get($this->path)->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('stage', 'chapter')->has('options', 2));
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
        ->where('attempt.remaining_seconds', null)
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
