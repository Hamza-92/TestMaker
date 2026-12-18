<?php

namespace App\Models;

use App\Concerns\HasPermissions;
use App\Enums\AccountType;
use App\Enums\UserStatus;
use App\Enums\UserType;
use App\Support\MockTests\MockTestPlans;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Fortify\TwoFactorAuthenticatable;

#[Fillable([
    'name', 'email', 'phone', 'password',
    'address', 'city', 'province', 'is_show_address',
    'school_name', 'logo',
    'user_type', 'school_id', 'status', 'account_type', 'created_by',
    'teacher_permissions', 'access_scope', 'teacher_expires_on',
    'qat_trial_ends_on', 'mock_test_parent',
])]
#[Hidden(['password', 'two_factor_secret', 'two_factor_recovery_codes', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, HasPermissions, Notifiable, SoftDeletes, TwoFactorAuthenticatable;

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'two_factor_confirmed_at' => 'datetime',
            'is_show_address' => 'boolean',
            'user_type' => UserType::class,
            'status' => UserStatus::class,
            'account_type' => AccountType::class,
            'teacher_permissions' => 'array',
            'access_scope' => 'array',
            'teacher_expires_on' => 'date',
            'qat_trial_ends_on' => 'date',
            'qat_trial_papers_used' => 'integer',
            'payment_hold_at' => 'datetime',
            'mock_test_parent' => 'boolean',
        ];
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    public function isSuperAdmin(): bool
    {
        return $this->user_type === UserType::SuperAdmin;
    }

    public function isCustomer(): bool
    {
        return $this->user_type === UserType::Customer;
    }

    public function isTeacher(): bool
    {
        return $this->user_type === UserType::Teacher;
    }

    public function teacherAccessExpired(): bool
    {
        return $this->isTeacher()
            && $this->teacher_expires_on !== null
            && $this->teacher_expires_on->toDateString() < now('Asia/Karachi')->toDateString();
    }

    public function isSchoolOwner(): bool
    {
        return $this->isCustomer();
    }

    public function isMockTestParent(): bool
    {
        return $this->isCustomer() && $this->mock_test_parent;
    }

    public function isActive(): bool
    {
        return $this->status === UserStatus::Active;
    }

    public function canSubmitQuestions(): bool
    {
        if (! $this->isSchoolOwner() || ! $this->isActive() || $this->account_type !== AccountType::Paid) {
            return false;
        }

        $subscription = $this->activeSchoolSubscription();

        return $subscription !== null && $subscription->isActive() && ! $subscription->started_at?->isFuture();
    }

    public function schoolAllowsMockTests(?string $portal = null): bool
    {
        $plans = MockTestPlans::for($this);

        return $portal === null ? $plans->available() !== [] : $plans->has($portal);
    }

    public function canViewMockTests(): bool
    {
        return $this->schoolAllowsMockTests() || MockTestPlans::for($this)->archives() !== [];
    }

    public function hasTeacherPermission(string $permission): bool
    {
        if (! $this->isTeacher()) {
            return false;
        }

        return in_array($permission, (array) ($this->teacher_permissions ?? []), true);
    }

    public function schoolOwner(): ?User
    {
        if ($this->isSchoolOwner()) {
            return $this;
        }

        if ($this->isTeacher()) {
            return $this->school;
        }

        return null;
    }

    public function activeSchoolSubscription(): ?Subscription
    {
        $owner = $this->schoolOwner();

        if ($owner === null) {
            return null;
        }

        $request = app()->runningInConsole() || ! app()->bound('request')
            ? null
            : app('request');
        $cacheKey = '_active_school_subscription_'.(string) $owner->getKey();

        if ($request?->attributes->has($cacheKey)) {
            return $request->attributes->get($cacheKey);
        }

        $subscription = $owner->activeSubscription()->first();

        $request?->attributes->set($cacheKey, $subscription);

        return $subscription;
    }

    // ── Relationships ─────────────────────────────────────────────────────────

    /** The school this user (staff/teacher) belongs to. */
    public function school(): BelongsTo
    {
        return $this->belongsTo(User::class, 'school_id');
    }

    /** All staff/teachers under this school account. */
    public function members(): HasMany
    {
        return $this->hasMany(User::class, 'school_id');
    }

    public function teachers(): HasMany
    {
        return $this->hasMany(User::class, 'school_id')
            ->where('user_type', UserType::Teacher);
    }

    /** Who created this user. */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** Users created by this user. */
    public function createdUsers(): HasMany
    {
        return $this->hasMany(User::class, 'created_by');
    }

    /** Active subscription. */
    public function activeSubscription(): HasMany
    {
        return $this->subscriptions()->where('mock_only', false)->where('status', 'active')
            ->latest('started_at')->orderByDesc('id');
    }

    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class);
    }

    public function paymentLogs(): HasMany
    {
        return $this->hasMany(PaymentLog::class, 'created_by');
    }

    /** Full audit trail for this user record. */
    public function auditLogs(): MorphMany
    {
        return $this->morphMany(AuditLog::class, 'auditable')->latest('created_at');
    }

    public function papers(): HasMany
    {
        return $this->hasMany(Paper::class);
    }

    public function onlineTests(): HasMany
    {
        return $this->hasMany(OnlineTest::class, 'school_id');
    }
}
