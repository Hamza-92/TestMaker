<?php

use App\Enums\AccountType;
use App\Enums\UserStatus;
use App\Enums\UserType;
use App\Models\ClassSubject;
use App\Models\Paper;
use App\Models\Pattern;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\Subscription;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;

uses(RefreshDatabase::class);

function quotaCustomer(int $allowed = 5, ?int $remaining = null): User
{
    $customer = User::factory()->create([
        'user_type' => UserType::Customer->value,
        'status' => UserStatus::Active->value,
        'account_type' => AccountType::Paid->value,
    ]);

    quotaSubscription($customer, $allowed, $remaining);

    return $customer;
}

function quotaSubscription(User $customer, int $allowed, ?int $remaining, array $attributes = []): Subscription
{
    return $customer->subscriptions()->create($attributes + [
        'name' => 'Primary',
        'is_question_based' => true,
        'allowed_questions' => $allowed,
        'remaining_questions' => $remaining,
        'amount' => 0,
        'started_at' => now()->subDay(),
        'duration' => 30,
        'expired_at' => now()->addDays(29),
        'status' => 'active',
        'created_by' => $customer->id,
    ]);
}

test('generation deducts once and reports the shared balance on dashboard and profile', function () {
    $customer = quotaCustomer(5, 4);
    $pattern = Pattern::create(['name' => 'School Board', 'status' => 1]);
    $class = SchoolClass::create(['name' => 'Class 5', 'status' => 1]);
    $subject = Subject::create(['name_eng' => 'English', 'subject_type' => 'chapter-wise', 'status' => 1]);
    ClassSubject::create(['pattern_id' => $pattern->id, 'class_id' => $class->id, 'subject_id' => $subject->id]);

    $payload = [
        'generation_key' => 'paper_test_one',
        'sections' => [['questions' => [['id' => 'one', 'text' => 'Private question'], ['id' => 'two']]]],
        'scope' => ['patternId' => $pattern->id, 'classId' => $class->id, 'subjectId' => $subject->id],
    ];
    $this->actingAs($customer)->postJson(route('customer.papers.generate.charge'), $payload)
        ->assertOk()->assertJsonPath('quota.remaining', 2);

    $this->postJson(route('customer.papers.generate.charge'), $payload)->assertOk()->assertJsonPath('quota.remaining', 2);

    $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
        ->component('customer/dashboard-view')
        ->where('school.question_quota.remaining', 2)
        ->where('stats.papers_generated', 0)
        ->where('stats.questions_used', 2)
        ->where('stats.question_usage_url', route('customer.question-usage', absolute: false)));
    $this->get(route('customer.profile'))->assertInertia(fn (Assert $page) => $page
        ->component('customer/profile')->where('questionQuota.remaining', 2));
    $this->get(route('customer.question-usage'))->assertInertia(fn (Assert $page) => $page
        ->component('customer/question-usage-history')
        ->where('questionsUsed', 2)
        ->has('entries.data', 1)
        ->where('entries.data.0.questions', 2)
        ->where('entries.data.0.generated_by', $customer->name)
        ->where('entries.data.0.paper_name', null)
        ->where('entries.data.0.pattern', 'School Board')
        ->where('entries.data.0.class_name', 'Class 5')
        ->where('entries.data.0.subject', 'English')
        ->where('entries.data.0.earlier_record', false)
        ->missing('entries.data.0.subscription_name')
        ->missing('entries.data.0.paper_data'))
        ->assertDontSee('Private question');
    $event = DB::table('subscription_question_usage_events')->sole();
    expect(json_decode($event->paper_context, true))->toBe([
        'source' => 'paper_generation',
        'pattern' => 'School Board',
        'class_name' => 'Class 5',
        'subject' => 'English',
    ]);
});

test('generation stops before exceeding the remaining balance', function () {
    $customer = quotaCustomer(5, 1);

    $this->actingAs($customer)->postJson(route('customer.papers.generate.charge'), [
        'generation_key' => 'paper_test_too_many',
        'sections' => [['questions' => [['id' => 'one'], ['id' => 'two']]]],
    ])->assertUnprocessable()->assertJsonValidationErrors('paper');

    expect($customer->activeSchoolSubscription()->fresh()->remaining_questions)->toBe(1);
});

test('overlapping subscriptions spend the newest balance first and report the combined balance', function () {
    $customer = quotaCustomer(5, 2);
    $newer = $customer->activeSchoolSubscription();
    $older = quotaSubscription($customer, 10, 5, ['started_at' => now()->subDays(7)]);

    $this->actingAs($customer)->postJson(route('customer.papers.generate.charge'), [
        'generation_key' => 'paper_overlap_split',
        'sections' => [['questions' => [['id' => 1], ['id' => 2], ['id' => 3]]]],
    ])->assertOk()
        ->assertJsonPath('quota.allowed', 15)
        ->assertJsonPath('quota.remaining', 4);

    expect($newer->fresh()->remaining_questions)->toBe(0)
        ->and($older->fresh()->remaining_questions)->toBe(4);

    $this->postJson(route('customer.papers.generate.charge'), [
        'generation_key' => 'paper_overlap_fallback',
        'sections' => [['questions' => [['id' => 1]]]],
    ])->assertOk()->assertJsonPath('quota.remaining', 3);

    expect($newer->fresh()->remaining_questions)->toBe(0)
        ->and($older->fresh()->remaining_questions)->toBe(3);

    $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
        ->component('customer/dashboard-view')
        ->where('school.question_quota.allowed', 15)
        ->where('school.question_quota.remaining', 3));
    $this->get(route('customer.profile'))->assertInertia(fn (Assert $page) => $page
        ->component('customer/profile')
        ->where('questionQuota.allowed', 15)
        ->where('questionQuota.remaining', 3));
});

test('saving and retrying across two cards only deducts newly added questions', function () {
    $customer = quotaCustomer(5, 2);
    $newer = $customer->activeSchoolSubscription();
    $older = quotaSubscription($customer, 10, 5, ['started_at' => now()->subDays(7)]);
    $key = 'paper_overlap_retry';

    $this->actingAs($customer)->postJson(route('customer.papers.generate.charge'), [
        'generation_key' => $key,
        'sections' => [['questions' => [['id' => 1]]]],
    ])->assertOk()->assertJsonPath('quota.remaining', 6);

    $usage = DB::table('subscription_question_usages')->where('generation_key', $key);
    expect($usage->value('fallback_question_allocations'))->toBeNull()
        ->and($older->fresh()->remaining_questions)->toBe(5);

    $sections = [['questions' => [['id' => 1], ['id' => 2], ['id' => 3], ['id' => 4]]]];
    $payload = [
        'name' => 'Expanded paper',
        'total_marks' => 4,
        'paper_data' => ['paper' => ['id' => $key, 'sections' => $sections]],
    ];
    $saved = $this->postJson(route('customer.papers.store'), $payload)->assertCreated();
    $this->postJson(route('customer.papers.store'), $payload)
        ->assertCreated()->assertJsonPath('id', $saved->json('id'));
    $this->postJson(route('customer.papers.generate.charge'), [
        'generation_key' => $key,
        'sections' => $sections,
    ])->assertOk()->assertJsonPath('quota.remaining', 3);

    $record = $usage->first();
    expect($newer->fresh()->remaining_questions)->toBe(0)
        ->and($older->fresh()->remaining_questions)->toBe(3)
        ->and((int) $record->subscription_id)->toBe($newer->id)
        ->and((int) $record->question_count)->toBe(4)
        ->and(json_decode($record->fallback_question_allocations, true))->toBe([$older->id => 2]);

    $this->get(route('customer.question-usage'))->assertInertia(fn (Assert $page) => $page
        ->where('questionsUsed', 4)
        ->has('entries.data', 2)
        ->where('entries.data.0.source', 'paper_save')
        ->where('entries.data.0.questions', 3)
        ->where('entries.data.1.source', 'paper_generation')
        ->where('entries.data.1.paper_name', 'Expanded paper')
        ->where('entries.data.1.questions', 1));
    $saveEvent = DB::table('subscription_question_usage_events')->where('question_count', 3)->sole();
    expect(json_decode($saveEvent->subscription_allocations, true))->toBe([$newer->id => 1, $older->id => 2]);
});

test('prior deductions remain visible when a paper receives a new charge', function () {
    $customer = quotaCustomer(10, 5);
    $subscription = $customer->activeSchoolSubscription();
    $paper = $customer->papers()->create([
        'name' => 'Earlier saved paper',
        'class_name' => 'Class 6',
        'subject' => 'Science',
        'paper_data' => ['paper' => ['sections' => []]],
    ]);
    $olderDate = now()->subDay()->startOfSecond();
    foreach ([['paper_existing_saved', 3, $paper->id], ['paper_existing_preview', 2, null]] as [$key, $count, $paperId]) {
        DB::table('subscription_question_usages')->insert([
            'subscription_id' => $subscription->id,
            'user_id' => $customer->id,
            'paper_id' => $paperId,
            'generation_key' => $key,
            'question_count' => $count,
            'created_at' => $olderDate,
            'updated_at' => $olderDate,
        ]);
    }

    $this->actingAs($customer)->postJson(route('customer.papers.generate.charge'), [
        'generation_key' => 'paper_existing_saved',
        'sections' => [['questions' => [['id' => 1], ['id' => 2], ['id' => 3], ['id' => 4]]]],
    ])->assertOk()->assertJsonPath('quota.remaining', 4);

    $this->get(route('customer.question-usage'))->assertInertia(fn (Assert $page) => $page
        ->where('questionsUsed', 6)
        ->has('entries.data', 3)
        ->where('entries.data.0.questions', 1)
        ->where('entries.data.0.earlier_record', false)
        ->where('entries.data.1.questions', 2)
        ->where('entries.data.1.earlier_record', true)
        ->where('entries.data.1.paper_name', null)
        ->where('entries.data.2.questions', 3)
        ->where('entries.data.2.charged_at', $olderDate->toISOString())
        ->where('entries.data.2.paper_name', 'Earlier saved paper')
        ->where('entries.data.2.class_name', 'Class 6')
        ->where('entries.data.2.subject', 'Science'));
    $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page->where('stats.questions_used', 6));
});

test('history is scoped to the paying school and to the teacher who generated the paper', function () {
    $school = quotaCustomer(20);
    $otherSchool = quotaCustomer(20);
    $teacher = User::factory()->create([
        'name' => 'Generating teacher',
        'user_type' => UserType::Teacher,
        'status' => UserStatus::Active,
        'school_id' => $school->id,
        'teacher_permissions' => ['generate_papers', 'view_school_papers'],
    ]);

    foreach ([$school, $teacher, $otherSchool] as $actor) {
        $this->actingAs($actor)->postJson(route('customer.papers.generate.charge'), [
            'generation_key' => 'paper_scope_'.$actor->id,
            'sections' => [['questions' => [['id' => 1]]]],
        ])->assertOk();
    }

    $this->actingAs($school)->get(route('customer.question-usage'))->assertInertia(fn (Assert $page) => $page
        ->where('questionsUsed', 2)
        ->has('entries.data', 2)
        ->where('entries.data.0.generated_by', $teacher->name));
    $this->actingAs($teacher)->get(route('customer.question-usage'))->assertInertia(fn (Assert $page) => $page
        ->where('questionsUsed', 1)
        ->has('entries.data', 1)
        ->where('entries.data.0.generated_by', $teacher->name));
    $this->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page->where('stats.questions_used', 1));
    $this->actingAs($otherSchool)->get(route('customer.question-usage'))->assertInertia(fn (Assert $page) => $page
        ->where('questionsUsed', 1)
        ->has('entries.data', 1)
        ->where('entries.data.0.generated_by', $otherSchool->name));
});

test('insufficient combined quota leaves every balance intact and ignores unusable cards', function () {
    $customer = quotaCustomer(5, 1);
    $newer = $customer->activeSchoolSubscription();
    $older = quotaSubscription($customer, 10, 1, ['started_at' => now()->subDays(7)]);
    $expired = quotaSubscription($customer, 20, 20, [
        'started_at' => now()->subDays(40),
        'expired_at' => now()->subDays(10),
    ]);
    $cancelled = quotaSubscription($customer, 20, 20, [
        'status' => 'cancelled',
        'started_at' => now()->subDays(4),
    ]);
    $unlimited = quotaSubscription($customer, 0, 0, ['started_at' => now()->subDays(3)]);
    quotaCustomer(20, 20);

    $this->actingAs($customer)->postJson(route('customer.papers.generate.charge'), [
        'generation_key' => 'paper_overlap_insufficient',
        'sections' => [['questions' => [['id' => 1], ['id' => 2], ['id' => 3]]]],
    ])->assertUnprocessable()
        ->assertJsonPath('errors.paper.0', 'Only 2 subscription questions remain. This paper needs 3 more.');

    expect($newer->fresh()->remaining_questions)->toBe(1)
        ->and($older->fresh()->remaining_questions)->toBe(1)
        ->and($expired->fresh()->remaining_questions)->toBe(20)
        ->and($cancelled->fresh()->remaining_questions)->toBe(20)
        ->and($unlimited->fresh()->remaining_questions)->toBe(0);
    $this->assertDatabaseMissing('subscription_question_usages', ['generation_key' => 'paper_overlap_insufficient']);
});

test('saving a generated paper does not charge it again and multipart parts count', function () {
    $customer = quotaCustomer(5, 5);
    $sections = [[
        'questions' => [],
        'multipart' => ['rows' => [['parts' => [['question' => ['id' => 1]], ['question' => ['id' => 2]]]]]],
    ]];
    $this->actingAs($customer)->postJson(route('customer.papers.generate.charge'), [
        'generation_key' => 'paper_test_multipart', 'sections' => $sections,
    ])->assertOk()->assertJsonPath('quota.remaining', 3);

    $payload = [
        'name' => 'Multipart paper', 'total_marks' => 10, 'is_draft' => false,
        'paper_data' => ['paper' => ['id' => 'paper_test_multipart', 'sections' => $sections]],
    ];
    $this->actingAs($customer)->postJson(route('customer.papers.store'), $payload)->assertCreated();
    $this->actingAs($customer)->postJson(route('customer.papers.store'), $payload)->assertCreated();

    expect($customer->activeSchoolSubscription()->fresh()->remaining_questions)->toBe(3)
        ->and(Paper::query()->where('user_id', $customer->id)->count())->toBe(1);
});

test('saving more questions than the generated preview charges the difference', function () {
    $customer = quotaCustomer(5, 5);
    $this->actingAs($customer)->postJson(route('customer.papers.generate.charge'), [
        'generation_key' => 'paper_test_expanded',
        'sections' => [['questions' => [['id' => 'one']]]],
    ])->assertOk()->assertJsonPath('quota.remaining', 4);

    $this->actingAs($customer)->postJson(route('customer.papers.store'), [
        'name' => 'Expanded paper', 'total_marks' => 10, 'is_draft' => false,
        'paper_data' => ['paper' => [
            'id' => 'paper_test_expanded',
            'sections' => [['questions' => [['id' => 'one'], ['id' => 'two'], ['id' => 'three']]]],
        ]],
    ])->assertCreated();

    expect($customer->activeSchoolSubscription()->fresh()->remaining_questions)->toBe(2);
});

test('a teacher uses the school question balance and an existing null balance starts at the allowed total', function () {
    $school = quotaCustomer(4);
    $newer = $school->activeSchoolSubscription();
    $older = quotaSubscription($school, 2, 2, ['started_at' => now()->subDays(7)]);
    $teacher = User::factory()->create([
        'user_type' => UserType::Teacher->value,
        'status' => UserStatus::Active->value,
        'school_id' => $school->id,
        'teacher_permissions' => ['generate_papers'],
    ]);

    $this->actingAs($teacher)->postJson(route('customer.papers.generate.charge'), [
        'generation_key' => 'paper_teacher_one',
        'sections' => [['questions' => [['id' => 'one']]]],
    ])->assertOk()->assertJsonPath('quota.remaining', 5);

    expect($newer->fresh()->remaining_questions)->toBe(3)
        ->and($older->fresh()->remaining_questions)->toBe(2);

    $this->postJson(route('customer.papers.generate.charge'), [
        'generation_key' => 'paper_teacher_overlap',
        'sections' => [['questions' => [['id' => 1], ['id' => 2], ['id' => 3], ['id' => 4]]]],
    ])->assertOk()->assertJsonPath('quota.remaining', 1);

    expect($newer->fresh()->remaining_questions)->toBe(0)
        ->and($older->fresh()->remaining_questions)->toBe(1);
});

test('the superadmin customer profile receives the remaining balance for its subscription card', function () {
    $customer = quotaCustomer(12, 7);
    $admin = User::factory()->create(['user_type' => UserType::SuperAdmin->value]);

    $this->actingAs($admin)->get(route('superadmin.customers.show', $customer))
        ->assertInertia(fn (Assert $page) => $page
            ->component('superadmin/customers/show')
            ->where('customer.subscriptions.0.is_question_based', true)
            ->where('customer.subscriptions.0.allowed_questions', 12)
            ->where('customer.subscriptions.0.remaining_questions', 7));
});

test('zero allowed questions remains unlimited as in the old TestMaker', function () {
    $customer = quotaCustomer(0, 0);
    $older = quotaSubscription($customer, 5, 5, ['started_at' => now()->subDays(7)]);

    $this->actingAs($customer)->postJson(route('customer.papers.generate.charge'), [
        'generation_key' => 'paper_unlimited',
        'sections' => [['questions' => [['id' => 'one']]]],
    ])->assertOk()->assertJsonPath('quota', null);

    expect($customer->activeSchoolSubscription()->fresh()->remaining_questions)->toBe(0)
        ->and($older->fresh()->remaining_questions)->toBe(5);
});
