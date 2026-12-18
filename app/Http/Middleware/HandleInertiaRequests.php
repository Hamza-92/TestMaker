<?php

namespace App\Http\Middleware;

use App\Enums\TeacherPermission;
use App\Models\User;
use App\Support\MockTests\MockTestPlans;
use App\Support\Qat\QatAccess;
use App\Support\Qat\QatTrial;
use App\Support\SchoolTeacherSummary;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        if ($request->routeIs('student.*')) {
            Inertia::flushShared();

            return parent::share($request);
        }

        $user = $request->user();
        $schoolContext = $this->schoolContext($user);
        $qatOnly = $schoolContext['qat_only'] ?? false;
        $trialLocked = $schoolContext['qat_trial']['locked'] ?? false;

        return [
            ...parent::share($request),
            'name' => config('app.name'),
            'legacyWebsiteUrl' => $qatOnly || ($schoolContext['mock_test_parent'] ?? false) ? null : config('app.legacy_website_url'),
            'qatSavedPaperCount' => fn () => $user !== null
                && $qatOnly
                && ! $trialLocked
                && ($user->isSchoolOwner() || $user->hasTeacherPermission(TeacherPermission::GeneratePapers->value))
                    ? QatAccess::savedPapers($user)->count()
                    : null,
            'auth' => [
                'user' => $user?->isTeacher() ? $user->withoutRelations() : $user,
                'permissions' => $user?->isSuperAdmin() ? $user->getEffectivePermissionNames() : [],
                'is_master' => $user?->isMasterSuperAdmin() ?? false,
                'teacher_permissions' => $user?->isTeacher() ? (array) ($user->teacher_permissions ?? []) : [],
                'school_context' => $schoolContext,
                'is_impersonating' => $request->session()->has('impersonator_id') && $user?->isCustomer(),
                'is_admin_impersonating' => $request->session()->has('superadmin_impersonator_id') && $user?->isSuperAdmin(),
                'is_teacher_impersonating' => $request->session()->has('teacher_impersonator_id')
                    && $user?->isTeacher()
                    && (int) $request->session()->get('teacher_impersonator_id') === (int) $user->school_id,
            ],
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',

            // Flashed toasts. Resolved lazily so the value is read per
            // request rather than captured once. Controllers opt in with:
            //   ->with('toast', ['type' => 'success', 'message' => '...'])
            'flash' => [
                'toast' => fn () => $request->session()->get('toast'),
            ],
        ];
    }

    private function schoolContext(?User $user): ?array
    {
        if ($user === null || (! $user->isSchoolOwner() && ! $user->isTeacher())) {
            return null;
        }

        $owner = $user->schoolOwner();

        if ($owner === null) {
            return null;
        }

        $subscription = $user->activeSchoolSubscription();
        $trialSchool = QatTrial::school($user);
        $teacherCount = $user->isTeacher() ? 1 : SchoolTeacherSummary::for($user)['total'];

        return [
            'school_name' => $owner->school_name ?? $owner->name,
            'is_owner' => $user->isSchoolOwner(),
            'allow_teachers' => (bool) ($subscription?->allow_teachers ?? false),
            'allow_online_mcq_tests' => (bool) ($subscription?->allow_online_mcq_tests ?? false),
            'allow_mock_tests' => $user->canViewMockTests(),
            'mock_test_parent' => MockTestPlans::for($user)->only(),
            'allow_qat_tests' => $trialSchool !== null || (bool) ($subscription?->allow_qat_tests ?? false),
            'qat_trial' => $trialSchool ? QatTrial::summary($trialSchool) : null,
            'qat_only' => QatAccess::only($user),
            'max_teachers' => $user->isSchoolOwner() ? $subscription?->max_teachers : null,
            'teachers_used' => $teacherCount,
            'has_subscription' => $subscription !== null,
            'can_submit_questions' => $user->canSubmitQuestions(),
        ];
    }
}
