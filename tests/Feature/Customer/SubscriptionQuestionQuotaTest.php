<?php

use App\Enums\AccountType;
use App\Enums\UserStatus;
use App\Enums\UserType;
use App\Models\Paper;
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
    $sections = [['questions' => [['id' => 'one'], ['id' => 'two']]]];

    $this->actingAs($customer)->postJson(route('customer.papers.generate.charge'), [
        'generation_key' => 'paper_test_one', 'sections' => $sections,
    ])->assertOk()->assertJsonPath('quota.remaining', 2);

    $this->actingAs($customer)->postJson(route('customer.papers.generate.charge'), [
        'generation_key' => 'paper_test_one', 'sections' => $sections,
    ])->assertOk()->assertJsonPath('quota.remaining', 2);

    $this->actingAs($customer)->get(route('dashboard'))->assertInertia(fn (Assert $page) => $page
        ->component('customer/dashboard-view')->where('school.question_quota.remaining', 2));
    $this->actingAs($customer)->get(route('customer.profile'))->assertInertia(fn (Assert $page) => $page
        ->component('customer/profile')->where('questionQuota.remaining', 2));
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
