<?php

use App\Enums\AccountType;
use App\Enums\UserType;
use App\Models\Chapter;
use App\Models\ClassSubject;
use App\Models\Pattern;
use App\Models\Question;
use App\Models\QuestionSubmission;
use App\Models\QuestionType;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\Subscription;
use App\Models\Topic;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Inertia\Testing\AssertableInertia as Assert;

uses(RefreshDatabase::class);

function questionSubmissionSubscription(User $customer, array $attributes = []): Subscription
{
    return $customer->subscriptions()->create($attributes + [
        'name' => 'Question submission plan',
        'started_at' => now()->subDay(),
        'expired_at' => now()->addDays(29),
        'duration' => 30,
        'amount' => 1000,
        'status' => 'active',
    ]);
}

beforeEach(function () {
    $this->withoutVite();
    $this->customer = User::factory()->create(['user_type' => UserType::Customer->value, 'account_type' => AccountType::Paid]);
    questionSubmissionSubscription($this->customer);
    $this->admin = User::factory()->create(['user_type' => UserType::SuperAdmin->value]);
    $pattern = Pattern::create(['name' => 'Sample pattern', 'status' => 1]);
    $class = SchoolClass::create(['name' => 'Sample class', 'status' => 1]);
    $subject = Subject::create(['name_eng' => 'Biology', 'subject_type' => 'topic-wise', 'status' => 1]);
    $this->scope = ['pattern_id' => $pattern->id, 'class_id' => $class->id, 'subject_id' => $subject->id];
    $pattern->classes()->attach($class);
    ClassSubject::create($this->scope);
    $this->chapter = Chapter::create($this->scope + ['name' => 'Cells', 'chapter_number' => 1, 'status' => 1]);
    $this->topic = Topic::create(['chapter_id' => $this->chapter->id, 'name' => 'Mitosis', 'status' => 1]);
    $type = QuestionType::create(['name' => 'MCQs', 'heading_en' => 'Choose the correct answer', 'schema_key' => 'objective_mcq', 'is_objective' => true, 'status' => 1]);
    $this->bankQuestion = Question::create([
        'chapter_id' => $this->chapter->id,
        'topic_id' => $this->topic->id,
        'question_type_id' => $type->id,
        'statement_en' => 'A question already in the bank',
        'status' => 1,
    ]);
    $this->payload = [
        'chapter_id' => $this->chapter->id,
        'topic_id' => $this->topic->id,
        'question_type_id' => $type->id,
        'status' => 1,
        'content' => [
            'prompt_en' => 'Which process produces two daughter cells?',
            'prompt_ur' => 'دو خلیے کس عمل سے بنتے ہیں؟',
            'options' => [
                ['text_en' => 'Mitosis', 'is_correct' => true],
                ['text_en' => 'Meiosis', 'is_correct' => false],
            ],
        ],
    ];
});

it('publishes the edited version once and locks the approved customer submission', function () {
    $this->actingAs($this->customer)->get(route('customer.my-questions.create', $this->scope))
        ->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('customer/question-submissions/show')->where('formOptions.chapters.0.topics.0.id', $this->topic->id));

    $this->post(route('customer.my-questions.store'), $this->payload)->assertSessionHasNoErrors()->assertRedirect();
    $submission = QuestionSubmission::sole();
    expect($submission->status)->toBe('pending');
    $this->assertDatabaseCount('questions', 1);

    $this->actingAs($this->admin)->get(route('superadmin.review-questions.index'))
        ->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('superadmin/question-submissions/index')->where('items.data.0.id', $submission->id));
    $this->get(route('superadmin.review-questions.show', $submission))
        ->assertOk()->assertInertia(fn (Assert $page) => $page
        ->component('superadmin/question-submissions/show')->where('submission.payload.content.options.0.is_correct', true));

    $review = $this->payload + ['revision' => 1];
    $review['content']['prompt_en'] = 'Which process creates two daughter cells?';
    $this->post(route('superadmin.review-questions.approve', $submission), $review)->assertSessionHasNoErrors()->assertRedirect();
    $question = Question::whereKeyNot($this->bankQuestion->id)->sole();
    expect($question->statement_en)->toBe($review['content']['prompt_en'])
        ->and($question->options()->where('is_correct', true)->sole()->text_en)->toBe('Mitosis')
        ->and($submission->refresh()->published_question_id)->toBe($question->id);
    $this->postJson(route('superadmin.review-questions.approve', $submission), $review)->assertJsonValidationErrors('revision');
    $this->assertDatabaseCount('questions', 2);

    $this->actingAs($this->customer)->get(route('customer.my-questions.show', $submission))
        ->assertOk()->assertInertia(fn (Assert $page) => $page
        ->where('submission.pattern', 'Sample pattern')
        ->where('submission.class_name', 'Sample class')
        ->where('submission.subject', 'Biology')
        ->where('submission.type', 'MCQs')
        ->where('submission.chapter', 'Cells')
        ->where('submission.topic', 'Mitosis')
        ->where('submission.status', 'approved')->where('submission.canWithdraw', false)->where('formOptions', null));
    $this->putJson(route('customer.my-questions.update', $submission), $this->payload + ['revision' => 2])->assertForbidden();
    $this->deleteJson(route('customer.my-questions.destroy', $submission), ['revision' => 2])->assertForbidden();
});

it('isolates customer lists and rejects submissions outside the active subscription scope', function () {
    $this->actingAs($this->customer)->post(route('customer.my-questions.store'), $this->payload)->assertSessionHasNoErrors();
    $submission = QuestionSubmission::sole();
    $other = User::factory()->create(['user_type' => UserType::Customer->value, 'account_type' => AccountType::Paid]);
    $otherSubscription = questionSubmissionSubscription($other);
    $this->actingAs($other)->get(route('customer.my-questions.index'))
        ->assertOk()->assertInertia(fn (Assert $page) => $page->has('items.data', 0));
    $this->get(route('customer.my-questions.show', $submission))->assertNotFound();
    $this->putJson(route('customer.my-questions.update', $submission), $this->payload + ['revision' => 1])->assertForbidden();
    $this->deleteJson(route('customer.my-questions.destroy', $submission), ['revision' => 1])->assertNotFound();
    $this->postJson(route('superadmin.review-questions.approve', $submission), $this->payload + ['revision' => 1])->assertRedirect(route('dashboard'));
    $this->assertDatabaseCount('questions', 1);

    $otherSubject = Subject::create(['name_eng' => 'Chemistry', 'subject_type' => 'chapter-wise', 'status' => 1]);
    ClassSubject::create(array_replace($this->scope, ['subject_id' => $otherSubject->id]));
    $otherSubscription->update(['subject_access' => [$otherSubject->id]]);
    $this->get(route('customer.my-questions.create', $this->scope))->assertForbidden();
    $this->postJson(route('customer.my-questions.store'), $this->payload)->assertForbidden();

    $restricted = User::factory()->create(['user_type' => UserType::SuperAdmin->value, 'created_by' => $this->admin->id]);
    $this->actingAs($restricted)->get(route('superadmin.review-questions.index'))->assertForbidden();
});

it('requires a paid account and a current subscription to open or post to My Questions', function () {
    $this->actingAs($this->customer)->get(route('customer.my-questions.index'))
        ->assertOk()->assertInertia(fn (Assert $page) => $page->where('auth.school_context.can_submit_questions', true));

    $trial = User::factory()->create(['user_type' => UserType::Customer->value, 'account_type' => AccountType::Trial]);
    questionSubmissionSubscription($trial);
    $this->actingAs($trial)->get(route('dashboard'))->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('auth.school_context.can_submit_questions', false));
    $this->get(route('customer.my-questions.index'))->assertForbidden();
    $this->postJson(route('customer.my-questions.store'), $this->payload)->assertForbidden();
    $this->postJson(route('customer.my-questions.images'))->assertForbidden();

    $paid = User::factory()->create(['user_type' => UserType::Customer->value, 'account_type' => AccountType::Paid]);
    $this->actingAs($paid)->postJson(route('customer.my-questions.store'), $this->payload)->assertForbidden();
    $subscription = questionSubmissionSubscription($paid, ['expired_at' => now()->subMinute()]);
    $this->get(route('customer.my-questions.index'))->assertForbidden();
    $this->postJson(route('customer.my-questions.store'), $this->payload)->assertForbidden();

    $subscription->update(['started_at' => now()->addDay(), 'expired_at' => now()->addDays(31)]);
    $this->postJson(route('customer.my-questions.store'), $this->payload)->assertForbidden();
    $this->assertDatabaseCount('question_submissions', 0);
});

it('requires a fresh revision and lets a customer revise and resubmit after rejection', function () {
    $this->actingAs($this->customer)->post(route('customer.my-questions.store'), $this->payload)->assertSessionHasNoErrors();
    $submission = QuestionSubmission::sole();
    $this->put(route('customer.my-questions.update', $submission), $this->payload + ['revision' => 1])->assertSessionHasNoErrors();
    $this->actingAs($this->admin)->postJson(route('superadmin.review-questions.reject', $submission), [
        'revision' => 1, 'reason' => 'Clarify the options.',
    ])->assertJsonValidationErrors('revision');
    $this->post(route('superadmin.review-questions.reject', $submission), ['revision' => 2, 'reason' => 'Clarify the options.'])
        ->assertSessionHasNoErrors();
    $this->actingAs($this->customer)->get(route('customer.my-questions.show', $submission))
        ->assertOk()->assertInertia(fn (Assert $page) => $page
        ->where('submission.status', 'rejected')->where('submission.reason', 'Clarify the options.'));
    $this->put(route('customer.my-questions.update', $submission), $this->payload + ['revision' => 3])->assertSessionHasNoErrors();
    expect($submission->refresh()->status)->toBe('pending');
    $this->assertDatabaseCount('questions', 1);
});

it('shows matching bank questions to reviewers and filters customer submissions by location', function () {
    $payload = $this->payload;
    $payload['content']['prompt_en'] = '<p onclick="alert(1)">Untrusted content</p>';
    $this->actingAs($this->customer)->postJson(route('customer.my-questions.store'), $payload)
        ->assertJsonValidationErrors('content');
    $this->post(route('customer.my-questions.store'), $this->payload)->assertSessionHasNoErrors();
    $submission = QuestionSubmission::sole();
    $existing = Question::create($submission->payload);

    $this->get(route('customer.my-questions.index', $this->scope + [
        'chapter_id' => $this->chapter->id, 'topic_id' => $this->topic->id,
    ]))->assertOk()->assertInertia(fn (Assert $page) => $page
        ->where('items.data.0.id', $submission->id)
        ->where('chapters.0.id', $this->chapter->id)
        ->where('topics.0.id', $this->topic->id));
    $this->actingAs($this->admin)->get(route('superadmin.review-questions.show', $submission))
        ->assertOk()->assertInertia(fn (Assert $page) => $page
        ->where('matches.0.id', $existing->id));
});

it('keeps submission images private and copies referenced images into the bank on approval', function () {
    $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9xQAAAAASUVORK5CYII=');
    $location = $this->actingAs($this->customer)->postJson(route('customer.my-questions.images'), [
        'file' => UploadedFile::fake()->createWithContent('diagram.png', $png),
    ])->assertCreated()->json('location');
    $payload = $this->payload;
    $payload['content']['prompt_en'] = '<img src="'.$location.'" alt="Diagram">';
    $this->get($location)->assertOk();
    $this->post(route('customer.my-questions.store'), $payload)->assertSessionHasNoErrors();
    $submission = QuestionSubmission::sole();
    $publicPath = route('question-images.show', basename($location), false);
    $this->get($publicPath)->assertNotFound();

    $other = User::factory()->create(['user_type' => UserType::Customer->value, 'account_type' => AccountType::Paid]);
    questionSubmissionSubscription($other);
    $this->actingAs($other)->get($location)->assertNotFound();
    $this->postJson(route('customer.my-questions.store'), $payload)->assertJsonValidationErrors('content');
    $this->actingAs($this->admin)->get($location)->assertOk();
    $this->post(route('superadmin.review-questions.approve', $submission), $payload + ['revision' => 1])->assertSessionHasNoErrors();
    $this->get($publicPath)->assertOk();
    expect(Question::findOrFail($submission->refresh()->published_question_id)->statement_en)->toContain($publicPath);
});

it('returns My Questions dropdown options in their catalog order', function () {
    $this->chapter->pattern->update(['name' => 'Alphabetically first pattern', 'sort_order' => 20]);
    $firstPattern = Pattern::create(['name' => 'Zulu pattern', 'sort_order' => 1, 'status' => 1]);
    $this->chapter->schoolClass->update(['name' => '10th', 'sort_order' => 2]);
    $firstClass = SchoolClass::create(['name' => '9th', 'sort_order' => 1, 'status' => 1]);
    $firstSubject = Subject::create(['name_eng' => 'Algebra', 'subject_type' => 'chapter-wise', 'status' => 1]);

    Chapter::create(array_replace($this->scope, ['pattern_id' => $firstPattern->id]) + ['name' => 'Other pattern chapter', 'status' => 1]);
    Chapter::create(array_replace($this->scope, ['class_id' => $firstClass->id]) + ['name' => 'Biology chapter', 'status' => 1]);
    Chapter::create(array_replace($this->scope, ['class_id' => $firstClass->id, 'subject_id' => $firstSubject->id]) + [
        'name' => 'Algebra chapter', 'status' => 1,
    ]);
    $this->chapter->update(['group_name' => 'Unit B']);
    $firstChapter = Chapter::create($this->scope + ['name' => 'Chapter 10', 'chapter_number' => 10, 'group_name' => 'Unit A', 'status' => 1]);
    $laterTopic = Topic::create(['chapter_id' => $firstChapter->id, 'name' => 'First alphabetically', 'sort_id' => 5, 'status' => 1]);
    $firstTopic = Topic::create(['chapter_id' => $firstChapter->id, 'name' => 'Zulu topic', 'sort_id' => 1, 'status' => 1]);

    $this->actingAs($this->customer)->get(route('customer.my-questions.index', $this->scope + ['chapter_id' => $firstChapter->id]))
        ->assertOk()->assertInertia(fn (Assert $page) => $page
        ->has('scopes', 4)
        ->where('scopes.0.pattern_id', $firstPattern->id)
        ->where('scopes.1.class_id', $firstClass->id)
        ->where('scopes.1.subject_id', $firstSubject->id)
        ->where('scopes.2.subject_id', $this->scope['subject_id'])
        ->where('scopes.3.class_id', $this->scope['class_id'])
        ->where('chapters.0.id', $firstChapter->id)
        ->where('chapters.1.id', $this->chapter->id)
        ->where('topics.0.id', $firstTopic->id)
        ->where('topics.1.id', $laterTopic->id));
});

it('offers only bank question types used in the selected customer scope', function () {
    $otherType = QuestionType::create([
        'name' => 'Other MCQs', 'heading_en' => 'Choose the correct answer',
        'schema_key' => 'objective_mcq', 'is_objective' => true, 'status' => 1,
    ]);
    $otherSubject = Subject::create(['name_eng' => 'Physics', 'subject_type' => 'chapter-wise', 'status' => 1]);
    $otherScope = array_replace($this->scope, ['subject_id' => $otherSubject->id]);
    $otherChapter = Chapter::create($otherScope + ['name' => 'Forces', 'status' => 1]);
    Question::create([
        'chapter_id' => $otherChapter->id, 'question_type_id' => $otherType->id,
        'statement_en' => 'A question in another subject', 'status' => 1,
    ]);

    $url = route('customer.my-questions.create', $this->scope);
    $this->actingAs($this->customer)->get($url)->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->has('formOptions.questionTypes', 1)
            ->where('formOptions.questionTypes.0.id', $this->bankQuestion->question_type_id));
    $this->postJson(route('customer.my-questions.store'), array_replace($this->payload, ['question_type_id' => $otherType->id]))
        ->assertJsonValidationErrors('question_type_id');
    $this->bankQuestion->delete();
    $this->get($url)->assertOk()->assertInertia(fn (Assert $page) => $page->has('formOptions.questionTypes', 0));
});
