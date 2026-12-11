<?php

use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Enums\UserType;
use App\Models\PaymentLog;
use App\Models\Subscription;
use App\Models\User;
use Carbon\Carbon;
use Database\Seeders\PermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;

uses(RefreshDatabase::class);

function makeSuperAdmin(): User
{
    return User::factory()->create([
        'user_type' => UserType::SuperAdmin->value,
    ]);
}

function makeCustomer(): User
{
    return User::factory()->create([
        'user_type' => UserType::Customer->value,
        'account_type' => 'paid',
    ]);
}

function makeSubscription(User $customer, User $creator, array $overrides = []): Subscription
{
    return Subscription::create(array_merge([
        'user_id' => $customer->id,
        'name' => 'Starter Plan',
        'pattern_access' => null,
        'class_access' => null,
        'subject_access' => null,
        'access_scope' => null,
        'allow_teachers' => false,
        'max_teachers' => null,
        'allowed_questions' => 100,
        'amount' => '1000.00',
        'started_at' => Carbon::parse('2026-04-18')->startOfDay(),
        'duration' => 30,
        'expired_at' => Carbon::parse('2026-05-18')->startOfDay(),
        'status' => 'active',
        'created_by' => $creator->id,
    ], $overrides));
}

function makePaymentLog(Subscription $subscription, User $creator, array $overrides = []): PaymentLog
{
    return PaymentLog::create(array_merge([
        'subscription_id' => $subscription->id,
        'amount' => '300.00',
        'payment_method' => PaymentMethod::Online->value,
        'account_number' => 'TXN-1001',
        'status' => PaymentStatus::PendingReview->value,
        'attachments' => null,
        'notes' => 'Initial receipt',
        'rejection_reason' => null,
        'created_by' => $creator->id,
    ], $overrides));
}

function useTemporaryReceiptDisk(): void
{
    Storage::set('public', Storage::build([
        'driver' => 'local',
        'root' => sys_get_temp_dir().'/testmaker-payment-receipts-'.uniqid(),
    ]));
}

it('creates a subscription without auto-creating a payment record', function () {
    $admin = makeSuperAdmin();
    $customer = makeCustomer();

    $response = $this
        ->actingAs($admin)
        ->post(route('superadmin.customers.subscriptions.store', $customer), [
            'name' => 'Primary',
            'amount' => '1200',
            'allowed_questions' => 250,
            'started_at' => '2026-04-18',
            'duration' => 30,
            'status' => 'active',
            'access_scope' => null,
            'allow_teachers' => false,
        ]);

    $subscription = Subscription::query()->sole();

    $response->assertRedirect(route('superadmin.customers.subscriptions.show', [$customer, $subscription]));

    expect(PaymentLog::count())->toBe(0);
    expect($subscription->payment_due_date)->toBeNull();
    expect($subscription->allow_mock_tests)->toBeFalse();
});

it('lets superadmin enable, view, and revoke Mock Tests independently of Online MCQ Tests', function () {
    $admin = makeSuperAdmin();
    $customer = makeCustomer();
    $values = [
        'name' => 'Primary',
        'amount' => 1200,
        'started_at' => now()->toDateString(),
        'duration' => 30,
        'status' => 'active',
        'allow_online_mcq_tests' => false,
    ];

    $this->actingAs($admin)->post(route('superadmin.customers.subscriptions.store', $customer), $values + ['allow_mock_tests' => true])
        ->assertRedirect();

    $subscription = $customer->subscriptions()->sole();
    $routeParams = [$customer, $subscription];
    expect($subscription->allow_mock_tests)->toBeTrue()->and($subscription->allow_online_mcq_tests)->toBeFalse();
    $this->get(route('superadmin.customers.subscriptions.show', $routeParams))->assertInertia(fn (Assert $page) => $page
        ->where('subscription.allow_mock_tests', true));
    $this->get(route('superadmin.customers.subscriptions.edit', $routeParams))->assertInertia(fn (Assert $page) => $page
        ->where('subscription.allow_mock_tests', true));

    $update = route('superadmin.customers.subscriptions.update', $routeParams);
    $this->put($update, $values)->assertRedirect();
    expect($subscription->fresh()->allow_mock_tests)->toBeTrue();
    $this->put($update, $values + ['allow_mock_tests' => false])->assertRedirect();
    expect($subscription->fresh()->allow_mock_tests)->toBeFalse();
    expect($subscription->auditLogs()->where('new_values->allow_mock_tests', false)->exists())->toBeTrue();
});

it('lets a subscription creator record an initial payment but not review it', function (PaymentMethod $method) {
    $this->seed(PermissionSeeder::class);
    $master = makeSuperAdmin();
    $admin = User::factory()->create([
        'user_type' => UserType::SuperAdmin,
        'created_by' => $master->id,
    ]);
    $admin->syncPermissions(['customers.paid.view', 'subscriptions.create']);
    $customer = User::factory()->create([
        'user_type' => UserType::Customer,
        'account_type' => 'paid',
        'created_by' => $admin->id,
    ]);

    useTemporaryReceiptDisk();

    $this->actingAs($admin)
        ->post(route('superadmin.customers.subscriptions.store', $customer), [
            'name' => 'Primary',
            'amount' => 1200,
            'started_at' => '2026-04-18',
            'duration' => 30,
            'status' => 'active',
            'has_payment' => true,
            'payment_paid' => 1200,
            'payment_method' => $method->value,
            'receipt' => UploadedFile::fake()->image('receipt.png'),
        ])->assertSessionHasNoErrors();

    $subscription = Subscription::query()->sole();
    $payment = PaymentLog::query()->sole();

    expect($payment->status)->toBe(PaymentStatus::PendingReview)
        ->and($payment->payment_method)->toBe($method)
        ->and($payment->created_by)->toBe($admin->id)
        ->and($payment->attachments)->toHaveCount(1);

    $this->actingAs($admin)
        ->patch(route('superadmin.customers.subscriptions.payment-logs.review', [$customer, $subscription, $payment]), [
            'status' => PaymentStatus::Approved->value,
        ])->assertForbidden();
})->with([PaymentMethod::Online, PaymentMethod::JazzCash, PaymentMethod::Easypaisa]);

it('accepts only the listed plan names for new subscriptions and renames', function () {
    $admin = makeSuperAdmin();
    $customer = makeCustomer();

    $this->actingAs($admin)
        ->post(route('superadmin.customers.subscriptions.store', $customer), [
            'name' => 'Custom Plan',
            'amount' => 1000,
            'started_at' => '2026-04-18',
            'duration' => 30,
            'status' => 'active',
        ])
        ->assertSessionHasErrors('name');

    $subscription = makeSubscription($customer, $admin);

    $this->actingAs($admin)
        ->put(route('superadmin.customers.subscriptions.update', [$customer, $subscription]), [
            'name' => 'Custom Plan',
            'amount' => 1000,
            'started_at' => $subscription->started_at->toDateString(),
            'expired_at' => $subscription->expired_at->toDateString(),
            'status' => 'active',
        ])
        ->assertSessionHasErrors('name');

    expect($subscription->fresh()->name)->toBe('Starter Plan');
});

it('does not store commission on a subscription without a payment', function () {
    $admin = makeSuperAdmin();
    $customer = makeCustomer();

    $this->actingAs($admin)
        ->post(route('superadmin.customers.subscriptions.store', $customer), [
            'name' => 'Primary',
            'amount' => 1200,
            'commission_amount' => 150,
            'started_at' => '2026-04-18',
            'duration' => 30,
            'status' => 'active',
            'access_scope' => null,
        ])
        ->assertSessionHasNoErrors();

    expect(Subscription::query()->sole()->commission_amount)->toBeNull()
        ->and(PaymentLog::count())->toBe(0);
});

it('stores initial commission on its payment rather than the subscription', function () {
    $admin = makeSuperAdmin();
    $customer = makeCustomer();
    useTemporaryReceiptDisk();

    $this->actingAs($admin)
        ->post(route('superadmin.customers.subscriptions.store', $customer), [
            'name' => 'Primary',
            'amount' => 1200,
            'payment_commission_amount' => 150,
            'started_at' => '2026-04-18',
            'duration' => 30,
            'status' => 'active',
            'has_payment' => true,
            'payment_paid' => 1200,
            'payment_method' => PaymentMethod::Online->value,
            'next_payment_date' => '',
            'receipt' => UploadedFile::fake()->image('receipt.png'),
        ])
        ->assertSessionHasNoErrors();

    expect(Subscription::query()->sole()->commission_amount)->toBeNull()
        ->and(PaymentLog::query()->sole()->commission_amount)->toBe(150);
});

it('does not allow a subscription edit to change legacy commission', function () {
    $admin = makeSuperAdmin();
    $customer = makeCustomer();
    $subscription = makeSubscription($customer, $admin, ['commission_amount' => 125]);

    $this->actingAs($admin)
        ->put(route('superadmin.customers.subscriptions.update', [$customer, $subscription]), [
            'name' => $subscription->name,
            'amount' => 1000,
            'commission_amount' => 120,
            'started_at' => $subscription->started_at->toDateString(),
            'expired_at' => $subscription->expired_at->toDateString(),
            'status' => 'active',
        ])
        ->assertSessionHasNoErrors();

    expect($subscription->fresh()->commission_amount)->toBe(125)
        ->and(PaymentLog::count())->toBe(0);
});

it('stores subscription payments in pending review status', function (PaymentMethod $method) {
    $admin = makeSuperAdmin();
    $customer = makeCustomer();
    $subscription = makeSubscription($customer, $admin);
    useTemporaryReceiptDisk();

    $response = $this
        ->actingAs($admin)
        ->from(route('superadmin.customers.subscriptions.show', [$customer, $subscription]))
        ->post(route('superadmin.customers.subscriptions.payment-logs.store', [$customer, $subscription]), [
            'amount' => '400',
            'commission_amount' => 50,
            'payment_method' => $method->value,
            'account_number' => 'TXN-2002',
            'status' => PaymentStatus::Approved->value,
            'notes' => 'Uploaded by admin',
            'receipt' => UploadedFile::fake()->image('receipt.png'),
        ]);

    $response->assertSessionHasNoErrors();

    $payment = PaymentLog::query()->sole();

    expect($payment->status)->toBe(PaymentStatus::PendingReview)
        ->and($payment->payment_method)->toBe($method)
        ->and($payment->commission_amount)->toBe(50)
        ->and((string) $payment->amount)->toBe('400.00');
})->with([PaymentMethod::Online, PaymentMethod::JazzCash, PaymentMethod::Easypaisa]);

it('lets a subscription editor record a payment while keeping review restricted', function () {
    $this->seed(PermissionSeeder::class);
    $master = makeSuperAdmin();
    $editor = User::factory()->create([
        'user_type' => UserType::SuperAdmin,
        'created_by' => $master->id,
    ]);
    $editor->syncPermissions(['customers.paid.view', 'subscriptions.view', 'subscriptions.edit']);
    $customer = User::factory()->create([
        'user_type' => UserType::Customer,
        'account_type' => 'paid',
        'created_by' => $editor->id,
    ]);
    $subscription = makeSubscription($customer, $master);
    useTemporaryReceiptDisk();

    $this->actingAs($editor)
        ->post(route('superadmin.customers.subscriptions.payment-logs.store', [$customer, $subscription]), [
            'amount' => 400,
            'payment_method' => PaymentMethod::Online->value,
            'receipt' => UploadedFile::fake()->image('receipt.png'),
        ])->assertSessionHasNoErrors();

    $payment = PaymentLog::query()->sole();
    expect($payment->created_by)->toBe($editor->id)
        ->and($payment->status)->toBe(PaymentStatus::PendingReview);

    $this->patch(route('superadmin.customers.subscriptions.payment-logs.review', [$customer, $subscription, $payment]), [
        'status' => PaymentStatus::Approved->value,
    ])->assertForbidden();
});

it('requires a receipt for both new and initial payment logs', function () {
    $admin = makeSuperAdmin();
    $customer = makeCustomer();
    $subscription = makeSubscription($customer, $admin);

    $this->actingAs($admin)
        ->post(route('superadmin.customers.subscriptions.payment-logs.store', [$customer, $subscription]), [
            'amount' => 400,
            'payment_method' => PaymentMethod::Cash->value,
        ])->assertSessionHasErrors('receipt');

    $this->post(route('superadmin.customers.subscriptions.store', $customer), [
        'name' => 'Primary',
        'amount' => 1200,
        'started_at' => '2026-04-18',
        'duration' => 30,
        'status' => 'active',
        'has_payment' => true,
        'payment_paid' => 1200,
        'payment_method' => PaymentMethod::Cash->value,
    ])->assertSessionHasErrors('receipt');

    expect(PaymentLog::count())->toBe(0);
});

it('rejects commission larger than the payment amount', function () {
    $admin = makeSuperAdmin();
    $customer = makeCustomer();
    $subscription = makeSubscription($customer, $admin);

    $this->actingAs($admin)
        ->post(route('superadmin.customers.subscriptions.payment-logs.store', [$customer, $subscription]), [
            'amount' => 400,
            'commission_amount' => 401,
            'payment_method' => PaymentMethod::Cash->value,
        ])
        ->assertSessionHasErrors('commission_amount');

    expect(PaymentLog::count())->toBe(0);

    $this->post(route('superadmin.customers.subscriptions.store', $customer), [
        'name' => 'Primary',
        'amount' => 1200,
        'started_at' => '2026-04-18',
        'duration' => 30,
        'status' => 'active',
        'has_payment' => true,
        'payment_paid' => 400,
        'payment_commission_amount' => 401,
        'payment_method' => PaymentMethod::Cash->value,
        'next_payment_date' => '2026-05-01',
    ])->assertSessionHasErrors('payment_commission_amount');

    expect(PaymentLog::count())->toBe(0);
});

it('does not allow a saved payment log to be edited before review', function () {
    $admin = makeSuperAdmin();
    $customer = makeCustomer();
    $subscription = makeSubscription($customer, $admin);
    $payment = makePaymentLog($subscription, $admin);

    $this
        ->actingAs($admin)
        ->put(route('superadmin.customers.subscriptions.payment-logs.update', [$customer, $subscription, $payment]), [
            'amount' => '500',
            'payment_method' => PaymentMethod::Cash->value,
            'account_number' => 'CHANGED',
            'notes' => 'Changed after creation',
        ])
        ->assertForbidden();

    $payment->refresh();

    expect((string) $payment->amount)->toBe('300.00')
        ->and($payment->payment_method)->toBe(PaymentMethod::Online)
        ->and($payment->account_number)->toBe('TXN-1001')
        ->and($payment->notes)->toBe('Initial receipt')
        ->and($payment->status)->toBe(PaymentStatus::PendingReview);
});

it('approves a pending payment directly and keeps approved payments final', function () {
    $admin = makeSuperAdmin();
    $customer = makeCustomer();
    $subscription = makeSubscription($customer, $admin);
    $payment = makePaymentLog($subscription, $admin);

    $this
        ->actingAs($admin)
        ->from(route('superadmin.customers.subscriptions.show', [$customer, $subscription]))
        ->patch(route('superadmin.customers.subscriptions.payment-logs.review', [$customer, $subscription, $payment]), [
            'status' => PaymentStatus::Approved->value,
        ])
        ->assertSessionHasNoErrors();

    $payment->refresh();

    expect($payment->status)->toBe(PaymentStatus::Approved)
        ->and($payment->reviewed_by)->toBe($admin->id)
        ->and($payment->reviewed_at)->not()->toBeNull();

    $this->patch(route('superadmin.customers.subscriptions.payment-logs.review', [$customer, $subscription, $payment]), [
        'status' => PaymentStatus::Rejected->value,
        'rejection_reason' => 'Late objection',
    ])->assertSessionHasErrors('status');
});

it('requires a rejection reason before rejecting a pending payment', function () {
    $admin = makeSuperAdmin();
    $customer = makeCustomer();
    $subscription = makeSubscription($customer, $admin);
    $payment = makePaymentLog($subscription, $admin, [
    ]);

    $this
        ->actingAs($admin)
        ->from(route('superadmin.customers.subscriptions.show', [$customer, $subscription]))
        ->patch(route('superadmin.customers.subscriptions.payment-logs.review', [$customer, $subscription, $payment]), [
            'status' => PaymentStatus::Rejected->value,
        ])
        ->assertSessionHasErrors('rejection_reason');

    expect($payment->fresh()->status)->toBe(PaymentStatus::PendingReview)
        ->and($payment->rejection_reason)->toBeNull();

    $this
        ->actingAs($admin)
        ->from(route('superadmin.customers.subscriptions.show', [$customer, $subscription]))
        ->patch(route('superadmin.customers.subscriptions.payment-logs.review', [$customer, $subscription, $payment]), [
            'status' => PaymentStatus::Rejected->value,
            'rejection_reason' => 'Receipt does not match the submitted amount.',
        ])
        ->assertSessionHasNoErrors();

    $payment->refresh();

    expect($payment->status)->toBe(PaymentStatus::Rejected)
        ->and($payment->rejection_reason)->toBe('Receipt does not match the submitted amount.');
});

it('does not allow tracking payments above the subscription amount', function () {
    $admin = makeSuperAdmin();
    $customer = makeCustomer();
    $subscription = makeSubscription($customer, $admin);
    useTemporaryReceiptDisk();

    makePaymentLog($subscription, $admin, [
        'amount' => '700.00',
        'status' => PaymentStatus::Approved->value,
        'reviewed_by' => $admin->id,
        'reviewed_at' => now(),
    ]);

    $this
        ->actingAs($admin)
        ->from(route('superadmin.customers.subscriptions.show', [$customer, $subscription]))
        ->post(route('superadmin.customers.subscriptions.payment-logs.store', [$customer, $subscription]), [
            'amount' => '400',
            'payment_method' => PaymentMethod::Online->value,
            'account_number' => 'TXN-9009',
            'receipt' => UploadedFile::fake()->image('receipt.png'),
        ])
        ->assertSessionHasErrors('amount');

    expect(PaymentLog::count())->toBe(1);
});
