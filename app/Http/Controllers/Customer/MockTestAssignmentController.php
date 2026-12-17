<?php

namespace App\Http\Controllers\Customer;

use App\Http\Controllers\Controller;
use App\Models\MockTestAssignment;
use App\Models\MockTestAttempt;
use App\Models\MockTestStudent;
use App\Support\AppUserAccess;
use App\Support\MockTests\MockTestCatalog;
use App\Support\MockTests\MockTestPortals;
use App\Support\Questions\QuestionSubmissionCatalog;
use App\Support\Questions\SubjectMediumResolver;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class MockTestAssignmentController extends Controller
{
    public function __construct(
        private MockTestPortals $portals,
        private QuestionSubmissionCatalog $catalog,
        private MockTestCatalog $questions,
    ) {}

    /** @return array{string, ?string} Main label and optional Urdu translation. */
    private function names(?string $english, ?string $urdu, ?string $medium): array
    {
        $plain = static fn (?string $name) => trim(html_entity_decode(strip_tags((string) $name), ENT_QUOTES | ENT_HTML5, 'UTF-8'));
        $english = $plain($english);
        $urdu = $plain($urdu);

        if ($medium === 'Urdu' || $english === '') {
            return [$urdu !== '' ? $urdu : $english, null];
        }

        return [$english, $medium === 'Both' && $urdu !== '' && $urdu !== $english ? $urdu : null];
    }

    // Test creators without roster management access only receive section totals.
    private function recipients(int $ownerId, string $portal): Builder
    {
        return MockTestStudent::query()->where('owner_id', $ownerId)
            ->where('portal', $portal)->where('is_active', true)->whereNotNull('class_id');
    }

    public function create(Request $request): Response
    {
        $portal = $this->portals->resolve();
        $parent = $portal === 'parent';
        $child = $this->portals->child($portal);
        $actor = $request->user();
        $access = AppUserAccess::resolve($actor);
        $scopes = collect($this->catalog->scopes($access, activeOnly: true, withMedium: true));
        foreach ($scopes as $scope) {
            [$scope->subject] = $this->names($scope->subject, $scope->subject_ur, $scope->medium);
            unset($scope->subject_ur);
        }
        $students = $this->recipients($actor->schoolOwner()->id, $portal)
            ->whereIn('class_id', $scopes->pluck('class_id')->unique());
        $parameters = $this->portals->parameters($portal);

        return Inertia::render('customer/mock-tests/create', [
            'portal' => $portal,
            'portal_url' => route('customer.mock-tests.portal.show', ['portal' => $portal, 'child' => $child?->id], false),
            'chapters_url' => route('customer.mock-tests.tests.chapters', $parameters, false),
            'store_url' => route('customer.mock-tests.tests.store', $parameters, false),
            'token' => (string) Str::uuid(),
            'max_duration_minutes' => MockTestAttempt::MAX_DURATION_MINUTES,
            'scopes' => $scopes,
            'child_id' => $child?->id,
            'students' => $parent ? $students->orderBy('name')->get(['id', 'name', 'class_id']) : [],
            'sections' => $parent ? [] : $students->selectRaw('class_id, section, COUNT(*) AS total')
                ->groupBy('class_id', 'section')->orderBy('section')->get()->toBase(),
        ]);
    }

    private function selection(Request $request): array
    {
        $request->validate([
            'board' => ['required', 'integer', 'min:1'],
            'class_id' => ['required', 'integer', 'min:1'],
            'subject' => ['required', 'integer', 'min:1'],
        ]);
        $access = AppUserAccess::resolve($request->user());
        $board = $request->integer('board');
        $class = $request->integer('class_id');
        $subject = $request->integer('subject');
        abort_unless(AppUserAccess::allowsSubject($access, $board, $class, $subject), 404);

        return [$board, $class, $subject, $access];
    }

    public function chapters(Request $request): JsonResponse
    {
        $this->portals->resolve();
        [$board, $class, $subject, $access] = $this->selection($request);
        $chapters = $this->catalog->chapters($board, $class, $subject, $access);
        $counts = [];
        foreach ($this->questions->eligibleQuestions($chapters->pluck('id')->all(), $board, $class, $subject, $access) as $question) {
            $counts[$question->chapter_id] = ($counts[$question->chapter_id] ?? 0) + 1;
        }

        $medium = SubjectMediumResolver::resolve($board, $class, $subject);

        // Keep Generate Paper's group and chapter ordering without adding group or number labels.
        return response()->json($chapters->filter(fn ($chapter) => isset($counts[$chapter->id]))
            ->map(function ($chapter) use ($medium, $counts) {
                [$name, $urdu] = $this->names($chapter->name, $chapter->name_ur, $medium);

                return [
                    'id' => $chapter->id, 'name' => $name, 'name_ur' => $urdu, 'count' => $counts[$chapter->id],
                ];
            })->values());
    }

    public function store(Request $request): RedirectResponse
    {
        $portal = $this->portals->resolve();
        $parent = $portal === 'parent';
        [$board, $class, $subject, $access] = $this->selection($request);
        $data = $request->validate([
            'token' => ['required', 'uuid'],
            'chapter' => ['required', 'integer', 'min:1'],
            'student_id' => [$parent ? 'required' : 'prohibited', 'nullable', 'integer'],
            'section' => $parent ? ['prohibited'] : ['nullable', 'string', 'max:40'],
            'question_count' => ['required', 'integer', 'min:1'],
            'total_marks' => ['required', 'integer', 'min:1', 'max:2147483647'],
            'duration_minutes' => ['nullable', 'integer', 'min:1', 'max:'.MockTestAttempt::MAX_DURATION_MINUTES],
        ]);
        $chapter = $this->catalog->activeChapters()->where([
            'pattern_id' => $board, 'class_id' => $class, 'subject_id' => $subject,
        ])->with(['pattern:id,name', 'schoolClass:id,name', 'subject:id,name_eng,name_ur'])->findOrFail($data['chapter']);
        abort_unless(AppUserAccess::allowsChapter($access, $board, $class, $subject, $chapter->id), 404);

        $owner = $request->user()->schoolOwner();
        $section = $data['section'] ?? null;
        $students = $this->recipients($owner->id, $portal)->where('class_id', $class)
            ->when($parent, fn ($query) => $query->whereKey($data['student_id']))
            ->when($section !== null, fn ($query) => $query->where('section', $section));
        $count = (int) $data['question_count'];
        $questions = $this->questions->sample($chapter->id, $board, $class, $subject, $access, $count);
        $medium = SubjectMediumResolver::resolve($board, $class, $subject);
        [$subjectName] = $this->names($chapter->subject->name_eng, $chapter->subject->name_ur, $medium);
        $chapterNames = $this->names($chapter->name, $chapter->name_ur, $medium);
        $context = [
            'portal' => $portal, 'curriculum_id' => $board, 'class_id' => $class, 'subject_id' => $subject,
            'chapter_id' => $chapter->id, 'curriculum' => $chapter->pattern->name,
            'class' => $chapter->schoolClass->name, 'subject' => $subjectName,
            'chapter' => implode(' / ', array_filter($chapterNames)), 'chapter_ur' => $chapter->name_ur,
            'chapter_number' => $chapter->chapter_number, 'section' => $section, 'total_marks' => (int) $data['total_marks'],
            'duration_minutes' => isset($data['duration_minutes']) ? (int) $data['duration_minutes'] : null,
        ];
        $assigned = DB::transaction(function () use ($students, $request, $data, $owner, $questions, $context, $count, $parent) {
            $recipients = $students->orderBy('id')->lockForUpdate()->get(['id', 'name', 'parent_whatsapp']);
            if ($recipients->isEmpty()) {
                throw ValidationException::withMessages([
                    $parent ? 'student_id' : 'section' => 'No active students match this selection. Refresh and try again.',
                ]);
            }

            $assignment = MockTestAssignment::firstOrCreate(
                ['user_id' => $request->user()->id, 'start_token' => $data['token']],
                ['owner_id' => $owner->id, 'questions' => $questions],
            );
            if (! $assignment->wasRecentlyCreated) {
                return 0;
            }

            // Keep the snapshot once. Each recipient only owns their own answers and score.
            $now = now();
            foreach ($recipients->chunk(50) as $batch) {
                $rows = [];
                foreach ($batch as $student) {
                    $attempt = new MockTestAttempt;
                    $attempt->forceFill([
                        'id' => (string) Str::uuid(), 'start_token' => (string) Str::uuid(),
                        'assignment_id' => $assignment->id, 'student_id' => $student->id,
                        'user_id' => $assignment->user_id, 'chapter_id' => $context['chapter_id'],
                        'student_name' => $student->name, 'school_name' => $owner->school_name,
                        'parent_whatsapp' => $student->parent_whatsapp, 'mode' => 'assigned',
                        'context' => $context + ['student_id' => $student->id],
                        'questions' => [], 'question_count' => $count, 'answers' => [],
                        'created_at' => $now, 'updated_at' => $now,
                    ]);
                    $rows[] = $attempt->getAttributes();
                }
                MockTestAttempt::insert($rows);
            }

            return $recipients->count();
        });

        return to_route('customer.mock-tests.portal.show', [
            'portal' => $portal, 'tab' => 'tests', 'child' => $parent ? $data['student_id'] : null,
        ])->with('toast', [
            'type' => 'success',
            'message' => $assigned ? "Test assigned to {$assigned} ".Str::plural('student', $assigned).'.' : 'Test already assigned.',
        ]);
    }
}
