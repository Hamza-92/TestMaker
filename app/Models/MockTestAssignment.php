<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class MockTestAssignment extends Model
{
    use HasUuids;

    protected $fillable = ['user_id', 'owner_id', 'start_token', 'questions'];

    protected $hidden = ['questions', 'start_token'];

    protected function casts(): array
    {
        return ['questions' => 'array'];
    }

    public function attempts(): HasMany
    {
        return $this->hasMany(MockTestAttempt::class, 'assignment_id');
    }
}
