<?php

namespace App\Http\Controllers\Customer;

use App\Http\Controllers\Controller;
use App\Models\MockTestStudent;
use App\Models\SchoolClass;
use App\Models\User;
use App\Support\AppUserAccess;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class MockTestStudentController extends Controller
{
    public function index(Request $request): Response
    {
        $actor = $request->user();
        $owner = $actor->schoolOwner();
        $classIds = AppUserAccess::resolve($actor)['ids']['class_access'];
        $parent = $owner->isMockTestParent();
        $students = $this->students($owner, $actor->isTeacher() ? $classIds : null)
            ->select('id', 'class_id', 'name', 'username', 'section', 'roll_number')
            ->with('schoolClass:id,name')
            ->orderBy('name')->orderBy('id')->paginate(30);

        return Inertia::render('customer/mock-tests/students', [
            'parent' => $parent,
            'portal_url' => route('customer.mock-tests.portal.show', $parent ? 'parent' : 'school', false),
            'classes' => SchoolClass::query()->where('status', 1)
                ->when($classIds !== null, fn (Builder $query) => $query->whereIn('id', $classIds))
                ->ordered()->get(['id', 'name']),
            'students' => $students,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $actor = $request->user();
        $owner = $actor->schoolOwner();
        $parent = $owner->isMockTestParent();
        $classIds = AppUserAccess::resolve($actor)['ids']['class_access'];

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'password' => $this->passwordRules(),
            'class_id' => [
                'required', 'integer',
                Rule::exists(SchoolClass::class, 'id')->where('status', 1),
                ...($classIds === null ? [] : [Rule::in($classIds)]),
            ],
            'section' => [$parent ? 'exclude' : 'required', 'string', 'max:40'],
            'roll_number' => [$parent ? 'exclude' : 'required', 'string', 'max:40'],
        ]);

        if (! $parent) {
            $data['section'] = Str::upper($data['section']);
        }
        $data['password'] = Hash::make($data['password']);

        $base = substr(Str::slug($data['name'], ''), 0, 37) ?: 'student';
        $taken = MockTestStudent::query()->where('username', 'like', $base.'%')->pluck('username')->flip();
        $suffixes = range(0, 999);
        shuffle($suffixes);

        foreach ($suffixes as $suffix) {
            $username = $base.sprintf('%03d', $suffix);
            if ($taken->has($username)) {
                continue;
            }

            try {
                DB::transaction(function () use ($owner, $parent, $data, $username): void {
                    if ($parent) {
                        User::query()->whereKey($owner->id)->lockForUpdate()->firstOrFail();
                        if ($this->students($owner, null)->exists()) {
                            throw ValidationException::withMessages(['name' => 'This parent account already has a child login.']);
                        }
                    }

                    MockTestStudent::create($data + ['owner_id' => $owner->id, 'username' => $username]);
                });

                return $this->saved("Student login created as {$username}.");
            } catch (UniqueConstraintViolationException $exception) {
                if (! $parent && $this->students($owner, $classIds)->where([
                    'class_id' => $data['class_id'],
                    'section' => $data['section'],
                    'roll_number' => $data['roll_number'],
                ])->exists()) {
                    throw ValidationException::withMessages(['roll_number' => 'This roll number is already used in this section.']);
                }

                if (! MockTestStudent::query()->where('username', $username)->exists()) {
                    throw $exception;
                }
            }
        }

        throw ValidationException::withMessages(['name' => 'All usernames for this name are in use. Try using the student’s full name.']);
    }

    public function resetPassword(Request $request, int $student): RedirectResponse
    {
        $actor = $request->user();
        $classIds = $actor->isTeacher() ? AppUserAccess::resolve($actor)['ids']['class_access'] : null;
        $record = $this->students($actor->schoolOwner(), $classIds)
            ->findOrFail($student);
        $data = $request->validate(['password' => $this->passwordRules()]);
        $record->update(['password' => Hash::make($data['password'])]);

        return $this->saved('Student password updated.');
    }

    private function students(User $owner, ?array $classIds): Builder
    {
        return MockTestStudent::query()->where('owner_id', $owner->id)
            ->when($classIds !== null, fn (Builder $query) => $query->whereIn('class_id', $classIds));
    }

    private function passwordRules(): array
    {
        return ['bail', 'required', 'string', 'min:6', 'max:64', function (string $attribute, string $value, $fail): void {
            if (strlen($value) > 72 || str_contains($value, "\0")) {
                $fail('Use a shorter passphrase or standard characters.');
            }
        }];
    }

    private function saved(string $message): RedirectResponse
    {
        return to_route('customer.mock-tests.students.index')->with('toast', ['type' => 'success', 'message' => $message]);
    }
}
