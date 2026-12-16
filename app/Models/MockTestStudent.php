<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Foundation\Auth\User as Authenticatable;

#[Fillable(['owner_id', 'portal', 'class_id', 'name', 'username', 'password', 'encrypted_password', 'parent_whatsapp', 'section', 'roll_number', 'is_active'])]
#[Hidden(['password', 'encrypted_password'])]
class MockTestStudent extends Authenticatable
{
    protected $rememberTokenName = '';

    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    public function schoolClass(): BelongsTo
    {
        return $this->belongsTo(SchoolClass::class, 'class_id');
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
