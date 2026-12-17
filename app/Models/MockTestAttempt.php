<?php

namespace App\Models;

use App\Support\AppUserAccess;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MockTestAttempt extends Model
{
    use HasUuids;

    public const MAX_DURATION_MINUTES = 65535;

    public function assignment(): BelongsTo
    {
        return $this->belongsTo(MockTestAssignment::class);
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
