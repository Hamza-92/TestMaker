<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Foundation\Auth\User as Authenticatable;

#[Fillable(['owner_id', 'class_id', 'name', 'username', 'password', 'section', 'roll_number'])]
#[Hidden(['password'])]
class MockTestStudent extends Authenticatable
{
    protected $rememberTokenName = '';

    public function schoolClass(): BelongsTo
    {
        return $this->belongsTo(SchoolClass::class, 'class_id');
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
