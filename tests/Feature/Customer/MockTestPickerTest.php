<?php

use App\Enums\AccountType;
use App\Enums\UserType;
use App\Models\Chapter;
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

    $teacher->update(['access_scope' => null]);
    $this->actingAs($teacher)->get($this->path)->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('stage', 'chapter')->has('options', 2));
});
