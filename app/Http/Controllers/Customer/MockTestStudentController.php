<?php

namespace App\Http\Controllers\Customer;

use App\Http\Controllers\Controller;
use App\Models\MockTestStudent;
use App\Models\SchoolClass;
use App\Models\User;
use App\Support\MockTests\MockTestPlans;
use App\Support\MockTests\MockTestPortals;
use App\Support\MockTests\StudentSpreadsheet;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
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
        $classIds = $this->portals->access($parent ? 'parent' : 'school')['ids']['class_access'];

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
            'parent_whatsapp' => ['bail', 'nullable', 'string', 'max:32', function (string $attribute, string $value, $fail): void {
                if (! preg_match('/^\+?[0-9() -]+$/D', $value) || ! preg_match('/^[1-9]\d{6,14}$/D', $this->whatsappNumber($value))) {
                    $fail('Enter a valid WhatsApp number, including the country code for international numbers.');
                }
            }],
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
        $data = $this->protectPassword($this->profile($request, $portal, true));
        $username = DB::transaction(function () use ($request, $portal, $data) {
            $owner = $request->user()->schoolOwner();
            $this->checkCapacity($owner, $portal, 1, 'name');

            return $this->createLogin($owner->id, $portal, $data);
        });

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
            $rows[$line] = $this->protectPassword($row);
        }
        $ownerId = $request->user()->schoolOwner()->id;
        DB::transaction(function () use ($ownerId, $rows, $placement, $request) {
            $this->checkCapacity($request->user()->schoolOwner(), 'school', count($rows), 'file');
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

    private function checkCapacity(User $owner, string $portal, int $adding, string $field): void
    {
        $limit = MockTestPlans::for($owner)->limit($portal);
        if ($limit === null) {
            return;
        }
        // Serialize imports and single additions across the entire school, including teachers.
        User::whereKey($owner->id)->lockForUpdate()->firstOrFail();
        $used = MockTestStudent::where('owner_id', $owner->id)->where('portal', $portal)->count();
        if ($used + $adding > $limit) {
            throw ValidationException::withMessages([$field => "This portal allows {$limit} student logins. {$used} are already in use."]);
        }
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

    public function destroy(int $student): RedirectResponse
    {
        $portal = $this->portals->resolve();
        $this->portals->students($portal)->findOrFail($student)->delete();

        return $this->saved($portal, 'Student profile and login deleted.');
    }

    private function whatsappNumber(string $value): string
    {
        $number = preg_replace('/\D/', '', $value);
        if (str_starts_with($number, '00')) {
            return substr($number, 2);
        }
        if (! str_starts_with($value, '+') && preg_match('/^0?3\d{9}$/D', $number)) {
            return '92'.ltrim($number, '0');
        }

        return $number;
    }

    private function protectPassword(#[\SensitiveParameter] array $data): array
    {
        $data['encrypted_password'] = Crypt::encryptString($data['password']);
        $data['password'] = Hash::make($data['password']);

        return $data;
    }

    public function shareLogin(int $student): JsonResponse
    {
        $portal = $this->portals->resolve();
        $record = $this->portals->students($portal)->where('is_active', true)->findOrFail($student);
        $headers = ['Cache-Control' => 'private, no-store'];
        if (! $record->encrypted_password) {
            return response()->json(['message' => 'This older login has no saved password to share. It will keep working. Use Change password to enable sharing.'], 409, $headers);
        }
        try {
            $password = Crypt::decryptString($record->encrypted_password);
        } catch (DecryptException) {
            $password = null;
        }
        // An older release may have updated only the hash during a deployment.
        if ($password === null || ! Hash::check($password, $record->password)) {
            return response()->json(['message' => 'The saved password could not be verified. No login details were shared.'], 409, $headers);
        }

        return response()->json([
            'username' => $record->username,
            'password' => $password,
            'phone' => $record->parent_whatsapp ? $this->whatsappNumber($record->parent_whatsapp) : null,
        ], 200, $headers);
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
        $record->update($this->protectPassword($data));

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
