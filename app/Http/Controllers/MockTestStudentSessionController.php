<?php

namespace App\Http\Controllers;

use App\Http\Middleware\EnsureMockTestStudent;
use App\Models\MockTestStudent;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class MockTestStudentSessionController extends Controller
{
    public function create(): Response
    {
        Inertia::encryptHistory();

        return Inertia::render('student/login');
    }

    public function store(Request $request): RedirectResponse
    {
        $credentials = $request->validate([
            'username' => ['required', 'string', 'max:40'],
            'password' => ['required', 'string', 'max:64'],
        ]);
        $credentials['username'] = Str::lower(trim($credentials['username']));
        $guard = Auth::guard('student');

        if (strlen($credentials['password']) > 72 || str_contains($credentials['password'], "\0")
            || ! $guard->attemptWhen($credentials, fn (MockTestStudent $student) => $student->is_active && $student->owner?->isActive())) {
            throw ValidationException::withMessages(['username' => 'Check your username and password.']);
        }

        $request->session()->regenerateToken();
        $request->session()->put(EnsureMockTestStudent::PASSWORD_KEY, $guard->hashPasswordForCookie($guard->user()->getAuthPassword()));
        Inertia::clearHistory();

        return to_route('student.tests.index');
    }

    public function index(): Response
    {
        /** @var MockTestStudent $student */
        $student = Auth::guard('student')->user();
        Inertia::encryptHistory();

        return Inertia::render('student/tests', ['student_name' => $student->name]);
    }

    public function destroy(Request $request): RedirectResponse
    {
        Auth::guard('student')->logoutCurrentDevice();
        $request->session()->forget(EnsureMockTestStudent::PASSWORD_KEY);
        $request->session()->regenerate(true);
        Inertia::clearHistory();

        return to_route('student.login');
    }
}
