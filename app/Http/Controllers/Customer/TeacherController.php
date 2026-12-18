<?php

namespace App\Http\Controllers\Customer;

use App\Enums\AuditEvent;
use App\Enums\TeacherPermission;
use App\Enums\UserType;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Pattern;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\Subscription;
use App\Models\User;
use App\Support\SubscriptionAccess;
use App\Support\TeacherAccess;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class TeacherController extends Controller
{
    public function index()
    {
        $owner = auth()->user();
        $subscription = $owner->activeSchoolSubscription();

        if ($upgrade = $this->upgradeViewIfBlocked($owner, $subscription)) {
            return $upgrade;
        }

        $teachers = $owner->teachers()
            ->orderByDesc('created_at')
            ->get(['id', 'name', 'email', 'status', 'teacher_permissions', 'teacher_expires_on', 'created_at'])
            ->map(fn (User $teacher) => [
                'id' => $teacher->id,
                'name' => $teacher->name,
                'email' => $teacher->email,
                'status' => $teacher->status?->value,
                'permission_count' => count((array) ($teacher->teacher_permissions ?? [])),
                'expires_on' => $teacher->teacher_expires_on?->toDateString(),
                'access_expired' => $teacher->teacherAccessExpired(),
                'created_at' => $teacher->created_at?->toISOString(),
            ]);

        return Inertia::render('customer/teachers/index', [
            'teachers' => $teachers,
            'quota' => [
                'used' => $teachers->count(),
                'max' => $subscription?->max_teachers,
                'allow' => (bool) ($subscription?->allow_teachers ?? false),
            ],
        ]);
    }

    public function create()
    {
        $owner = auth()->user();
        $subscription = $owner->activeSchoolSubscription();

        if ($upgrade = $this->upgradeViewIfBlocked($owner, $subscription)) {
            return $upgrade;
        }

        $this->ensureCanAddTeacher();

        return Inertia::render('customer/teachers/add');
    }

    public function store(Request $request)
    {
        $this->ensureCanAddTeacher();

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:6', 'confirmed'],
            'status' => ['required', Rule::in(['active', 'inactive', 'suspended'])],
            'expires_on' => ['nullable', 'date_format:Y-m-d'],
        ]);

        $owner = auth()->user();

        $teacher = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'password' => Hash::make($validated['password']),
            'status' => $validated['status'],
            'user_type' => UserType::Teacher->value,
            'school_id' => $owner->id,
            'created_by' => $owner->id,
            'teacher_permissions' => [],
            'access_scope' => [],
            'teacher_expires_on' => $validated['expires_on'] ?? null,
        ]);

        AuditLog::record(
            model: $teacher,
            event: AuditEvent::Created,
            newValues: [
                'name' => $teacher->name,
                'email' => $teacher->email,
                'user_type' => UserType::Teacher->value,
                'school_id' => $owner->id,
                'teacher_expires_on' => $teacher->teacher_expires_on?->toDateString(),
                'activity' => 'added',
            ],
            notes: 'Teacher added.',
        );

        return redirect()->route('customer.teachers.permissions', $teacher)
            ->with('success', 'Teacher created. Choose the access they should have.');
    }

    public function edit(User $teacher)
    {
        $this->authorizeTeacher($teacher);

        $owner = auth()->user();
        $subscription = $owner->activeSchoolSubscription();

        if ($upgrade = $this->upgradeViewIfBlocked($owner, $subscription)) {
            return $upgrade;
        }

        return Inertia::render('customer/teachers/edit', [
            'teacher' => [
                ...$teacher->only(['id', 'name', 'email', 'status']),
                'expires_on' => $teacher->teacher_expires_on?->toDateString(),
            ],
        ]);
    }

    public function update(Request $request, User $teacher)
    {
        $this->authorizeTeacher($teacher);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($teacher->id)],
            'password' => ['nullable', 'string', 'min:6', 'confirmed'],
            'status' => ['required', Rule::in(['active', 'inactive', 'suspended'])],
            'expires_on' => ['nullable', 'date_format:Y-m-d'],
        ]);

        $oldValues = [
            ...$teacher->only(['name', 'email', 'status']),
            'teacher_expires_on' => $teacher->teacher_expires_on?->toDateString(),
        ];
        $teacher->name = $validated['name'];
        $teacher->email = $validated['email'];
        $teacher->status = $validated['status'];
        if (array_key_exists('expires_on', $validated)) {
            $teacher->teacher_expires_on = $validated['expires_on'] ?: null;
        }

        if (! empty($validated['password'])) {
            $teacher->password = Hash::make($validated['password']);
        }

        $teacher->save();
        AuditLog::record(
            model: $teacher,
            event: AuditEvent::Updated,
            oldValues: $oldValues,
            newValues: [
                ...$teacher->only(['name', 'email', 'status']),
                'teacher_expires_on' => $teacher->teacher_expires_on?->toDateString(),
                'user_type' => UserType::Teacher->value,
                'school_id' => $teacher->school_id,
                'activity' => 'updated',
            ],
            notes: 'Teacher updated.',
        );

        return redirect()->route('customer.teachers.index')

            ->with('success', 'Teacher updated successfully.');
    }

    public function destroy(User $teacher)
    {
        $this->authorizeTeacher($teacher);

        AuditLog::record(
            model: $teacher,
            event: AuditEvent::Deleted,
            oldValues: [
                ...$teacher->only(['name', 'email', 'status']),
                'user_type' => UserType::Teacher->value,
                'school_id' => $teacher->school_id,
                'activity' => 'removed',
            ],
            notes: 'Teacher removed.',
        );
        $teacher->delete();

        return redirect()->route('customer.teachers.index')
            ->with('success', 'Teacher removed.');
    }

    public function permissions(User $teacher)
    {
        $this->authorizeTeacher($teacher);

        $owner = auth()->user();
        $subscription = $owner->activeSchoolSubscription();

        if ($upgrade = $this->upgradeViewIfBlocked($owner, $subscription)) {
            return $upgrade;
        }

        $resources = $this->accessResources();
        $ceiling = $subscription
            ? TeacherAccess::schoolCeilingScope($subscription, $resources)
            : [];

        $teacherScope = TeacherAccess::boundedScope($teacher->access_scope, $ceiling, $resources);

        $allowedPermissions = $this->assignablePermissions($owner, $subscription);
        $catalog = collect(TeacherPermission::cases())
            ->filter(fn (TeacherPermission $case) => in_array($case->value, $allowedPermissions, true))
            ->map(fn (TeacherPermission $case) => [
                'name' => $case->value,
                'label' => $case->label(),
                'description' => $case->description(),
            ])->values();

        $patternClassMap = $this->limitPatternClassMap($resources['patternClassMap'], $ceiling);
        $classSubjectMap = $this->limitClassSubjectMap($resources['classSubjectMap'], $ceiling);
        $allowedPatternIds = array_keys(array_filter($patternClassMap));
        $allowedClassIds = array_values(array_unique(array_merge([], ...array_values($patternClassMap))));
        $allowedSubjectIds = array_values(array_unique(array_merge([], ...array_values($classSubjectMap))));

        return Inertia::render('customer/teachers/permissions', [
            'teacher' => [
                'id' => $teacher->id,
                'name' => $teacher->name,
                'email' => $teacher->email,
                'teacher_permissions' => array_values(array_intersect(
                    (array) ($teacher->teacher_permissions ?? []),
                    $allowedPermissions,
                )),
                'access_scope' => $teacherScope,
            ],
            'permissionCatalog' => $catalog,
            'patterns' => $resources['patterns']->whereIn('id', $allowedPatternIds)->values(),
            'classes' => $resources['classes']->whereIn('id', $allowedClassIds)->values(),
            'subjects' => $resources['subjects']->whereIn('id', $allowedSubjectIds)->values(),
            'patternClassMap' => $patternClassMap,
            'classSubjectMap' => $classSubjectMap,
        ]);
    }

    public function updatePermissions(Request $request, User $teacher)
    {
        $this->authorizeTeacher($teacher);

        $owner = auth()->user();
        $subscription = $owner->activeSchoolSubscription();
        abort_unless($subscription?->allow_teachers, 403);

        $allowedPermissions = $this->assignablePermissions($owner, $subscription);

        $validated = $request->validate([
            'permissions' => ['array'],
            'permissions.*' => ['string', Rule::in($allowedPermissions)],
            'access_scope' => ['nullable', 'array'],
        ]);

        $resources = $this->accessResources();
        $ceiling = $subscription
            ? TeacherAccess::schoolCeilingScope($subscription, $resources)
            : [];

        $teacher->teacher_permissions = array_values(array_unique($validated['permissions'] ?? []));
        $teacher->access_scope = TeacherAccess::boundedScope(
            $validated['access_scope'] ?? null,
            $ceiling,
            $resources,
        );
        $teacher->save();

        return redirect()->route('customer.teachers.index')
            ->with('success', 'Teacher access updated.');
    }

    public function loginAsTeacher(Request $request, User $teacher)
    {
        $this->authorizeTeacher($teacher);
        abort_unless($request->user()->isActive(), 403);
        abort_unless($request->user()->activeSchoolSubscription()?->allow_teachers, 403);
        abort_unless($teacher->isActive() && ! $teacher->teacherAccessExpired(), 403);

        $request->session()->put('teacher_impersonator_id', $request->user()->id);
        Auth::login($teacher);
        $request->session()->regenerate();

        return redirect()->route('dashboard');
    }

    public function stopTeacherImpersonation(Request $request)
    {
        $ownerId = $request->session()->get('teacher_impersonator_id');
        abort_unless(
            $request->user()?->isTeacher()
                && is_numeric($ownerId)
                && (int) $request->user()->school_id === (int) $ownerId,
            403,
        );

        $owner = User::query()->whereKey($ownerId)->first();
        $request->session()->forget('teacher_impersonator_id');

        if (! $owner?->isSchoolOwner() || ! $owner->isActive()) {
            Auth::logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return redirect()->route('login');
        }

        Auth::login($owner);
        $request->session()->regenerate();

        return redirect()->route('customer.teachers.index');
    }

    private function ensureCanAddTeacher(): void
    {
        $owner = auth()->user();
        $subscription = $owner->activeSchoolSubscription();

        if ($subscription === null || ! $subscription->allow_teachers) {
            throw ValidationException::withMessages([
                'quota' => 'Your current plan does not include teacher management.',
            ]);
        }

        $current = $owner->teachers()->count();
        $limit = $subscription->max_teachers;

        if ($limit !== null && $current >= $limit) {
            throw ValidationException::withMessages([
                'quota' => "Teacher limit reached ({$limit}). Upgrade your plan to add more.",
            ]);
        }
    }

    private function assignablePermissions(User $owner, Subscription $subscription): array
    {
        $permissions = [
            TeacherPermission::GeneratePapers->value,
            TeacherPermission::ManageOwnPapers->value,
            TeacherPermission::ViewSchoolPapers->value,
        ];

        if ($subscription->allow_online_mcq_tests) {
            $permissions[] = TeacherPermission::ManageOnlineTests->value;
        }

        if ($owner->schoolAllowsMockTests('school')) {
            $permissions[] = TeacherPermission::UseMockTests->value;
            $permissions[] = TeacherPermission::ManageMockTestStudents->value;
        }

        return $permissions;
    }

    private function upgradeViewIfBlocked(User $owner, ?Subscription $subscription)
    {
        if ($subscription !== null && $subscription->allow_teachers) {
            return null;
        }

        $reason = $subscription === null ? 'no_subscription' : 'plan_excludes_teachers';

        return Inertia::render('customer/teachers/upgrade', [
            'reason' => $reason,
            'planName' => $subscription?->name,
            'accountType' => $owner->account_type?->value,
            'expiresAt' => $subscription?->expired_at?->toISOString(),
            'features' => [
                'Add teachers to your school account',
                'Assign patterns, classes, and subjects per teacher',
                'Control which features each teacher can access',
                'Track paper activity per teacher',
            ],
        ]);
    }

    private function authorizeTeacher(User $teacher): void
    {
        abort_unless(
            $teacher->isTeacher() && (int) $teacher->school_id === (int) auth()->id(),
            404,
        );
    }

    private function accessResources(): array
    {
        return [
            'patterns' => Pattern::where('status', 1)->ordered()->get(['id', 'name', 'short_name']),
            'classes' => SchoolClass::where('status', 1)->ordered()->get(['id', 'name']),
            'subjects' => Subject::where('status', 1)->orderBy('name_eng')->get(['id', 'name_eng', 'name_ur']),
            ...SubscriptionAccess::buildMaps(),
        ];
    }

    private function limitPatternClassMap(array $patternClassMap, ?array $ceiling): array
    {
        if ($ceiling === null) {
            return $patternClassMap;
        }

        $limited = [];

        foreach ($ceiling as $patternKey => $patternRule) {
            $classIds = array_map('intval', array_keys($patternRule['classes'] ?? []));
            $limited[(string) $patternKey] = array_values(array_intersect(
                $patternClassMap[(string) $patternKey] ?? [],
                $classIds,
            ));
        }

        return $limited;
    }

    private function limitClassSubjectMap(array $classSubjectMap, ?array $ceiling): array
    {
        if ($ceiling === null) {
            return $classSubjectMap;
        }

        $limited = [];

        foreach ($ceiling as $patternKey => $patternRule) {
            foreach ($patternRule['classes'] ?? [] as $classKey => $classRule) {
                $key = "{$patternKey}:{$classKey}";
                $ceilingSubjects = $classRule['subjects'];
                $available = $classSubjectMap[$key] ?? [];

                $limited[$key] = $ceilingSubjects === null
                    ? $available
                    : array_values(array_intersect($available, $ceilingSubjects));
            }
        }

        return $limited;
    }
}
