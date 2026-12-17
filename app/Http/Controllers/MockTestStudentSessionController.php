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

        return Inertia::render('student/tests', [
            'student_name' => $student->name,
            'can_attempt' => $student->owner->schoolAllowsMockTests(),
            'tests' => $student->assignedAttempts()
                ->select('id', 'context', 'question_count', 'submitted_at', 'created_at')
                ->orderByRaw('CASE WHEN submitted_at IS NULL THEN 0 ELSE 1 END')->latest()->orderByDesc('id')
                ->paginate(12)->through(fn ($attempt) => [
                    'url' => route('student.tests.show', $attempt, false),
                    'subject' => $attempt->context['subject'],
                    'chapter' => $attempt->context['chapter'],
                    'number' => $attempt->context['chapter_number'],
                    'questions' => $attempt->question_count,
                    'marks' => $attempt->context['total_marks'],
                    'submitted' => $attempt->submitted_at !== null,
                ]),
        ]);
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
