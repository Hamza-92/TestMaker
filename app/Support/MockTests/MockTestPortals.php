<?php

namespace App\Support\MockTests;

use App\Enums\TeacherPermission;
use App\Models\MockTestStudent;
use Illuminate\Database\Eloquent\Builder;

class MockTestPortals
{
    public function primary(): string
    {
        $available = $this->available();
        if (count($available) === 1) {
            return $available[0];
        }

        return request()->user()->schoolOwner()->isMockTestParent() ? 'parent' : 'school';
    }

    public function available(): array
    {
        return MockTestPlans::for(request()->user())->available();
    }

    public function access(?string $portal = null): array
    {
        return MockTestPlans::for(request()->user())->access($this->resolve($portal));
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
        $classIds = $actor->isTeacher() ? $this->access($portal)['ids']['class_access'] : null;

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
