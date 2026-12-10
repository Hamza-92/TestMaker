<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class MockTestAttempt extends Model
{
    use HasUuids;

    public const MAX_DURATION_MINUTES = 65535;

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
