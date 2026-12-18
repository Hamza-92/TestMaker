<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class EnsureMockTestStudent
{
    public const PASSWORD_KEY = 'mock_test_student_password';

    public function handle(Request $request, Closure $next): Response
    {
        $guard = Auth::guard('student');
        $student = $guard->user();
        $session = $request->session();

        if ($student?->is_active && $student->owner?->isActive()
            && hash_equals($guard->hashPasswordForCookie($student->getAuthPassword()), (string) $session->get(self::PASSWORD_KEY))) {
            $response = $next($request);
            $response->headers->set('Cache-Control', 'private, no-store');

            return $response;
        }

        $guard->logoutCurrentDevice();
        $session->forget(self::PASSWORD_KEY);

        return redirect()->route('student.login');
    }
}
