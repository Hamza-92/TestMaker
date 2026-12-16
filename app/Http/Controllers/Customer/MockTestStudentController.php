<?php

namespace App\Http\Controllers\Customer;

use App\Http\Controllers\Controller;
use App\Models\MockTestStudent;
use App\Models\SchoolClass;
use App\Support\AppUserAccess;
use App\Support\MockTests\MockTestPortals;
use App\Support\MockTests\StudentSpreadsheet;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class MockTestStudentController extends Controller
{
    public function __construct(private MockTestPortals $portals) {}

    public function index(): RedirectResponse
    {
        return to_route('customer.mock-tests.portal.show', $this->portals->resolve());
    }

    private function placementRules(Request $request, bool $parent): array
    {
        $classIds = AppUserAccess::resolve($request->user())['ids']['class_access'];

        return [
            'class_id' => [
                'required', 'integer',
                Rule::exists(SchoolClass::class, 'id')->where('status', 1),
                ...($classIds === null ? [] : [Rule::in($classIds)]),
            ],
            'section' => [$parent ? 'exclude' : 'required', 'string', 'max:40'],
        ];
    }

    private function studentRules(bool $parent, bool $creating): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            ...($creating ? ['password' => $this->passwordRules()] : []),
            'roll_number' => [$parent ? 'exclude' : 'required', 'string', 'max:40'],
        ];
    }

    private function profile(Request $request, string $portal, bool $creating): array
    {
        $parent = $portal === 'parent';
        $data = $request->validate($this->placementRules($request, $parent) + $this->studentRules($parent, $creating));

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
        $username = $this->createLogin($request->user()->schoolOwner()->id, $portal, $data);

        return $this->saved($portal, "Student login created as {$username}.");
    }

    public function template(StudentSpreadsheet $sheet): StreamedResponse
    {
        abort_unless($this->portals->resolve() === 'school', 403);

        return response()->streamDownload(fn () => $sheet->writeTemplate(), 'student-template.xlsx', [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ]);
    }

    public function import(Request $request, StudentSpreadsheet $sheet): RedirectResponse
    {
        abort_unless($this->portals->resolve() === 'school', 403);
        $placement = $request->validate($this->placementRules($request, false) + [
            'file' => ['required', 'file', 'extensions:xlsx', 'max:1024'],
        ]);
        $rows = $sheet->read($placement['file']);
        unset($placement['file']);
        $placement['section'] = Str::upper($placement['section']);
        $rolls = $this->portals->students('school')->where($placement)
            ->whereIn('roll_number', array_column($rows, 'roll_number'))->pluck('roll_number')->flip();
        $errors = [];
        foreach ($rows as $line => $row) {
            $validator = Validator::make($row, $this->studentRules(false, true));
            if ($validator->fails()) {
                $errors[] = "Row {$line} — ".implode(' ', $validator->errors()->all());
            } elseif ($rolls->has($row['roll_number'])) {
                $errors[] = "Row {$line} — Duplicate roll number in this section or file.";
            }
            $rolls->put($row['roll_number'], true);
        }
        if ($errors) {
            throw ValidationException::withMessages(['file' => implode("\n", $errors)]);
        }

        // Finish expensive hashing before holding any database locks.
        foreach ($rows as $line => $row) {
            $rows[$line]['password'] = Hash::make($row['password']);
        }
        $ownerId = $request->user()->schoolOwner()->id;
        DB::transaction(function () use ($ownerId, $rows, $placement) {
            foreach ($rows as $line => $row) {
                try {
                    $this->createLogin($ownerId, 'school', $placement + $row);
                } catch (ValidationException $exception) {
                    throw ValidationException::withMessages(['file' => "Row {$line} — ".$exception->getMessage()]);
                }
            }
        });

        return to_route('customer.mock-tests.portal.show', ['portal' => 'school'] + $placement)
            ->with('toast', ['type' => 'success', 'message' => count($rows).' '.Str::plural('student', count($rows)).' imported.']);
    }

    private function createLogin(int $ownerId, string $portal, array $data): string
    {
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
                    'owner_id' => $ownerId,
                    'portal' => $portal,
                    'username' => $username,
                ]);

                return $username;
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
