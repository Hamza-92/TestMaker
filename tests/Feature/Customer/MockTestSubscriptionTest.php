<?php

use App\Enums\AccountType;
use App\Enums\UserType;
use App\Models\MockTestStudent;
use App\Models\SchoolClass;
use App\Models\User;
use App\Support\AppUserAccess;
use App\Support\CustomerPaymentAccess;
use App\Support\Qat\QatAccess;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->admin = User::factory()->create(['user_type' => UserType::SuperAdmin]);
    $this->owner = User::factory()->create(['user_type' => UserType::Customer, 'account_type' => AccountType::Paid]);
    $this->url = '/superadmin/customers/'.$this->owner->id.'/subscriptions';
    $this->config = ['inherit' => false, 'scope' => null, 'chapters' => [], 'limit' => 1];
    $this->values = [
        'name' => 'Family', 'amount' => 600, 'started_at' => today()->toDateString(),
        'duration' => 30, 'status' => 'active', 'mock_only' => true,
    ];
});

it('sells a standalone plan without granting standard or QAT features and keeps the plan type on edit', function () {
    $this->actingAs($this->admin)->get($this->url.'/add?mock_only=1')
        ->assertInertia(fn (Assert $page) => $page->where('mockOnly', true));
    $this->post($this->url, $this->values)->assertSessionHasErrors('mock_portals');
    $this->post($this->url, $this->values + ['mock_portals' => ['parent' => ['limit' => 0] + $this->config]])->assertSessionHasErrors('mock_portals');
    $this->post($this->url, $this->values + [
        'allow_qat_tests' => true, 'allow_teachers' => true, 'allow_online_mcq_tests' => true,
        'mock_portals' => json_encode(['parent' => $this->config]),
    ])->assertSessionHasNoErrors();
    $plan = $this->owner->subscriptions()->sole();
    expect($plan->mock_only)->toBeTrue()->and($plan->allow_qat_tests)->toBeFalse()
        ->and($plan->allow_teachers)->toBeFalse()->and($plan->allow_online_mcq_tests)->toBeFalse()
        ->and($this->owner->activeSchoolSubscription())->toBeNull();
    $this->get("$this->url/$plan->id/edit")->assertInertia(fn (Assert $page) => $page
        ->where('subscription.mock_only', true)->where('subscription.mock_portals.parent.limit', 1));
    $this->actingAs($this->owner)->get('/dashboard')->assertRedirect('/mock-tests');
    $this->get('/mock-tests/portal/parent')->assertOk();
    $this->get('/mock-tests/portal/school')->assertForbidden();
    $this->get('/papers/generate')->assertForbidden();
    $this->actingAs($this->admin)->put("$this->url/$plan->id", [
        'mock_only' => false, 'duration' => 60, 'mock_portals' => ['school' => $this->config],
    ] + $this->values)->assertSessionHasNoErrors();
    expect($plan->fresh()->mock_only)->toBeTrue();
    $this->actingAs($this->owner)->get('/mock-tests/portal/school')->assertOk();
    $this->get('/mock-tests/portal/parent')->assertForbidden();
});

it('preserves standard and QAT access, quotas and payment holds across separate portal purchases', function (bool $qatOnly) {
    $base = $this->owner->subscriptions()->create([
        'name' => 'Primary', 'amount' => 500, 'status' => 'active', 'started_at' => now()->subMonth(),
        'duration' => 365, 'expired_at' => now()->addMonths(11), 'created_by' => $this->admin->id,
        'allow_qat_tests' => true, 'access_scope' => $qatOnly ? [] : null,
        'is_question_based' => true, 'allowed_questions' => 100, 'remaining_questions' => 57,
    ]);
    $this->actingAs($this->admin);
    foreach (['parent', 'school'] as $portal) {
        $this->post($this->url, $this->values + ['mock_portals' => [$portal => $this->config]])->assertSessionHasNoErrors();
    }
    $this->actingAs($this->owner)->get('/mock-tests')->assertInertia(fn (Assert $page) => $page
        ->has('portal_urls', 2)->where('auth.school_context.qat_only', $qatOnly)
        ->where('auth.school_context.allow_qat_tests', true));
    expect($this->owner->activeSchoolSubscription()->id)->toBe($base->id)
        ->and(QatAccess::only($this->owner))->toBe($qatOnly)
        ->and(AppUserAccess::resolve($this->owner)['scope'])->toBe($qatOnly ? [] : null);
    [$parent, $school] = $this->owner->subscriptions()->where('mock_only', true)->orderBy('id')->get();
    $parent->update(['expired_at' => now()->subSecond()]);
    $this->get('/mock-tests/portal/parent')->assertForbidden();
    $this->get('/mock-tests/portal/school')->assertOk();
    $school->update(['started_at' => now()->subWeek(), 'payment_due_date' => now()->subDay()]);
    $blocked = $this->get('/mock-tests/portal/school');
    $qatOnly ? $blocked->assertRedirect(route('customer.qat.index')) : $blocked->assertForbidden();
    expect(app(CustomerPaymentAccess::class)->syncCustomer($this->owner))->toBeFalse()
        ->and($base->fresh()->remaining_questions)->toBe(57);
    $parent->update(['expired_at' => now()->addMonth()]);
    $this->get('/mock-tests/portal/parent')->assertOk();
})->with([false, true]);

it('bundles both portals and enforces independent capacity even for inactive logins', function () {
    $grade = SchoolClass::create(['name' => 'Class 9', 'status' => 1]);
    $this->actingAs($this->admin)->post($this->url, [
        'name' => 'Primary', 'mock_only' => false, 'allow_qat_tests' => true,
        'mock_portals' => ['parent' => $this->config, 'school' => ['inherit' => true, 'limit' => null] + $this->config],
    ] + $this->values)->assertSessionHasNoErrors();
    $profile = ['name' => 'Alex', 'password' => '654321', 'class_id' => $grade->id];
    $this->actingAs($this->owner)->post('/mock-tests/students?portal=parent', $profile)->assertSessionHasNoErrors();
    MockTestStudent::sole()->update(['is_active' => false]);
    $this->post('/mock-tests/students?portal=parent', $profile)->assertSessionHasErrors('name');
    $this->get('/mock-tests/portal/parent')->assertInertia(fn (Assert $page) => $page
        ->where('student_limit', 1)->where('seats_used', 1));
    $this->post('/mock-tests/students?portal=school', $profile + ['section' => 'A', 'roll_number' => '1'])->assertSessionHasNoErrors();
    expect(MockTestStudent::count())->toBe(2)->and($this->owner->activeSchoolSubscription()->allow_qat_tests)->toBeTrue();
});

it('retains empty paper scope on QAT bundles with multipart form values', function () {
    $this->actingAs($this->admin)->post($this->url, [
        'name' => 'Primary', 'mock_only' => '0', 'allow_qat_tests' => '1', 'empty_standard_scope' => '1',
        'mock_portals' => json_encode(['school' => $this->config]),
    ] + $this->values)->assertSessionHasNoErrors();
    $this->actingAs($this->owner)->get('/mock-tests/portal/school')->assertOk();
    expect(QatAccess::only($this->owner))->toBeTrue()->and(AppUserAccess::resolve($this->owner)['scope'])->toBe([]);
    $this->get('/papers/generate')->assertRedirect(route('customer.qat.index'));
});

it('assigns teacher permissions only for school grants and resolves overlapping plans without stacking seats', function () {
    $teacher = User::factory()->create(['user_type' => UserType::Teacher, 'school_id' => $this->owner->id, 'teacher_permissions' => []]);
    $this->owner->subscriptions()->create([
        'name' => 'Primary', 'amount' => 500, 'status' => 'active', 'started_at' => now()->subWeek(),
        'duration' => 365, 'expired_at' => now()->addMonths(11), 'created_by' => $this->admin->id,
        'allow_teachers' => true, 'allow_mock_tests' => true, 'mock_portals' => ['parent' => $this->config],
    ]);
    $url = route('customer.teachers.permissions.update', $teacher);
    $permissions = ['permissions' => ['use_mock_tests'], 'access_scope' => null];
    $this->actingAs($this->owner)->put($url, $permissions)->assertSessionHasErrors('permissions.0');
    foreach ([8, 3] as $seats) {
        $this->actingAs($this->admin)->post($this->url, $this->values + [
            'mock_portals' => ['school' => ['limit' => $seats] + $this->config],
        ])->assertSessionHasNoErrors();
    }
    $this->actingAs($this->owner)->get('/mock-tests/portal/school')->assertInertia(fn (Assert $page) => $page->where('student_limit', 3));
    $this->put($url, $permissions)->assertSessionHasNoErrors();
    $this->actingAs($teacher->fresh())->get('/mock-tests/portal/parent')->assertForbidden();
    $this->get('/mock-tests/portal/school')->assertOk();
    $this->owner->subscriptions()->where('mock_only', true)->latest('id')->first()->update(['status' => 'expired']);
    $this->actingAs($this->owner)->get('/mock-tests/portal/school')->assertInertia(fn (Assert $page) => $page->where('student_limit', 8));
});
