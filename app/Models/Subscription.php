<?php

namespace App\Models;

use App\Enums\SubscriptionStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;

class Subscription extends Model
{
    protected $fillable = [
        'user_id',
        'name',
        'pattern_access',
        'class_access',
        'subject_access',
        'access_scope',
        'allow_teachers',
        'allow_online_mcq_tests',
        'allow_mock_tests',
        'mock_only',
        'mock_portals',
        'allow_qat_tests',
        'allow_subjective_answers',
        'max_teachers',
        'is_question_based',
        'allowed_questions',
        'remaining_questions',
        'amount',
        'commission_amount',
        'started_at',
        'duration',
        'expired_at',
        'payment_due_date',
        'status',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'pattern_access' => 'array',
            'class_access' => 'array',
            'subject_access' => 'array',
            'access_scope' => 'array',
            'allow_teachers' => 'boolean',
            'allow_online_mcq_tests' => 'boolean',
            'allow_mock_tests' => 'boolean',
            'mock_only' => 'boolean',
            'mock_portals' => 'array',
            'allow_qat_tests' => 'boolean',
            'allow_subjective_answers' => 'boolean',
            'is_question_based' => 'boolean',
            'amount' => 'decimal:2',
            'commission_amount' => 'integer',
            'started_at' => 'datetime',
            'expired_at' => 'datetime',
            'payment_due_date' => 'date',
            'status' => SubscriptionStatus::class,
        ];
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    public function isActive(): bool
    {
        return $this->status === SubscriptionStatus::Active
            && ($this->expired_at === null || $this->expired_at->isFuture());
    }

    public function allowsMockTests(): bool
    {
        return $this->allow_mock_tests && $this->isActive() && ! $this->started_at?->isFuture();
    }

    /** Calculate expiry from started_at + duration days and save. */
    public function computeExpiry(): static
    {
        $this->expired_at = $this->started_at->addDays($this->duration);

        return $this;
    }

    // ── Relationships ─────────────────────────────────────────────────────────

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function paymentLogs(): HasMany
    {
        return $this->hasMany(PaymentLog::class);
    }

    public function approvedPayment(): HasMany
    {
        return $this->paymentLogs()->where('status', 'approved');
    }

    /** Full audit trail for this subscription record. */
    public function auditLogs(): MorphMany
    {
        return $this->morphMany(AuditLog::class, 'auditable')->latest('created_at');
    }
}
