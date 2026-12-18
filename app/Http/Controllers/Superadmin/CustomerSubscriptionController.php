<?php

namespace App\Http\Controllers\Superadmin;

use App\Enums\AuditEvent;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Chapter;
use App\Models\Pattern;
use App\Models\PaymentLog;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\Subscription;
use App\Models\User;
use App\Support\CustomerAccess;
use App\Support\CustomerPaymentAccess;
use App\Support\MockTests\MockTestPlans;
use App\Support\MockTests\MockTestSubscriptionInput;
use App\Support\SubscriptionAccess;
use App\Support\SubscriptionQuestionQuota;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class CustomerSubscriptionController extends Controller
{
    private const PLAN_NAMES = [
        'Primary',
        'Elementary',
        'Secondary',
        'Heigher Secondary',
        'Secondart and Inter',
        'WorkBooks',
    ];

    public function show(User $customer, Subscription $subscription)
    {
        CustomerAccess::ensureVisible(auth()->user(), $customer);
        abort_unless((int) $subscription->user_id === (int) $customer->id, 404);

        app(CustomerPaymentAccess::class)->syncCustomer($customer);

        $subscription->load([
            'creator:id,name',
            'paymentLogs' => fn ($q) => $q->with('creator:id,name', 'reviewer:id,name')->latest(),
            'auditLogs' => fn ($q) => $q->with('changedBy:id,name')->latest('created_at'),
        ]);

        $resources = $this->accessResources();
        $accessScope = SubscriptionAccess::resolveScope($subscription, $resources);
        $summaryIds = SubscriptionAccess::summaryIds($accessScope, $resources);
        $patternNames = $this->resolveNames(Pattern::class, $summaryIds['pattern_access'], 'name');
        $classNames = $this->resolveNames(SchoolClass::class, $summaryIds['class_access'], 'name');
        $subjectNames = $this->resolveNames(Subject::class, $summaryIds['subject_access'], 'name_eng');

        $paymentLogs = $subscription->paymentLogs->map(fn (PaymentLog $log) => [
            'id' => $log->id,
            'amount' => (string) $log->amount,
            'commission_amount' => $log->commission_amount !== null ? (string) $log->commission_amount : null,
            'payment_method' => $log->payment_method?->value,
            'payment_method_label' => $log->account_number === 'legacy-testmaker' ? 'Legacy TestMaker Record' : $log->payment_method?->label(),
            'account_number' => $log->account_number === 'legacy-testmaker' ? null : $log->account_number,
            'next_payment_date' => $log->next_payment_date?->toDateString(),
            'status' => $log->status?->value,
            'status_label' => $log->status?->label(),
            'notes' => $log->notes,
            'rejection_reason' => $log->rejection_reason,
            'recorder_remarks' => $log->recorder_remarks,
            'attachments' => collect($log->attachments ?? [])->map(fn ($p) => Storage::url($p))->all(),
            'created_at' => $log->created_at?->toISOString(),
            'reviewed_at' => $log->reviewed_at?->toISOString(),
            'creator_name' => $log->creator?->name,
            'reviewer_name' => $log->reviewer?->name,
        ]);

        $paymentSummary = $this->buildPaymentSummary($subscription);

        $auditLogs = $subscription->auditLogs->map(fn (AuditLog $log) => [
            'id' => $log->id,
            'event' => $log->event?->value,
            'old_values' => $log->old_values ?? [],
            'new_values' => $log->new_values ?? [],
            'notes' => $log->notes,
            'changed_by_name' => $log->changedBy?->name,
            'created_at' => $log->created_at?->toISOString(),
        ]);

        return Inertia::render('superadmin/customers/subscriptions/show', [
            'customer' => $customer->only(['id', 'name', 'email', 'school_name']),
            'paymentMethods' => PaymentMethod::options(),
            'subscription' => [
                'id' => $subscription->id,
                'name' => $subscription->name,
                'amount' => (string) $subscription->amount,
                'allowed_questions' => $subscription->allowed_questions,
                'started_at' => $subscription->started_at?->toISOString(),
                'expired_at' => $subscription->expired_at?->toISOString(),
                'payment_due_date' => $subscription->payment_due_date?->toDateString(),
                'payment_hold' => $customer->payment_hold_at !== null,
                'duration' => $subscription->duration,
                'status' => $subscription->status?->value,
                'allow_teachers' => $subscription->allow_teachers,
                'allow_online_mcq_tests' => $subscription->allow_online_mcq_tests,
                'mock_only' => (bool) $subscription->mock_only,
                'mock_portals' => MockTestPlans::settings($subscription, $customer),
                'allow_mock_tests' => (bool) $subscription->allow_mock_tests,
                'allow_qat_tests' => $subscription->allow_qat_tests,
                'allow_subjective_answers' => $subscription->allow_subjective_answers,
                'max_teachers' => $subscription->max_teachers,
                'is_question_based' => $subscription->is_question_based,
                'pattern_access' => $summaryIds['pattern_access'],
                'class_access' => $summaryIds['class_access'],
                'subject_access' => $summaryIds['subject_access'],
                'access_scope' => $accessScope,
                'portal_overviews' => collect(MockTestPlans::settings($subscription, $customer))
                    ->reject(fn ($config) => $config['inherit'])
                    ->map(fn ($config) => SubscriptionAccess::overview($config['scope'], $resources['patterns'], $resources['classes'], $resources['subjects'], $resources)),
                'access_overview' => SubscriptionAccess::overview(
                    $accessScope,
                    $resources['patterns'],
                    $resources['classes'],
                    $resources['subjects'],
                    $resources,
                ),
                'pattern_names' => $patternNames,
                'class_names' => $classNames,
                'subject_names' => $subjectNames,
                'creator_name' => $subscription->creator?->name,
                'created_at' => $subscription->created_at?->toISOString(),
            ],
            'paymentLogs' => $paymentLogs,
            'paymentSummary' => $paymentSummary,
            'auditLogs' => $auditLogs,
        ]);
    }

    public function storePaymentLog(Request $request, User $customer, Subscription $subscription)
    {
        CustomerAccess::ensureVisible($request->user(), $customer);
        abort_unless((int) $subscription->user_id === (int) $customer->id, 404);

        $validated = $this->validatePaymentPayload($request);
        $this->ensurePaymentFitsSubscription($subscription, (float) $validated['amount']);

        $attachments = [];
        if ($request->hasFile('receipt') && $request->file('receipt')->isValid()) {
            $attachments[] = $request->file('receipt')->store('payment-receipts', 'public');
        }

        DB::transaction(function () use ($validated, $attachments, $subscription) {
            $log = PaymentLog::create([
                'subscription_id' => $subscription->id,
                'amount' => $validated['amount'],
                'commission_amount' => $validated['commission_amount'] ?? null,
                'payment_method' => $validated['payment_method'],
                'account_number' => ($validated['account_number'] ?? null) ?: null,
                'status' => PaymentStatus::PendingReview->value,
                'attachments' => $attachments ?: null,
                'notes' => ($validated['notes'] ?? null) ?: null,
                'created_by' => auth()->id(),
            ]);

            AuditLog::record(
                model: $log,
                event: AuditEvent::Created,
                newValues: [
                    'amount' => $log->amount,
                    'commission_amount' => $log->commission_amount,
                    'payment_method' => $log->payment_method->value,
                    'status' => $log->status->value,
                ],
                actor: auth()->user(),
                notes: 'Payment added.',
            );
        });

        app(CustomerPaymentAccess::class)->syncCustomer($customer);

        return back()->with('success', 'Payment recorded.');
    }

    public function updatePaymentLog(User $customer, Subscription $subscription, PaymentLog $paymentLog)
    {
        CustomerAccess::ensureVisible(auth()->user(), $customer);
        abort_unless((int) $subscription->user_id === (int) $customer->id, 404);
        abort_unless((int) $paymentLog->subscription_id === (int) $subscription->id, 404);

        abort(403, 'Payment logs cannot be edited after they are added.');
    }

    public function reviewPaymentLog(Request $request, User $customer, Subscription $subscription, PaymentLog $paymentLog)
    {
        CustomerAccess::ensureVisible($request->user(), $customer);
        abort_unless((int) $subscription->user_id === (int) $customer->id, 404);
        abort_unless((int) $paymentLog->subscription_id === (int) $subscription->id, 404);

        $validated = $request->validate([
            'status' => ['required', 'in:approved,rejected'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'rejection_reason' => ['nullable', 'string', 'max:1000'],
        ]);

        $nextStatus = PaymentStatus::from($validated['status']);

        if ($nextStatus === PaymentStatus::Rejected && blank($validated['rejection_reason'] ?? null)) {
            throw ValidationException::withMessages([
                'rejection_reason' => 'Rejection reason is required.',
            ]);
        }

        DB::transaction(function () use ($paymentLog, $subscription, $nextStatus, $validated, $request): void {
            $locked = PaymentLog::query()
                ->where('subscription_id', $subscription->id)
                ->lockForUpdate()
                ->findOrFail($paymentLog->id);

            if (! $locked->canTransitionTo($nextStatus)) {
                throw ValidationException::withMessages([
                    'status' => 'Invalid payment status transition.',
                ]);
            }

            $locked->transitionTo(
                $nextStatus,
                $validated['notes'] ?? null,
                $request->user(),
                $validated['rejection_reason'] ?? null,
            );
        });

        app(CustomerPaymentAccess::class)->syncCustomer($customer);

        return back()->with('success', 'Payment status updated.');
    }

    private function accessResources(): array
    {
        return [
            'patterns' => Pattern::where('status', 1)->ordered()->get(['id', 'name', 'short_name']),
            'classes' => SchoolClass::where('status', 1)->ordered()->get(['id', 'name']),
            'subjects' => Subject::where('status', 1)->orderBy('name_eng')->get(['id', 'name_eng', 'name_ur']),
            ...SubscriptionAccess::buildMaps(),
        ];
    }

    private function resolveNames(string $model, ?array $ids, string $column): ?array
    {
        if ($ids === null) {
            return null;
        }
        if (empty($ids)) {
            return [];
        }

        return $model::whereIn('id', $ids)->pluck($column)->all();
    }

    public function edit(User $customer, Subscription $subscription)
    {
        CustomerAccess::ensureVisible(auth()->user(), $customer);
        abort_unless((int) $subscription->user_id === (int) $customer->id, 404);

        $resources = $this->accessResources();

        return Inertia::render('superadmin/customers/subscriptions/edit', [
            'customer' => $customer->only(['id', 'name', 'email', 'school_name']),
            'planNames' => self::PLAN_NAMES,
            'subscription' => [
                'id' => $subscription->id,
                'name' => $subscription->name,
                'amount' => (string) $subscription->amount,
                'allowed_questions' => $subscription->allowed_questions,
                'remaining_questions' => $subscription->is_question_based ? SubscriptionQuestionQuota::remaining($subscription) : null,
                'started_at' => $subscription->started_at?->toDateString(),
                'expired_at' => $subscription->expired_at?->toDateString(),
                'payment_due_date' => $subscription->payment_due_date?->toDateString(),
                'status' => $subscription->status?->value,
                'allow_teachers' => $subscription->allow_teachers,
                'allow_online_mcq_tests' => $subscription->allow_online_mcq_tests,
                'mock_only' => (bool) $subscription->mock_only,
                'mock_portals' => MockTestPlans::settings($subscription, $customer),
                'allow_mock_tests' => (bool) $subscription->allow_mock_tests,
                'allow_qat_tests' => $subscription->allow_qat_tests,
                'allow_subjective_answers' => $subscription->allow_subjective_answers,
                'max_teachers' => $subscription->max_teachers,
                'is_question_based' => $subscription->is_question_based,
                'access_scope' => SubscriptionAccess::resolveScope($subscription, $resources),
            ],
            'patterns' => $resources['patterns'],
            'classes' => $resources['classes'],
            'subjects' => $resources['subjects'],
            'patternClassMap' => $resources['patternClassMap'],
            'classSubjectMap' => $resources['classSubjectMap'],
        ]);
    }

    public function update(Request $request, User $customer, Subscription $subscription)
    {
        CustomerAccess::ensureVisible($request->user(), $customer);
        abort_unless((int) $subscription->user_id === (int) $customer->id, 404);

        $resources = $this->accessResources();

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255', Rule::when(! $subscription->mock_only, Rule::in([...self::PLAN_NAMES, $subscription->name]))],
            'amount' => ['required', 'numeric', 'min:0'],
            'is_question_based' => ['boolean'],
            'allowed_questions' => [
                Rule::requiredIf(fn () => $request->boolean('is_question_based')),
                'nullable', 'integer', 'min:0',
            ],
            'remaining_questions' => [
                Rule::excludeIf(fn () => ! $request->boolean('is_question_based')),
                'nullable', 'integer', 'min:0', 'lte:allowed_questions',
            ],
            'started_at' => ['required', 'date'],
            'duration' => ['nullable', 'integer', 'min:1'],
            'expired_at' => [Rule::requiredIf(fn () => ! filled($request->input('duration'))), 'nullable', 'date', 'after:started_at'],
            'payment_due_date' => ['nullable', 'date', 'after_or_equal:started_at'],
            'status' => ['required', 'in:active,expired,cancelled'],
            'access_scope' => ['nullable', 'array'],
            'allow_teachers' => ['boolean'],
            'allow_online_mcq_tests' => ['boolean'],
            'allow_mock_tests' => ['boolean'],
            'mock_only' => ['boolean'],
            'mock_portals' => ['sometimes', 'nullable'],
            'allow_qat_tests' => ['boolean'],
            'allow_subjective_answers' => ['boolean'],
            'max_teachers' => ['nullable', 'integer', 'min:1'],
        ]);

        $startedAt = Carbon::parse($validated['started_at'])->startOfDay();
        $duration = filled($validated['duration'] ?? null)
            ? max(1, (int) $validated['duration'])
            : max(1, $startedAt->diffInDays(Carbon::parse($validated['expired_at'])->startOfDay()));
        $expiredAt = filled($validated['expired_at'] ?? null)
            ? Carbon::parse($validated['expired_at'])->startOfDay()
            : $startedAt->copy()->addDays($duration);
        $paymentDueDate = filled($validated['payment_due_date'] ?? null)
            ? Carbon::parse($validated['payment_due_date'])->startOfDay()
            : null;

        if ($paymentDueDate?->greaterThan($expiredAt)) {
            throw ValidationException::withMessages(['payment_due_date' => 'The payment due date must be on or before the expiry date.']);
        }

        if ($paymentDueDate !== null && $subscription->paymentLogs()
            ->whereIn('status', [PaymentStatus::PendingReview->value, PaymentStatus::Reviewed->value])
            ->whereDate('next_payment_date', '>', $paymentDueDate->toDateString())
            ->exists()) {
            throw ValidationException::withMessages(['payment_due_date' => 'The payment due date cannot be before a scheduled next payment date.']);
        }
        $validated = MockTestSubscriptionInput::normalize($validated, $resources, $subscription);
        $accessScope = SubscriptionAccess::normalizeScope($validated['access_scope'] ?? null, $resources);
        $summaryIds = SubscriptionAccess::summaryIds($accessScope, $resources);
        $oldAccessScope = SubscriptionAccess::resolveScope($subscription, $resources);
        $oldSummaryIds = SubscriptionAccess::summaryIds($oldAccessScope, $resources);

        $oldValues = [
            'name' => $subscription->name,
            'amount' => (string) $subscription->amount,
            'status' => $subscription->status?->value,
            'payment_due_date' => $subscription->payment_due_date?->toDateString(),
            'pattern_access' => $oldSummaryIds['pattern_access'],
            'class_access' => $oldSummaryIds['class_access'],
            'subject_access' => $oldSummaryIds['subject_access'],
            'access_scope' => $oldAccessScope,
            'allow_subjective_answers' => (bool) $subscription->allow_subjective_answers,
            'allow_qat_tests' => (bool) $subscription->allow_qat_tests,
        ];

        DB::transaction(function () use ($validated, $startedAt, $expiredAt, $paymentDueDate, $duration, $subscription, $oldValues, $accessScope, $summaryIds) {
            $subscription = Subscription::query()->lockForUpdate()->findOrFail($subscription->id);
            $oldValues['mock_portals'] = $subscription->mock_portals;
            $oldValues['allow_mock_tests'] = (bool) $subscription->allow_mock_tests;
            $isQuestionBased = $validated['is_question_based'] ?? false;
            $newAllowed = $isQuestionBased ? (int) $validated['allowed_questions'] : null;
            $oldBalance = $subscription->is_question_based ? SubscriptionQuestionQuota::remaining($subscription) : null;
            $usedQuestions = $oldBalance === null ? 0 : (int) $subscription->allowed_questions - $oldBalance;
            $newBalance = $newAllowed === null ? null : (int) ($validated['remaining_questions'] ?? max(0, $newAllowed - $usedQuestions));
            $balanceChanged = $oldBalance !== $newBalance;
            $subscription->update([
                'name' => $validated['name'],
                'pattern_access' => $summaryIds['pattern_access'],
                'class_access' => $summaryIds['class_access'],
                'subject_access' => $summaryIds['subject_access'],
                'access_scope' => $accessScope,
                'allow_teachers' => $validated['allow_teachers'] ?? false,
                'allow_online_mcq_tests' => $validated['allow_online_mcq_tests'] ?? false,
                'mock_only' => $validated['mock_only'],
                'mock_portals' => $validated['mock_portals'],
                'allow_mock_tests' => $validated['allow_mock_tests'] ?? $oldValues['allow_mock_tests'],
                'allow_qat_tests' => $validated['allow_qat_tests'] ?? false,
                'allow_subjective_answers' => $validated['allow_subjective_answers'] ?? false,
                'max_teachers' => ($validated['allow_teachers'] ?? false) ? ($validated['max_teachers'] ?? null) : null,
                'is_question_based' => $isQuestionBased,
                'allowed_questions' => $newAllowed,
                'remaining_questions' => $newBalance,
                'amount' => $validated['amount'],
                'started_at' => $startedAt,
                'duration' => $duration,
                'expired_at' => $expiredAt,
                'payment_due_date' => $paymentDueDate,
                'status' => $validated['status'],
            ]);

            AuditLog::record(
                model: $subscription,
                event: AuditEvent::Updated,
                oldValues: $balanceChanged ? $oldValues + ['remaining_questions' => $oldBalance] : $oldValues,
                newValues: [
                    'name' => $subscription->name,
                    'amount' => (string) $subscription->amount,
                    'status' => $subscription->status->value,
                    'payment_due_date' => $subscription->payment_due_date?->toDateString(),
                    'pattern_access' => $subscription->pattern_access,
                    'class_access' => $subscription->class_access,
                    'subject_access' => $subscription->subject_access,
                    'access_scope' => $subscription->access_scope,
                    'allow_subjective_answers' => (bool) $subscription->allow_subjective_answers,
                    'allow_qat_tests' => (bool) $subscription->allow_qat_tests,
                    'mock_portals' => $subscription->mock_portals,
                    'allow_mock_tests' => (bool) $subscription->allow_mock_tests,
                ] + ($balanceChanged ? ['remaining_questions' => $newBalance] : []),
                actor: auth()->user(),
                notes: $balanceChanged
                    ? 'Remaining questions changed from '.($oldBalance ?? 'none').' to '.($newBalance ?? 'none').'.'
                    : 'Subscription updated.',
            );
        });

        app(CustomerPaymentAccess::class)->syncCustomer($customer);

        return redirect()
            ->route('superadmin.customers.subscriptions.show', [$customer, $subscription])
            ->with('success', 'Subscription updated successfully.');
    }

    public function mockChapters(Request $request, User $customer)
    {
        CustomerAccess::ensureVisible($request->user(), $customer);
        $selection = $request->validate(['pattern_id' => ['required', 'integer'], 'class_id' => ['required', 'integer'], 'subject_id' => ['required', 'integer']]);

        return response()->json(Chapter::where($selection)->where('status', 1)->orderBy('chapter_number')->orderBy('id')->get(['id', 'name', 'name_ur']));
    }

    public function create(User $customer)
    {
        CustomerAccess::ensureVisible(auth()->user(), $customer);
        abort_if(
            $customer->account_type?->value === 'trial',
            403,
            'Subscriptions cannot be added to trial customers.'
        );

        $resources = $this->accessResources();

        return Inertia::render('superadmin/customers/subscriptions/add', [
            'customer' => $customer->only(['id', 'name', 'email', 'school_name']),
            'paymentMethods' => PaymentMethod::options(),
            'mockOnly' => request()->boolean('mock_only'),
            'planNames' => self::PLAN_NAMES,
            'patterns' => $resources['patterns'],
            'classes' => $resources['classes'],
            'subjects' => $resources['subjects'],
            'patternClassMap' => $resources['patternClassMap'],
            'classSubjectMap' => $resources['classSubjectMap'],
        ]);
    }

    public function store(Request $request, User $customer)
    {
        CustomerAccess::ensureVisible($request->user(), $customer);
        abort_if(
            $customer->account_type?->value === 'trial',
            403,
            'Subscriptions cannot be added to trial customers.'
        );

        $resources = $this->accessResources();

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255', Rule::when(! $request->boolean('mock_only'), Rule::in(self::PLAN_NAMES))],
            'amount' => ['required', 'integer', 'min:0'],
            'is_question_based' => ['boolean'],
            'allowed_questions' => [
                Rule::requiredIf(fn () => $request->boolean('is_question_based')),
                'nullable', 'integer', 'min:0',
            ],
            'started_at' => ['required', 'date'],
            'duration' => ['nullable', 'integer', 'min:1'],
            'expired_at' => [Rule::requiredIf(fn () => ! filled($request->input('duration'))), 'nullable', 'date', 'after:started_at'],
            'payment_due_date' => ['nullable', 'date', 'after_or_equal:started_at'],
            'status' => ['required', 'in:active,expired,cancelled'],
            'access_scope' => ['nullable', 'array'],
            'allow_teachers' => ['boolean'],
            'allow_online_mcq_tests' => ['boolean'],
            'allow_mock_tests' => ['boolean'],
            'mock_only' => ['boolean'],
            'mock_portals' => ['sometimes', 'nullable'],
            'allow_qat_tests' => ['boolean'],
            'allow_subjective_answers' => ['boolean'],
            'max_teachers' => ['nullable', 'integer', 'min:1'],
            // Payment (optional)
            'has_payment' => ['boolean'],
            'payment_paid' => [
                Rule::requiredIf(fn () => $request->boolean('has_payment')),
                'nullable', 'integer', 'min:1',
            ],
            'payment_commission_amount' => [
                'nullable', 'integer', 'min:0',
                Rule::when($request->boolean('has_payment'), ['lte:payment_paid']),
            ],
            'payment_method' => [
                Rule::requiredIf(fn () => $request->boolean('has_payment')),
                'nullable', Rule::enum(PaymentMethod::class),
            ],
            'next_payment_date' => [
                Rule::requiredIf(fn () => $request->boolean('has_payment') &&
                    (int) $request->input('payment_paid', 0) < (int) $request->input('amount', 0)
                ),
                'nullable', 'date',
            ],
            'receipt' => [Rule::requiredIf(fn () => $request->boolean('has_payment')), 'nullable', 'file', 'mimes:jpg,jpeg,png,pdf,webp', 'max:5120'],
            'payment_notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $startedAt = Carbon::parse($validated['started_at'])->startOfDay();
        $duration = filled($validated['duration'] ?? null)
            ? max(1, (int) $validated['duration'])
            : max(1, $startedAt->diffInDays(Carbon::parse($validated['expired_at'])->startOfDay()));
        $expiredAt = filled($validated['expired_at'] ?? null)
            ? Carbon::parse($validated['expired_at'])->startOfDay()
            : $startedAt->copy()->addDays($duration);
        $paymentDueDate = filled($validated['payment_due_date'] ?? null)
            ? Carbon::parse($validated['payment_due_date'])->startOfDay()
            : null;

        if ($paymentDueDate?->greaterThan($expiredAt)) {
            throw ValidationException::withMessages(['payment_due_date' => 'The payment due date must be on or before the expiry date.']);
        }

        if (filled($validated['next_payment_date'] ?? null)
            && $paymentDueDate !== null
            && Carbon::parse($validated['next_payment_date'])->startOfDay()->greaterThan($paymentDueDate)) {
            throw ValidationException::withMessages(['next_payment_date' => 'The next payment date must be on or before the payment due date.']);
        }
        // Empty arrays disappear in multipart submissions with an initial payment receipt.
        if ($request->boolean('empty_standard_scope')) {
            $validated['access_scope'] = [];
        }
        $validated = MockTestSubscriptionInput::normalize($validated, $resources);
        $accessScope = SubscriptionAccess::normalizeScope($validated['access_scope'] ?? null, $resources);
        $summaryIds = SubscriptionAccess::summaryIds($accessScope, $resources);
        $createdSubscription = null;

        $attachments = [];
        if ($request->hasFile('receipt') && $request->file('receipt')->isValid()) {
            $attachments[] = $request->file('receipt')->store('payment-receipts', 'public');
        }

        DB::transaction(function () use ($validated, $startedAt, $expiredAt, $paymentDueDate, $duration, $customer, $accessScope, $summaryIds, $attachments, &$createdSubscription) {
            $isQuestionBased = $validated['is_question_based'] ?? false;
            $createdSubscription = Subscription::create([
                'user_id' => $customer->id,
                'name' => $validated['name'],
                'pattern_access' => $summaryIds['pattern_access'],
                'class_access' => $summaryIds['class_access'],
                'subject_access' => $summaryIds['subject_access'],
                'access_scope' => $accessScope,
                'allow_teachers' => $validated['allow_teachers'] ?? false,
                'allow_online_mcq_tests' => $validated['allow_online_mcq_tests'] ?? false,
                'mock_only' => $validated['mock_only'],
                'mock_portals' => $validated['mock_portals'],
                'allow_mock_tests' => $validated['allow_mock_tests'] ?? false,
                'allow_qat_tests' => $validated['allow_qat_tests'] ?? false,
                'allow_subjective_answers' => $validated['allow_subjective_answers'] ?? false,
                'max_teachers' => ($validated['allow_teachers'] ?? false) ? ($validated['max_teachers'] ?? null) : null,
                'is_question_based' => $isQuestionBased,
                'allowed_questions' => $isQuestionBased ? ($validated['allowed_questions'] ?? null) : null,
                'remaining_questions' => $isQuestionBased ? ($validated['allowed_questions'] ?? null) : null,
                'amount' => $validated['amount'],
                'started_at' => $startedAt,
                'duration' => $duration,
                'expired_at' => $expiredAt,
                'payment_due_date' => $paymentDueDate,
                'status' => $validated['status'],
                'created_by' => auth()->id(),
            ]);

            AuditLog::record(
                model: $createdSubscription,
                event: AuditEvent::Created,
                newValues: [
                    'name' => $createdSubscription->name,
                    'amount' => $createdSubscription->amount,
                    'status' => $createdSubscription->status->value,
                    'pattern_access' => $createdSubscription->pattern_access,
                    'class_access' => $createdSubscription->class_access,
                    'subject_access' => $createdSubscription->subject_access,
                    'access_scope' => $createdSubscription->access_scope,
                    'allow_subjective_answers' => (bool) $createdSubscription->allow_subjective_answers,
                    'allow_qat_tests' => (bool) $createdSubscription->allow_qat_tests,
                    'mock_only' => $createdSubscription->mock_only,
                    'mock_portals' => $createdSubscription->mock_portals,
                    'allow_mock_tests' => (bool) $createdSubscription->allow_mock_tests,
                ],
                actor: auth()->user(),
                notes: 'Subscription created for customer.',
            );

            AuditLog::record(
                model: $customer,
                event: AuditEvent::Updated,
                newValues: [
                    'subscription_id' => $createdSubscription->id,
                    'subscription_name' => $createdSubscription->name,
                    'subscription_amount' => (string) $createdSubscription->amount,
                    'subscription_status' => $createdSubscription->status->value,
                    'payment_due_date' => $createdSubscription->payment_due_date?->toDateString(),
                ],
                actor: auth()->user(),
                notes: 'A new subscription was added for this customer.',
            );

            if ($validated['has_payment'] ?? false) {
                $paymentLog = PaymentLog::create([
                    'subscription_id' => $createdSubscription->id,
                    'amount' => $validated['payment_paid'],
                    'commission_amount' => $validated['payment_commission_amount'] ?? null,
                    'payment_method' => $validated['payment_method'],
                    'next_payment_date' => $validated['next_payment_date'] ?? null,
                    'status' => PaymentStatus::PendingReview->value,
                    'attachments' => $attachments ?: null,
                    'notes' => $validated['payment_notes'] ?? null,
                    'created_by' => auth()->id(),
                ]);

                AuditLog::record(
                    model: $paymentLog,
                    event: AuditEvent::Created,
                    newValues: [
                        'amount' => $paymentLog->amount,
                        'commission_amount' => $paymentLog->commission_amount,
                        'payment_method' => $paymentLog->payment_method->value,
                        'status' => $paymentLog->status->value,
                    ],
                    actor: auth()->user(),
                    notes: 'Initial payment logged with subscription.',
                );
            }
        });

        app(CustomerPaymentAccess::class)->syncCustomer($customer);

        return redirect()
            ->route('superadmin.customers.subscriptions.show', [$customer, $createdSubscription])
            ->with('success', 'Subscription added successfully.');
    }

    private function validatePaymentPayload(Request $request): array
    {
        return $request->validate([
            'amount' => ['required', 'integer', 'min:1'],
            'commission_amount' => ['nullable', 'integer', 'min:0', 'lte:amount'],
            'payment_method' => ['required', Rule::enum(PaymentMethod::class)],
            'account_number' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'receipt' => [
                'required',
                'file', 'mimes:jpg,jpeg,png,pdf,webp', 'max:5120',
            ],
        ]);
    }

    private function ensurePaymentFitsSubscription(
        Subscription $subscription,
        float $amount,
        ?PaymentLog $ignoredLog = null,
    ): void {
        $remainingTrackableAmount = (float) $this->buildPaymentSummary($subscription, $ignoredLog)['remaining_trackable_amount'];

        if ($amount - $remainingTrackableAmount > 0.00001) {
            throw ValidationException::withMessages([
                'amount' => 'Payment amount exceeds the remaining balance for this subscription.',
            ]);
        }
    }

    private function buildPaymentSummary(Subscription $subscription, ?PaymentLog $ignoredLog = null): array
    {
        $logs = $subscription->relationLoaded('paymentLogs')
            ? $subscription->paymentLogs
            : $subscription->paymentLogs()->get();

        if ($ignoredLog) {
            $logs = $logs->reject(fn (PaymentLog $log) => (int) $log->id === (int) $ignoredLog->id)->values();
        }

        $subscriptionAmount = (float) $subscription->amount;
        $receivedAmount = (float) $logs
            ->filter(fn (PaymentLog $log) => $log->status === PaymentStatus::Approved)
            ->sum('amount');
        $underReviewAmount = (float) $logs
            ->filter(fn (PaymentLog $log) => in_array($log->status, [PaymentStatus::PendingReview, PaymentStatus::Reviewed], true))
            ->sum('amount');
        $trackedAmount = (float) $logs
            ->filter(fn (PaymentLog $log) => $log->status !== PaymentStatus::Rejected)
            ->sum('amount');
        $commissionAmount = (int) $logs
            ->filter(fn (PaymentLog $log) => $log->status !== PaymentStatus::Rejected)
            ->sum('commission_amount');

        return [
            'subscription_amount' => number_format($subscriptionAmount, 2, '.', ''),
            'received_amount' => number_format($receivedAmount, 2, '.', ''),
            'under_review_amount' => number_format($underReviewAmount, 2, '.', ''),
            'commission_amount' => number_format($commissionAmount, 2, '.', ''),
            'pending_amount' => number_format(max($subscriptionAmount - $receivedAmount, 0), 2, '.', ''),
            'remaining_trackable_amount' => number_format(max($subscriptionAmount - $trackedAmount, 0), 2, '.', ''),
        ];
    }
}
