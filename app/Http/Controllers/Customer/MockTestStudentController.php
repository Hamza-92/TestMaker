<?php

namespace App\Http\Controllers\Customer;

use App\Http\Controllers\Controller;
use App\Models\MockTestStudent;
use App\Models\SchoolClass;
use App\Support\AppUserAccess;
use App\Support\MockTests\MockTestPortals;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class MockTestStudentController extends Controller
{
    public function __construct(private MockTestPortals $portals) {}

    public function index(): RedirectResponse
    {
        return to_route('customer.mock-tests.portal.show', $this->portals->resolve());
    }

    private function profile(Request $request, string $portal, bool $creating): array
    {
        $parent = $portal === 'parent';
        $classIds = AppUserAccess::resolve($request->user())['ids']['class_access'];

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            ...($creating ? ['password' => $this->passwordRules()] : []),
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

        return $data;
    }

    public function store(Request $request): RedirectResponse
    {
        $portal = $this->portals->resolve();
        $data = $this->profile($request, $portal, true);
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
                MockTestStudent::create($data + [
                    'owner_id' => $request->user()->schoolOwner()->id,
                    'portal' => $portal,
                    'username' => $username,
                ]);

                return $this->saved($portal, "Student login created as {$username}.");
            } catch (UniqueConstraintViolationException $exception) {
                if ($portal === 'school' && $this->portals->students($portal)->where([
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

    public function update(Request $request, int $student): RedirectResponse
    {
        $portal = $this->portals->resolve();
        $record = $this->portals->students($portal)->findOrFail($student);
        $data = $this->profile($request, $portal, false);
        try {
            $record->update($data);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['roll_number' => 'This roll number is already used in this section.']);
        }

        return $this->saved($portal, 'Profile updated.');
    }

    public function status(Request $request, int $student): RedirectResponse
    {
        $portal = $this->portals->resolve();
        $record = $this->portals->students($portal)->findOrFail($student);
        $record->update($request->validate(['is_active' => ['required', 'boolean']]));

        return $this->saved($portal, $record->is_active ? 'Login activated.' : 'Login deactivated.');
    }

    public function resetPassword(Request $request, int $student): RedirectResponse
    {
        $portal = $this->portals->resolve();
        $record = $this->portals->students($portal)->findOrFail($student);
        $data = $request->validate(['password' => $this->passwordRules()]);
        $record->update(['password' => Hash::make($data['password'])]);

        return $this->saved($portal, 'Student password updated.');
    }

    private function passwordRules(): array
    {
        return ['bail', 'required', 'string', 'min:6', 'max:64', function (string $attribute, string $value, $fail): void {
            if (strlen($value) > 72 || str_contains($value, "\0")) {
                $fail('Use a shorter passphrase or standard characters.');
            }
        }];
    }

    private function saved(string $portal, string $message): RedirectResponse
    {
        return to_route('customer.mock-tests.portal.show', $portal)->with('toast', ['type' => 'success', 'message' => $message]);
    }
}
