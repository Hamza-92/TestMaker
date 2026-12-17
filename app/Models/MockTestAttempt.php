<?php

namespace App\Models;

use App\Support\AppUserAccess;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\DB;

class MockTestAttempt extends Model
{
    use HasUuids;

    public const MAX_DURATION_MINUTES = 65535;

    public function assignment(): BelongsTo
    {
        return $this->belongsTo(MockTestAssignment::class);
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(MockTestStudent::class);
    }

    public function previousResultUrl(): ?string
    {
        $previous = $this->context['previous_attempt_id'] ?? null;

        return $previous ? route('customer.mock-tests.attempts.show', $previous, false) : null;
    }

    public function secondsLeftAtSubmission(): ?int
    {
        if (! $this->expires_at || ! $this->submitted_at) {
            return null;
        }

        return max(0, $this->expires_at->getTimestamp() - $this->submitted_at->getTimestamp());
    }

    public function scopeVisibleTo(Builder $query, User $user): void
    {
        $query->where(function ($query) use ($user) {
            $query->where('user_id', $user->id);
            if ($user->isSchoolOwner()) {
                $query->orWhereHas('assignment', fn ($assignment) => $assignment->where('owner_id', $user->id));
            }
        });
    }

    public function questionSet(): array
    {
        return $this->assignment_id ? $this->assignment->questions : $this->questions;
    }

    public function marks(): ?float
    {
        return $this->score === null ? null : (isset($this->context['total_marks'])
            ? round($this->score * $this->context['total_marks'] / $this->question_count, 2)
            : $this->score);
    }

    // A browser may close offline. Settle overdue tests before counting results.
    public static function finishExpiredAssignments(Builder $scope): void
    {
        $due = (clone $scope)->whereNotNull('assignment_id')->whereNull('submitted_at')->where('expires_at', '<=', now());
        self::finishPending($due);
    }

    public static function finishPending(Builder $scope): void
    {
        $ids = (clone $scope)->whereNull('submitted_at')->pluck('id');
        foreach ($ids->chunk(50) as $batch) {
            DB::transaction(function () use ($scope, $batch) {
                $attempts = (clone $scope)->whereKey($batch->all())->whereNull('submitted_at')
                    ->with('assignment')->orderBy('id')->lockForUpdate()->get();
                foreach ($attempts as $attempt) {
                    $attempt->finish();
                }
            });
        }
    }

    public function finish(): void
    {
        if ($this->submitted_at !== null) {
            return;
        }

        $questions = $this->questionSet();
        $score = 0;
        foreach ($this->answers as $number => $key) {
            if (($questions[$number - 1]['correct_option_key'] ?? null) === $key) {
                $score++;
            }
        }

        $now = now();
        $timedOut = $this->expires_at !== null && $this->expires_at->lte($now);
        $this->update([
            'score' => $score,
            'timed_out' => $timedOut,
            'submitted_at' => $timedOut ? $this->expires_at : $now,
        ]);
    }

    public function withinScope(array $access): bool
    {
        $scope = $this->context;

        return AppUserAccess::allowsSubject($access, $scope['curriculum_id'], $scope['class_id'], $scope['subject_id'])
            && AppUserAccess::allowsChapter($access, $scope['curriculum_id'], $scope['class_id'], $scope['subject_id'], $scope['chapter_id']);
    }

    protected $fillable = [
        'user_id', 'chapter_id', 'start_token', 'student_name', 'school_name', 'parent_whatsapp',
        'mode', 'question_source', 'context', 'questions', 'answers', 'score', 'expires_at', 'submitted_at', 'timed_out',
    ];

    protected $hidden = ['questions', 'parent_whatsapp', 'start_token'];

    protected function casts(): array
    {
        return [
            'parent_whatsapp' => 'encrypted',
            'context' => 'array',
            'questions' => 'array',
            'answers' => 'array',
            'score' => 'integer',
            'expires_at' => 'datetime',
            'submitted_at' => 'datetime',
            'timed_out' => 'boolean',
        ];
    }
}
