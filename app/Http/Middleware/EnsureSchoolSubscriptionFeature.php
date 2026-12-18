<?php

namespace App\Http\Middleware;

use App\Support\Qat\QatTrial;
use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

class EnsureSchoolSubscriptionFeature
{
    public function handle(Request $request, Closure $next, string ...$features): Response
    {
        $user = $request->user();

        if (! $user || (! $user->isSchoolOwner() && ! $user->isTeacher())) {
            abort(403);
        }

        $subscription = $user->activeSchoolSubscription();

        foreach ($features as $feature) {
            if ($feature === 'allow_qat_tests' && QatTrial::school($user) !== null) {
                return $next($request);
            }

            if ($feature === 'allow_mock_tests') {
                if ($user->schoolAllowsMockTests() || ($request->routeIs('customer.mock-tests.index', 'customer.mock-tests.portal.show') && $user->canViewMockTests())) {
                    return $next($request);
                }

                continue;
            }

            if ($subscription && (bool) data_get($subscription, $feature)) {
                return $next($request);
            }
        }

        $message = match (true) {
            in_array('allow_mock_tests', $features, true) => $user->isMockTestParent()
                ? 'Your account needs an active subscription with Mock Tests. Contact TestMaker to ask about access.'
                : 'Your school needs an active subscription with Mock Tests. Contact TestMaker to ask about access.',
            in_array('allow_qat_tests', $features, true) => 'Your current school subscription does not include QAT tests. Contact TestMaker to ask about access.',
            default => 'Your current school subscription does not include online MCQ tests. Contact TestMaker to ask about access.',
        };

        if ($request->expectsJson() && in_array('allow_mock_tests', $features, true)) {
            return response()->json(['message' => $message], 403);
        }

        return Inertia::render('customer/blocked', [
            'title' => 'Feature unavailable',
            'heading' => 'This feature is not in your plan',
            'message' => $message,
            'contactSupport' => true,
            'primary' => [
                'href' => $user->isMockTestParent() ? '/customer/profile' : '/dashboard',
                'label' => $user->isMockTestParent() ? 'Go to Profile' : 'Back to Dashboard',
            ],
        ])->toResponse($request)->setStatusCode(403);
    }
}
