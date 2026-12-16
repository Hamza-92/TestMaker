<?php

namespace App\Models;

use App\Support\AppUserAccess;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class MockTestAttempt extends Model
{
    use HasUuids;

    public const MAX_DURATION_MINUTES = 65535;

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
