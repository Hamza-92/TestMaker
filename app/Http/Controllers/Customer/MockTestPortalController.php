<?php

namespace App\Http\Controllers\Customer;

use App\Http\Controllers\Controller;
use App\Models\MockTestAttempt;
use App\Models\MockTestStudent;
use App\Models\SchoolClass;
use App\Support\MockTests\MockTestPlans;
use App\Support\MockTests\MockTestPortals;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class MockTestPortalController extends Controller
{
    public function __construct(private MockTestPortals $portals) {}

    public function index(Request $request): RedirectResponse|Response
    {
        $selection = $request->only(['curriculum', 'class', 'subject', 'chapter']);
        if ($selection !== []) {
            return to_route('customer.mock-tests.tests.index', $selection);
        }

        $archived = MockTestPlans::for($request->user())->archives();
        $available = array_merge($this->portals->available(), $archived);
        abort_if(empty($available), 403);

        return Inertia::render('customer/mock-tests/portal', [
            'view' => 'home',
            'archived' => $archived,
            'portal_urls' => collect($available)->mapWithKeys(fn ($portal) => [
                $portal => route('customer.mock-tests.portal.show', $portal, false),
            ]),
        ]);
    }

    public function show(Request $request, string $portal): Response
    {
        $actor = $request->user();
        $archived = in_array($portal, MockTestPlans::for($actor)->archives(), true);
        if (! $archived) {
            $this->portals->resolve($portal);
        }
        $parent = $portal === 'parent';
        $manage = ! $archived && $this->portals->canManage();
        $test = $this->portals->canTest();
        $child = $this->portals->child($portal, false);
        $parameters = $this->portals->parameters($portal);
        if ($child) {
            $parameters['child'] = $child->id;
        }

        $tab = match (true) {
            ! $test => 'students',
            $request->query('tab') === 'pending' && $parent => 'pending',
            $parent || ! $manage || in_array($request->query('tab'), ['tests', 'results'], true) => 'tests',
            default => 'students',
        };

        if ($request->has('test')) {
            abort_unless($test, 403);

            return $this->testDetails($request, $portal, $child?->id, $tab);
        }

        $roster = $manage ? $this->portals->students($portal) : null;
        $attempts = $test && $tab !== 'students' ? $this->attempts($request, $portal, $child?->id) : null;
        $filters = [
            'q' => mb_substr(trim($request->string('q')), 0, 100),
            'class_id' => $request->integer('class_id') ?: null,
            'section' => mb_substr(trim($request->string('section')), 0, 40),
        ];

        $props = [
            'view' => 'portal',
            'archived' => $archived,
            'portal' => $portal,
            'portal_url' => route('customer.mock-tests.portal.show', $portal, false),
            'home_url' => route('customer.mock-tests.index', absolute: false),
            'school_name' => $parent ? null : $actor->schoolOwner()->school_name,
            'students_url' => $manage ? route('customer.mock-tests.students.index', absolute: false) : null,
            'tests_url' => ! $archived && $test && (! $child || ($child->is_active && $child->class_id))
                ? route('customer.mock-tests.tests.create', $parameters, false) : null,
            'child_id' => $child?->id,
            'tab' => $tab,
            'filters' => $filters,
            // Live roster searches only request the filtered page and filters.
            'student_count' => fn () => $roster?->count(),
            'student_limit' => $manage ? MockTestPlans::for($actor)->limit($portal) : null,
            'seats_used' => fn () => $manage && MockTestPlans::for($actor)->limit($portal) !== null
                ? MockTestStudent::where('owner_id', $actor->schoolOwner()->id)->where('portal', $portal)->count() : null,
            'stats' => fn () => $test
                ? $this->stats($attempts ?? $this->attempts($request, $portal, $child?->id))
                : null,
        ];

        if ($roster) {
            $props['classes'] = function () use ($portal) {
                $classIds = $this->portals->access($portal)['ids']['class_access'];

                return SchoolClass::query()->where('status', 1)
                    ->when($classIds !== null, fn (Builder $query) => $query->whereIn('id', $classIds))
                    ->ordered()->get(['id', 'name']);
            };
            if ($parent || $tab === 'students') {
                $filtered = clone $roster;
                if (! $parent) {
                    $props['sections'] = fn () => (clone $roster)->distinct()->orderBy('section')->pluck('section');
                    $filtered->when($filters['class_id'], fn ($query, $id) => $query->where('class_id', $id))
                        ->when($filters['section'] !== '', fn ($query) => $query->where('section', $filters['section']))
                        ->when($filters['q'] !== '', function ($query) use ($filters) {
                            $term = '%'.$filters['q'].'%';
                            $query->where(fn ($q) => $q->where('name', 'like', $term)
                                ->orWhere('username', 'like', $term)->orWhere('roll_number', 'like', $term));
                        });
                }

                $props['students'] = $filtered->select('id', 'class_id', 'name', 'username', 'section', 'roll_number', 'is_active', 'parent_whatsapp')
                    ->with('schoolClass:id,name')->orderBy('name')->orderBy('id')
                    ->paginate(24, pageName: 'students_page')->withQueryString();
            }
        }

        if ($attempts) {
            $props['history'] = $this->tests($attempts)
                ->when($tab === 'pending', fn ($query) => $query->whereColumn('completed', '<', 'students'))
                ->latest()->orderByDesc('id')->paginate(12)->withQueryString()
                ->through(fn (MockTestAttempt $row) => $this->summary($row, $parent));
        }

        return Inertia::render('customer/mock-tests/portal', $props);
    }

    // Count only visible recipients. A standalone practice attempt is its own one-student test.
    private function tests(Builder $attempts): Builder
    {
        $groups = (clone $attempts)
            ->selectRaw('MIN(id) as sample_id, COUNT(*) as students, COUNT(submitted_at) as completed')
            ->selectRaw('AVG(CASE WHEN submitted_at IS NOT NULL THEN score END) as average_correct')
            ->groupByRaw('COALESCE(assignment_id, id)');

        return MockTestAttempt::query()
            ->joinSub($groups, 'progress', 'progress.sample_id', '=', 'mock_test_attempts.id')
            ->select('id', 'assignment_id', 'student_name', 'context', 'created_at', 'students', 'completed', 'average_correct')
            ->selectRaw($this->questionCount().' as question_count');
    }

    private function summary(MockTestAttempt $row, bool $parent): array
    {
        return [
            'id' => $row->assignment_id ?? $row->id,
            'assigned' => (bool) $row->assignment_id,
            'group' => [
                'section' => $row->context['section'] ?? null,
                'students' => (int) $row->students,
                'completed' => (int) $row->completed,
            ],
            'student' => $parent || ! $row->assignment_id ? $row->student_name : null,
            'subject' => $row->context['subject'],
            'chapter' => $row->context['chapter_number'] ?? $row->context['chapter'],
            'class' => $row->context['class'],
            'date' => $row->created_at->toISOString(),
            'total' => $row->context['total_marks'] ?? (int) $row->question_count,
            'duration_minutes' => $row->context['duration_minutes'] ?? null,
            'question_count' => (int) $row->question_count,
        ];
    }

    private function testDetails(Request $request, string $portal, ?int $childId, string $tab): Response
    {
        $id = $request->query('test');
        abort_unless(is_string($id) && Str::isUuid($id), 404);
        $attempts = $this->attempts($request, $portal, $childId)
            ->where(fn ($query) => $query->where('assignment_id', $id)
                ->orWhere(fn ($single) => $single->whereNull('assignment_id')->whereKey($id)));
        $row = $this->tests($attempts)->firstOrFail();
        $classTest = $portal === 'school' && $row->students > 1;
        $filters = $classTest ? $this->portals->resultFilters() : [];
        $sections = [];
        $roster = $classTest && $this->portals->canManage();
        if ($roster) {
            // Keep historical submissions even if the student has since left the class.
            $students = $this->portals->students($portal)->where('class_id', $row->context['class_id'])
                ->select('id as roster_id', 'section', 'roll_number');
            $attempts->leftJoinSub($students, 'roster', 'roster.roster_id', '=', 'mock_test_attempts.student_id');
            $sections = (clone $attempts)->whereNotNull('section')->distinct()->orderBy('section')->pluck('section');
        }
        if (isset($filters['search'])) {
            $term = '%'.$filters['search'].'%';
            $attempts->where(fn ($query) => $query->where('student_name', 'like', $term)
                ->when($roster, fn ($query) => $query->orWhere('roll_number', 'like', $term)));
        }
        if (isset($filters['section'])) {
            $attempts->where('section', $filters['section']);
        }
        if (($filters['status'] ?? '') === 'submitted') {
            $attempts->whereNotNull('submitted_at');
        } elseif (isset($filters['status'])) {
            $attempts->whereNull('submitted_at');
        }
        $back = [
            'portal' => $portal, 'tab' => $tab === 'pending' ? 'pending' : 'tests', 'child' => $childId,
            'students_page' => $request->integer('students_page') ?: null,
            'page' => $request->integer('page') ?: null,
        ];

        return Inertia::render('customer/mock-tests/portal', [
            'view' => 'test',
            'portal' => $portal,
            'portal_url' => route('customer.mock-tests.portal.show', $back, false),
            'test' => $this->summary($row, $portal === 'parent'),
            'average' => $row->average_correct === null ? null : (int) round($row->average_correct * 100 / max(1, $row->question_count)),
            'filters' => $filters,
            'sections' => $sections,
            'can_search_roll' => $roster,
            'results' => $attempts->select('id', 'student_id', 'student_name', 'assignment_id', 'context', 'score', 'submitted_at', 'expires_at')
                ->withExists(['student as active_login' => fn ($query) => $query
                    ->where('owner_id', $request->user()->schoolOwner()->id)->where('portal', $portal)->where('is_active', true)])
                ->when($roster, fn ($query) => $query->addSelect('section', 'roll_number'))
                ->when(! $classTest, fn ($query) => $query->addSelect('answers'))
                ->selectRaw($this->questionCount().' as question_count')
                ->orderBy('student_name')->orderBy('id')->paginate(24, pageName: 'results_page')->withQueryString()
                ->through(fn (MockTestAttempt $attempt) => [
                    'id' => $attempt->id,
                    'student' => $attempt->student_name,
                    'attempt_number' => $attempt->context['attempt_number'] ?? 1,
                    'previous_result_url' => $attempt->previousResultUrl(),
                    'resume_seconds' => $attempt->secondsLeftAtSubmission(),
                    'reattempt_url' => $request->user()->schoolAllowsMockTests($portal) && $attempt->assignment_id && $attempt->withinScope($this->portals->access($portal)) && $attempt->submitted_at && $attempt->active_login && $attempt->secondsLeftAtSubmission() !== 0
                        ? route('customer.mock-tests.attempts.reattempt', $attempt, false) : null,
                    'section' => $attempt->section ?? null,
                    'roll_number' => $attempt->roll_number ?? null,
                    'correct' => ! $classTest && $attempt->submitted_at ? $attempt->score : null,
                    'answered' => ! $classTest && $attempt->submitted_at ? count($attempt->answers) : null,
                    'score' => $attempt->marks(),
                    'percentage' => $attempt->score === null ? null : (int) round($attempt->score * 100 / max(1, $attempt->question_count)),
                    'submitted_at' => $attempt->submitted_at?->toISOString(),
                    'expired' => ! $attempt->submitted_at && $attempt->expires_at?->isPast(),
                    'url' => $attempt->assignment_id && ! $attempt->submitted_at
                        ? null : route('customer.mock-tests.attempts.show', [
                            'attempt' => $attempt,
                            'all_children' => $portal === 'parent' && ! $childId ? 1 : null,
                            'page' => $back['page'],
                            'students_page' => $back['students_page'],
                            'results_page' => $request->integer('results_page') ?: null,
                        ] + $filters, false),
                ]),
        ]);
    }

    private function attempts(Request $request, string $portal, ?int $childId): Builder
    {
        $user = $request->user();
        $attempts = MockTestAttempt::query()->visibleTo($user)
            ->whereNull('context->superseded_by')
            ->where(function ($query) use ($portal) {
                $query->where('context->portal', $portal);
                if ($portal === (request()->user()->schoolOwner()->isMockTestParent() ? 'parent' : 'school')) {
                    // Practice attempts created before portals belong to the original account.
                    $query->orWhereNull('context->portal');
                }
            })
            ->when($childId, fn ($query) => $query->where('context->student_id', $childId));

        if ($user->isTeacher()) {
            $access = $this->portals->access($portal);
            $allowed = (clone $attempts)->get(['id', 'context'])
                ->filter(fn ($attempt) => $attempt->withinScope($access))->modelKeys();
            $attempts->whereKey($allowed);
        }

        if (! $user->schoolAllowsMockTests($portal)) {
            $attempts->whereNotNull('submitted_at');
        }
        MockTestAttempt::finishExpiredAssignments($attempts);

        return $attempts;
    }

    private function questionCount(): string
    {
        $length = (new MockTestAttempt)->getConnection()->getDriverName() === 'sqlite'
            ? 'json_array_length(questions)' : 'JSON_LENGTH(questions)';

        return 'COALESCE(question_count, '.$length.')';
    }

    private function stats(Builder $attempts): array
    {
        $row = $attempts->selectRaw('COUNT(DISTINCT COALESCE(assignment_id, id)) as total,
            COUNT(DISTINCT CASE WHEN submitted_at IS NULL THEN COALESCE(assignment_id, id) END) as pending,
            AVG(score * 100.0 / NULLIF('.$this->questionCount().', 0)) as average')->first();

        return [
            'total' => (int) $row->total,
            'completed' => $row->total - $row->pending,
            'pending' => (int) $row->pending,
            'average' => $row->average !== null ? (int) round($row->average) : null,
        ];
    }
}
