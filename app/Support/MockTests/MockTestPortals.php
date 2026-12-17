<?php

namespace App\Support\MockTests;

use App\Enums\TeacherPermission;
use App\Enums\UserStatus;
use App\Enums\UserType;
use App\Models\MockTestStudent;
use App\Models\User;
use App\Support\AppUserAccess;
use Illuminate\Database\Eloquent\Builder;

class MockTestPortals
{
    public function primary(): string
    {
        return request()->user()->schoolOwner()->isMockTestParent() ? 'parent' : 'school';
    }

    // The route middleware checks the Mock Tests subscription and teacher features.
    // Keep the two portal grants independent of paper-generation access.
    public function available(): array
    {
        $user = request()->user();
        if ($user->isTeacher()) {
            return $this->primary() === 'school' ? ['school'] : [];
        }

        // Temporary local preview when a Superadmin is signed in as a customer.
        if (app()->isLocal() && $user->isCustomer() && request()->session()->has('impersonator_id')
            && User::query()->whereKey(request()->session()->get('impersonator_id'))
                ->where('user_type', UserType::SuperAdmin)->where('status', UserStatus::Active)->exists()) {
            return ['parent', 'school'];
        }

        return [$this->primary()];
    }

    public function resolve(?string $portal = null): string
    {
        $portal ??= request()->query('portal', $this->primary());
        abort_unless(in_array($portal, $this->available(), true), 403);

        return $portal;
    }

    public function parameters(string $portal): array
    {
        return $portal === $this->primary() ? [] : ['portal' => $portal];
    }

    public function canManage(): bool
    {
        $user = request()->user();

        return $user->isSchoolOwner() || $user->hasTeacherPermission(TeacherPermission::ManageMockTestStudents->value);
    }

    public function canTest(): bool
    {
        $user = request()->user();

        return $user->isSchoolOwner() || $user->hasTeacherPermission(TeacherPermission::UseMockTests->value);
    }

    // Carry the same filters through a result card and its return link.
    public function resultFilters(): array
    {
        $status = request()->query('status');

        return array_filter([
            'search' => mb_substr(trim(request()->string('search')), 0, 100),
            'section' => $this->canManage() ? mb_substr(trim(request()->string('section')), 0, 40) : '',
            'status' => in_array($status, ['submitted', 'pending'], true) ? $status : '',
        ], fn ($value) => $value !== '');
    }

    public function students(string $portal): Builder
    {
        abort_unless($this->canManage(), 403);
        $actor = request()->user();
        $classIds = $actor->isTeacher() ? AppUserAccess::resolve($actor)['ids']['class_access'] : null;

        return MockTestStudent::query()->where('owner_id', $actor->schoolOwner()->id)
            ->where('portal', $portal)
            ->when($classIds !== null, fn (Builder $query) => $query->whereIn('class_id', $classIds));
    }

    public function child(string $portal, bool $forTest = true): ?MockTestStudent
    {
        if (! request()->has('child')) {
            return null;
        }
        abort_unless($portal === 'parent' && is_scalar(request()->query('child')), 404);

        return $this->students($portal)
            ->when($forTest, fn (Builder $query) => $query->where('is_active', true)->whereNotNull('class_id'))
            ->findOrFail(request()->integer('child'));
    }
}
