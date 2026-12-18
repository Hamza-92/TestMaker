<?php

namespace App\Http\Controllers;

use App\Http\Middleware\EnsureMockTestStudent;
use App\Models\MockTestAttempt;
use App\Models\MockTestStudent;
use App\Support\MockTests\MockTestPlans;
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

    public function index(Request $request): Response
    {
        /** @var MockTestStudent $student */
        $student = Auth::guard('student')->user();
        Inertia::encryptHistory();

        $assigned = $student->assignedAttempts();
        // Returning to the dashboard also covers a missed pagehide request.
        MockTestAttempt::finishPending((clone $assigned)->whereNotNull('context->started_at')->getQuery());
        $counts = (clone $assigned)->toBase()->selectRaw('COUNT(*) as total, COUNT(submitted_at) as submitted')->first();
        $status = match ($request->query('status')) {
            'pending' => 'pending',
            'submitted' => 'submitted',
            default => 'all',
        };
        if ($status === 'pending') {
            $assigned->whereNull('submitted_at');
        } elseif ($status === 'submitted') {
            $assigned->whereNotNull('submitted_at');
        }

        return Inertia::render('student/tests', [
            'student_name' => $student->name,
            'class_name' => $student->schoolClass?->name,
            'section' => $student->section,
            'status' => $status,
            'counts' => [
                'all' => (int) $counts->total,
                'pending' => $counts->total - $counts->submitted,
                'submitted' => (int) $counts->submitted,
            ],
            'submitted_test' => $request->session()->get('submitted_test'),
            'can_attempt' => $student->owner->schoolAllowsMockTests($student->portal),
            'tests' => $assigned
                ->select('id', 'context', 'question_count', 'submitted_at', 'created_at')
                ->orderByRaw('CASE WHEN submitted_at IS NULL THEN 0 ELSE 1 END')
                ->orderByDesc('submitted_at')->latest('updated_at')->orderByDesc('id')
                ->paginate(12)->appends(['status' => $status])->through(fn ($attempt) => [
                    'url' => route('student.tests.start', $attempt, false),
                    'subject' => $attempt->context['subject'],
                    'chapter' => $attempt->context['chapter'],
                    'number' => $attempt->context['chapter_number'],
                    'questions' => $attempt->question_count,
                    'marks' => $attempt->context['total_marks'],
                    'duration_minutes' => $attempt->context['duration_minutes'] ?? null,
                    'resume_seconds' => $attempt->context['resume_seconds'] ?? null,
                    'in_scope' => ! $attempt->submitted_at && $student->owner->schoolAllowsMockTests($student->portal)
                        && $attempt->withinScope(MockTestPlans::for($student->owner)->access($student->portal)),
                    'can_resume' => ! $attempt->submitted_at && isset($attempt->context['previous_attempt_id']),
                    'assigned_at' => $attempt->created_at->toISOString(),
                    'submitted_at' => $attempt->submitted_at?->toISOString(),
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
