<?php

namespace App\Http\Controllers\Customer;

use App\Http\Controllers\Controller;
use App\Models\MockTestAttempt;
use App\Models\Question;
use App\Models\User;
use App\Support\AppUserAccess;
use App\Support\MockTests\MockTestCatalog;
use App\Support\MockTests\MockTestPlans;
use App\Support\MockTests\MockTestPortals;
use App\Support\Questions\QuestionSubmissionCatalog;
use App\Support\SubscriptionAccess;
use App\Support\TeacherAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class MockTestAttemptController extends Controller
{
    public function __construct(private MockTestCatalog $mockTests, private MockTestPortals $portals) {}

    public function store(Request $request, int $chapter, QuestionSubmissionCatalog $catalog): RedirectResponse
    {
        $user = $request->user();
        $access = $this->portals->access();
        $chapter = $catalog->activeChapters()
            ->with(['pattern:id,name', 'schoolClass:id,name', 'subject:id,name_eng'])
            ->findOrFail($chapter);
        $curriculum = (int) $chapter->pattern_id;
        $class = (int) $chapter->class_id;
        $subject = (int) $chapter->subject_id;
        $portal = $this->portals->resolve();
        $child = $this->portals->child($portal);
        abort_if($child && (int) $child->class_id !== $class, 404);

        abort_unless(
            AppUserAccess::allowsSubject($access, $curriculum, $class, $subject)
            && AppUserAccess::allowsChapter($access, $curriculum, $class, $subject, $chapter->id),
            404,
        );

        $data = $request->validate([
            'start_token' => ['required', 'uuid'],
            'student_name' => ['required', 'string', 'max:255'],
            'school_name' => ['nullable', 'string', 'max:255'],
            'parent_whatsapp' => ['nullable', 'string', 'max:32'],
            'question_source' => ['nullable', Rule::in(Question::sourceValues())],
            'question_count' => ['required', 'integer', 'min:1'],
            'mode' => ['required', Rule::in(['timed', 'practice'])],
            'duration_minutes' => ['exclude_unless:mode,timed', 'required', 'integer', 'min:1', 'max:'.MockTestAttempt::MAX_DURATION_MINUTES],
        ]);

        $startKey = [
            'user_id' => $user->id,
            'start_token' => $data['start_token'],
        ];
        $attempt = MockTestAttempt::query()->where($startKey)->first();
        if ($attempt !== null) {
            $this->checkStart($attempt, $chapter->id, $portal, $child?->id);

            return redirect()->route('customer.mock-tests.attempts.show', $attempt);
        }

        $questionCount = (int) $data['question_count'];
        $source = $data['question_source'] ?? null;
        $questions = $this->mockTests->sample($chapter->id, $curriculum, $class, $subject, $access, $questionCount, $source);

        $attempt = MockTestAttempt::query()->firstOrCreate($startKey, [
            'chapter_id' => $chapter->id,
            'student_name' => $child?->name ?? $data['student_name'],
            'school_name' => $data['school_name'] ?? null,
            'parent_whatsapp' => $data['parent_whatsapp'] ?? null,
            'mode' => $data['mode'],
            'question_source' => $source,
            'context' => [
                'portal' => $portal,
                'student_id' => $child?->id,
                'curriculum_id' => $curriculum,
                'class_id' => $class,
                'subject_id' => $subject,
                'chapter_id' => $chapter->id,
                'curriculum' => $chapter->pattern->name,
                'class' => $chapter->schoolClass->name,
                'subject' => $chapter->subject->name_eng,
                'chapter' => $chapter->name,
                'chapter_ur' => $chapter->name_ur,
                'chapter_number' => $chapter->chapter_number,
            ],
            'questions' => $questions,
            'answers' => [],
            'expires_at' => $data['mode'] === 'timed' ? now()->addMinutes((int) $data['duration_minutes']) : null,
        ]);
        $this->checkStart($attempt, $chapter->id, $portal, $child?->id);

        return redirect()->route('customer.mock-tests.attempts.show', $attempt);
    }

    private function checkStart(MockTestAttempt $attempt, int $chapterId, string $portal, ?int $childId): void
    {
        abort_unless($attempt->chapter_id === $chapterId
            && ($attempt->context['portal'] ?? $this->portals->primary()) === $portal
            && ($attempt->context['student_id'] ?? null) === $childId, 404);
    }

    public function show(Request $request, string $attempt): Response|RedirectResponse
    {
        return $this->open($request, $attempt, false);
    }

    public function start(Request $request, string $attempt): Response|RedirectResponse
    {
        return $this->open($request, $attempt, true);
    }

    private function open(Request $request, string $attempt, bool $starting): Response|RedirectResponse
    {
        $student = $request->routeIs('student.*');
        $canStartMockTests = $student || $request->user()->schoolAllowsMockTests();
        $attempt = DB::transaction(function () use ($request, $attempt, $canStartMockTests, $starting) {
            $record = $this->lockedAttempt($request, $attempt);
            abort_unless($canStartMockTests || $record->submitted_at !== null, 403, 'Your school needs an active subscription with Mock Tests.');

            if ($starting && ! $record->submitted_at && ! isset($record->context['started_at'])) {
                $start = now();
                $seconds = $record->context['resume_seconds'] ?? (($record->context['duration_minutes'] ?? 0) * 60);
                $record->update([
                    'context' => $record->context + ['started_at' => $start->toISOString()],
                    'expires_at' => $seconds ? $start->copy()->addSeconds($seconds) : null,
                ]);
            } elseif ($record->expires_at?->lte(now()) || ($record->assignment_id && isset($record->context['started_at']))) {
                // Only the first confirmed start may render the assigned questions.
                $record->finish();
            }

            return $record;
        });

        Inertia::encryptHistory();

        if ($student && $attempt->submitted_at) {
            return to_route('student.tests.index')->with('submitted_test', $attempt->context['subject']);
        }
        if ($student && ! $starting) {
            return to_route('student.tests.index');
        }

        $details = [
            'student_name' => $attempt->student_name,
            'context' => $student ? Arr::except($attempt->context, ['previous_attempt_id', 'approved_by']) : $attempt->context,
            'mode' => $attempt->mode,
            'question_count' => $attempt->question_count ?? count($attempt->questions),
        ];

        if ($attempt->submitted_at !== null) {
            $portal = $attempt->context['portal'] ?? $this->portals->primary();
            $childId = $portal === 'parent' ? ($attempt->context['student_id'] ?? null) : null;
            // A saved result can outlive its student login.
            if ($childId && ! $this->portals->students($portal)->whereKey($childId)->exists()) {
                $childId = null;
            }

            return Inertia::render('customer/mock-tests/complete', [
                'attempt' => $details + [
                    'school_name' => $attempt->school_name,
                    'parent_whatsapp' => ! $attempt->assignment_id || $this->portals->canManage()
                        ? $attempt->parent_whatsapp : null,
                    'submitted_at' => $attempt->submitted_at->toISOString(),
                    'answered_count' => count($attempt->answers),
                    'score' => $attempt->score,
                    'marks' => $attempt->marks(),
                    'total_marks' => $attempt->context['total_marks'] ?? $details['question_count'],
                    'timed_out' => $attempt->timed_out,
                ],
                'review' => $this->answerReview($attempt),
                'previous_result_url' => $attempt->previousResultUrl(),
                'can_start_mock_tests' => $request->user()->schoolAllowsMockTests($portal),
                'portal_url' => route('customer.mock-tests.portal.show', [
                    'portal' => $portal,
                    'tab' => 'tests',
                    'child' => $request->boolean('all_children') ? null : $childId,
                    'test' => $attempt->assignment_id ?? $attempt->id,
                    'page' => $request->integer('page') ?: null,
                    'students_page' => $request->integer('students_page') ?: null,
                    'results_page' => $request->integer('results_page') ?: null,
                ] + $this->portals->resultFilters(), false),
            ]);
        }

        return Inertia::render($student ? 'student/attempt' : 'customer/mock-tests/attempt', [
            'attempt' => $details + [
                'answers' => (object) $attempt->answers,
                // Resuming an assignment changes its deadline, not its original time budget.
                'duration_seconds' => $attempt->expires_at === null ? null
                    : (isset($attempt->context['duration_minutes'])
                        ? $attempt->context['duration_minutes'] * 60
                        : $attempt->expires_at->getTimestamp() - $attempt->created_at->getTimestamp()),
                'remaining_seconds' => $attempt->expires_at === null
                    ? null
                    : max(0, (int) ceil(now()->diffInSeconds($attempt->expires_at, false))),
            ],
            'questions' => array_column($attempt->questionSet(), 'payload'),
            'attempt_url' => route($student ? 'student.tests.show' : 'customer.mock-tests.attempts.show', $attempt, false),
        ]);
    }

    public function reattempt(Request $request, string $attempt): RedirectResponse
    {
        DB::transaction(function () use ($request, $attempt) {
            $previous = $this->lockedAttempt($request, $attempt);
            abort_unless($previous->assignment_id && $previous->student_id && $previous->submitted_at, 404);
            $previous->student()->where('owner_id', $request->user()->schoolOwner()->id)
                ->where('portal', $previous->context['portal'])->where('is_active', true)->lockForUpdate()->firstOrFail();

            $seconds = $previous->secondsLeftAtSubmission();
            abort_if($seconds === 0, 422, 'This test has no time left.');

            // A distinct URL prevents a delayed close request from submitting the new visit.
            $next = $previous->replicate(['score', 'expires_at', 'submitted_at', 'timed_out', 'start_token']);
            $next->id = (string) Str::uuid();
            $next->start_token = (string) Str::uuid();
            $next->created_at = $previous->created_at;
            $next->context = array_merge(Arr::except($previous->context, ['started_at']), [
                'previous_attempt_id' => $previous->id,
                'attempt_number' => ($previous->context['attempt_number'] ?? 1) + 1,
                'approved_by' => $request->user()->id,
                'resume_seconds' => $seconds,
            ]);

            // Only the latest visit owns the login. The earlier result retains its
            // assignment, student snapshot, answers, and original submission date.
            $previous->student_id = null;
            $previous->context = $previous->context + ['superseded_by' => $next->id];
            $previous->save();
            $next->save();
        });

        return back()->with('toast', ['type' => 'success', 'message' => 'The student can resume this test once.']);
    }

    public function answer(Request $request, string $attempt, int $number): JsonResponse
    {
        return DB::transaction(function () use ($request, $attempt, $number) {
            $record = $this->lockedAttempt($request, $attempt);
            if ($record->expires_at?->lte(now())) {
                $record->finish();
            }
            if ($record->submitted_at !== null) {
                return response()->json(['finished' => true]);
            }

            $question = $record->questionSet()[$number - 1] ?? null;
            abort_unless($question, 404);
            $data = $request->validate([
                'option_key' => ['present', 'nullable', 'string', Rule::in(array_column($question['payload']['options'], 'key'))],
            ]);

            $answers = $record->answers;
            if ($data['option_key'] === null) {
                unset($answers[$number]);
            } else {
                $answers[$number] = $data['option_key'];
            }
            $record->update(['answers' => $answers]);

            return response()->json(['finished' => false, 'answers' => (object) $answers]);
        });
    }

    public function submit(Request $request, string $attempt): JsonResponse
    {
        DB::transaction(function () use ($request, $attempt): void {
            $record = $this->lockedAttempt($request, $attempt);
            $record->finish();
        });

        return response()->json(['finished' => true]);
    }

    private function answerReview(MockTestAttempt $attempt): array
    {
        $answers = $attempt->answers;
        $questions = $attempt->questionSet();

        return array_map(function (array $question, int $index) use ($answers): array {
            $number = $index + 1;
            $payload = $question['payload'];
            $options = collect($payload['options'])->keyBy('key');
            $marked = $answers[$number] ?? null;
            $correct = $question['correct_option_key'];

            return [
                'number' => $number,
                'prompt_en' => $payload['prompt_en'],
                'prompt_ur' => $payload['prompt_ur'],
                'status' => $marked === null ? 'skipped' : ($marked === $correct ? 'correct' : 'incorrect'),
                'correct' => $options->get($correct),
                'selected' => $marked === null ? null : $options->get($marked),
            ];
        }, $questions, array_keys($questions));
    }

    private function lockedAttempt(Request $request, string $attempt): MockTestAttempt
    {
        if ($request->routeIs('student.*')) {
            $student = $request->user('student');
            $record = $student->assignedAttempts()->whereKey($attempt)->lockForUpdate()->firstOrFail();
            abort_unless($record->submitted_at || ($student->owner->schoolAllowsMockTests($student->portal)
                && $record->withinScope(MockTestPlans::for($student->owner)->access($student->portal))), 403);
            if ($request->routeIs('student.tests.answer', 'student.tests.submit')) {
                abort_unless($record->submitted_at || isset($record->context['started_at']), 409);
            }

            return $record;
        }

        $user = $request->user();
        $record = MockTestAttempt::query()->visibleTo($user)->whereKey($attempt)->lockForUpdate()->firstOrFail();
        // Only the assigned student may see an open test, answer or submit it.
        abort_if($record->assignment_id && (! $record->submitted_at
            || (! $request->isMethod('GET') && ! $request->routeIs('customer.mock-tests.attempts.reattempt'))), 404);
        $portal = $record->context['portal'] ?? $this->portals->primary();
        if (! $record->submitted_at || ! $request->isMethod('GET')) {
            $this->portals->resolve($portal);
            abort_unless($record->withinScope($this->portals->access($portal)), 403);
        }
        abort_if($user->isTeacher() && $portal !== 'school', 403);
        if ($user->isTeacher()) {
            $access = $this->teacherAttemptAccess($user, $record);
            abort_unless($record->withinScope($access), 404);
        }

        return $record;
    }

    private function teacherAttemptAccess(User $teacher, MockTestAttempt $attempt): array
    {
        if ($teacher->schoolAllowsMockTests('school')) {
            return $this->portals->access('school');
        }
        if ($attempt->submitted_at === null || $teacher->activeSchoolSubscription() !== null) {
            return AppUserAccess::resolve($teacher);
        }

        // Preserve the school ceiling for completed results after a plan is marked expired.
        $subscription = $teacher->schoolOwner()?->subscriptions()->where('mock_only', false)
            ->where('started_at', '<=', now())
            ->latest('started_at')->orderByDesc('id')->first();
        $maps = SubscriptionAccess::buildMaps();
        $scope = TeacherAccess::effectiveScope($teacher, $subscription, $maps);

        return ['scope' => $scope, 'ids' => SubscriptionAccess::summaryIds($scope, $maps)];
    }
}
