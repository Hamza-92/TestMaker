<?php

namespace App\Http\Controllers\Customer;

use App\Enums\TeacherPermission;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class MockTestPortalController extends Controller
{
    public function index(Request $request): RedirectResponse|Response
    {
        $selection = $request->only(['curriculum', 'class', 'subject', 'chapter']);
        if ($selection !== []) {
            return to_route('customer.mock-tests.tests.index', $selection);
        }

        $portal = $this->portalFor($request->user());

        return Inertia::render('customer/mock-tests/portal', [
            'view' => 'home',
            'portal' => $portal,
            'portal_url' => route('customer.mock-tests.portal.show', $portal, false),
        ]);
    }

    public function show(Request $request, string $portal): Response
    {
        $user = $request->user();
        abort_unless($portal === $this->portalFor($user), 403);

        return Inertia::render('customer/mock-tests/portal', [
            'view' => 'portal',
            'portal' => $portal,
            'home_url' => route('customer.mock-tests.index', absolute: false),
            'students_url' => $user->isSchoolOwner() || $user->hasTeacherPermission(TeacherPermission::ManageMockTestStudents->value)
                ? route('customer.mock-tests.students.index', absolute: false)
                : null,
            'tests_url' => $user->isSchoolOwner() || $user->hasTeacherPermission(TeacherPermission::UseMockTests->value)
                ? route('customer.mock-tests.tests.index', absolute: false)
                : null,
        ]);
    }

    private function portalFor(User $user): string
    {
        return $user->schoolOwner()?->isMockTestParent() ? 'parent' : 'school';
    }
}
