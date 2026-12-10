<?php

use App\Enums\AccountType;
use App\Enums\AuditEvent;
use App\Enums\UserType;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->admin = User::factory()->create(['user_type' => UserType::SuperAdmin]);
    $this->customer = User::factory()->create([
        'user_type' => UserType::Customer,
        'account_type' => AccountType::Paid,
    ]);
    $this->subscription = $this->customer->subscriptions()->create([
        'name' => 'Primary',
        'is_question_based' => true,
        'allowed_questions' => 100,
        'remaining_questions' => 35,
        'amount' => 1000,
        'started_at' => now()->subDay(),
        'expired_at' => now()->addDays(29),
        'duration' => 30,
        'status' => 'active',
        'created_by' => $this->admin->id,
    ]);
    $this->routeParams = [$this->customer, $this->subscription];
    $this->payload = [
        'name' => $this->subscription->name,
        'amount' => 1000,
        'is_question_based' => true,
        'allowed_questions' => 100,
        'started_at' => $this->subscription->started_at->toDateString(),
        'expired_at' => $this->subscription->expired_at->toDateString(),
        'status' => 'active',
    ];
});

test('an admin can see and adjust the balance and the audit log captures the values', function () {
    $this->actingAs($this->admin)->get(route('superadmin.customers.subscriptions.edit', $this->routeParams))
        ->assertInertia(fn (Assert $page) => $page
            ->component('superadmin/customers/subscriptions/edit')
            ->where('subscription.allowed_questions', 100)
            ->where('subscription.remaining_questions', 35));

    $this->put(route('superadmin.customers.subscriptions.update', $this->routeParams), [
        ...$this->payload, 'allowed_questions' => 120, 'remaining_questions' => '120',
    ])->assertRedirect(route('superadmin.customers.subscriptions.show', $this->routeParams));

    $log = $this->subscription->auditLogs()->sole();
    expect($this->subscription->fresh()->remaining_questions)->toBe(120)
        ->and($log->event)->toBe(AuditEvent::Updated)
        ->and($log->changed_by)->toBe($this->admin->id)
        ->and($log->old_values['remaining_questions'])->toBe(35)
        ->and($log->new_values['remaining_questions'])->toBe(120);

    $this->get(route('superadmin.customers.subscriptions.show', $this->routeParams))
        ->assertInertia(fn (Assert $page) => $page
            ->where('auditLogs.0.notes', 'Remaining questions changed from 35 to 120.'));
    $this->assertDatabaseEmpty('subscription_question_usages');
});

test('an edited balance must be a whole number between zero and the allowance', function (int|float $balance) {
    $this->actingAs($this->admin)->putJson(route('superadmin.customers.subscriptions.update', $this->routeParams), [
        ...$this->payload, 'remaining_questions' => $balance,
    ])->assertUnprocessable()->assertJsonValidationErrors('remaining_questions');

    expect($this->subscription->fresh()->remaining_questions)->toBe(35)
        ->and($this->subscription->auditLogs()->count())->toBe(0);
})->with([-1, 101, 1.5]);

test('an untouched balance keeps current usage and follows changes to the question allowance', function () {
    $this->actingAs($this->admin)->get(route('superadmin.customers.subscriptions.edit', $this->routeParams))->assertOk();
    $this->subscription->update(['remaining_questions' => 29]);

    $url = route('superadmin.customers.subscriptions.update', $this->routeParams);
    $this->put($url, [...$this->payload, 'amount' => 1500, 'remaining_questions' => null])->assertSessionHasNoErrors();

    expect($this->subscription->fresh()->remaining_questions)->toBe(29)
        ->and($this->subscription->auditLogs()->sole()->new_values)->not->toHaveKey('remaining_questions');

    $this->put($url, [...$this->payload, 'allowed_questions' => 120])->assertSessionHasNoErrors();

    expect($this->subscription->fresh()->remaining_questions)->toBe(49);
});

test('a legacy subscription shows its effective balance and accepts an explicit zero', function () {
    $this->subscription->update(['remaining_questions' => null]);

    $this->actingAs($this->admin)->get(route('superadmin.customers.subscriptions.edit', $this->routeParams))
        ->assertInertia(fn (Assert $page) => $page->where('subscription.remaining_questions', 100));
    $this->put(route('superadmin.customers.subscriptions.update', $this->routeParams), [
        ...$this->payload, 'remaining_questions' => '0',
    ])->assertSessionHasNoErrors();

    $log = $this->subscription->auditLogs()->sole();
    expect($this->subscription->fresh()->remaining_questions)->toBe(0)
        ->and($log->old_values['remaining_questions'])->toBe(100)
        ->and($log->new_values['remaining_questions'])->toBe(0);
});

test('a non-question subscription has no remaining question balance', function () {
    $this->subscription->update(['is_question_based' => false, 'allowed_questions' => null, 'remaining_questions' => null]);

    $this->actingAs($this->admin)->get(route('superadmin.customers.subscriptions.edit', $this->routeParams))
        ->assertInertia(fn (Assert $page) => $page->where('subscription.remaining_questions', null));
    $this->put(route('superadmin.customers.subscriptions.update', $this->routeParams), [
        ...$this->payload, 'is_question_based' => false, 'remaining_questions' => 100,
    ])->assertSessionHasNoErrors();

    expect($this->subscription->fresh()->remaining_questions)->toBeNull();
});
