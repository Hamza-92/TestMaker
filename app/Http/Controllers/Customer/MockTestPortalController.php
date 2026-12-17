<?php

namespace App\Http\Controllers\Customer;

use App\Http\Controllers\Controller;
use App\Models\MockTestAttempt;
use App\Models\SchoolClass;
use App\Support\AppUserAccess;
use App\Support\MockTests\MockTestPortals;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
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

        $available = $this->portals->available();
        abort_if(empty($available), 403);

        return Inertia::render('customer/mock-tests/portal', [
            'view' => 'home',
            'portal_urls' => collect($available)->mapWithKeys(fn ($portal) => [
                $portal => route('customer.mock-tests.portal.show', $portal, false),
            ]),
        ]);
    }

    public function show(Request $request, string $portal): Response
    {
        $this->portals->resolve($portal);
        $actor = $request->user();
        $parent = $portal === 'parent';
        $manage = $this->portals->canManage();
        $test = $this->portals->canTest();
        $child = $this->portals->child($portal, false);
        $parameters = $this->portals->parameters($portal);
        if ($child) {
            $parameters['child'] = $child->id;
        }

        $tab = match (true) {
            ! $test => 'students',
            $request->query('tab') === 'results' => 'results',
            $request->query('tab') === 'pending' && $parent => 'pending',
            $parent || ! $manage || $request->query('tab') === 'tests' => 'tests',
            default => 'students',
        };

        $roster = $manage ? $this->portals->students($portal) : null;
        $attempts = $test && $tab !== 'students' ? $this->attempts($request, $portal, $child?->id) : null;
        $filters = [
            'q' => mb_substr(trim($request->string('q')), 0, 100),
            'class_id' => $request->integer('class_id') ?: null,
            'section' => mb_substr(trim($request->string('section')), 0, 40),
        ];

        $props = [
            'view' => 'portal',
            'portal' => $portal,
            'portal_url' => route('customer.mock-tests.portal.show', $portal, false),
            'home_url' => route('customer.mock-tests.index', absolute: false),
            'school_name' => $parent ? null : $actor->schoolOwner()->school_name,
            'students_url' => $manage ? route('customer.mock-tests.students.index', absolute: false) : null,
            'tests_url' => $test && (! $child || ($child->is_active && $child->class_id))
                ? route('customer.mock-tests.tests.create', $parameters, false) : null,
            'child_id' => $child?->id,
            'tab' => $tab,
            'filters' => $filters,
            // Live roster searches only request the filtered page and filters.
            'student_count' => fn () => $roster?->count(),
            'stats' => fn () => $test
                ? $this->stats($attempts ?? $this->attempts($request, $portal, $child?->id))
                : null,
        ];

        if ($roster) {
            $props['classes'] = function () use ($actor) {
                $classIds = AppUserAccess::resolve($actor)['ids']['class_access'];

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
            $groupTests = ! $parent && $tab === 'tests';
            $props['history'] = (clone $attempts)
                ->when($groupTests, fn ($query) => $query
                    ->whereIn('id', (clone $attempts)->selectRaw('MIN(id)')->groupByRaw('COALESCE(assignment_id, id)'))
                    ->with(['assignment' => fn ($assignment) => $assignment->select('id')->withCount([
                        'attempts', 'attempts as completed' => fn ($rows) => $rows->whereNotNull('submitted_at'),
                    ])]))
                ->when($tab === 'results', fn ($query) => $query->whereNotNull('submitted_at'))
                ->when($tab === 'pending', fn ($query) => $query->whereNull('submitted_at'))
                ->select('id', 'assignment_id', 'student_name', 'context', 'score', 'created_at', 'submitted_at', 'expires_at')
                ->selectRaw($this->questionCount().' as question_count')
                ->latest()->orderByDesc('id')->paginate(12)->withQueryString()
                ->through(fn (MockTestAttempt $attempt) => [
                    'id' => $attempt->id,
                    'url' => $attempt->assignment_id && (! $attempt->submitted_at || $groupTests)
                        ? null : route('customer.mock-tests.attempts.show', $attempt, false),
                    'assigned' => (bool) $attempt->assignment_id,
                    'group' => $groupTests && $attempt->assignment_id ? [
                        'section' => $attempt->context['section'],
                        'students' => $attempt->assignment->attempts_count,
                        'completed' => $attempt->assignment->completed,
                    ] : null,
                    'student' => $attempt->student_name,
                    'subject' => $attempt->context['subject'],
                    'chapter' => $attempt->context['chapter_number'] ?? $attempt->context['chapter'],
                    'class' => $attempt->context['class'],
                    'date' => $attempt->created_at->toISOString(),
                    'score' => $attempt->marks(),
                    'total' => $attempt->context['total_marks'] ?? (int) $attempt->question_count,
                    'question_count' => (int) $attempt->question_count,
                    'expired' => $attempt->submitted_at === null && $attempt->expires_at?->isPast(),
                ]);
        }

        return Inertia::render('customer/mock-tests/portal', $props);
    }

    private function attempts(Request $request, string $portal, ?int $childId): Builder
    {
        $user = $request->user();
        $attempts = MockTestAttempt::query()->visibleTo($user)
            ->where(function ($query) use ($portal) {
                $query->where('context->portal', $portal);
                if ($portal === $this->portals->primary()) {
                    // Practice attempts created before portals belong to the original account.
                    $query->orWhereNull('context->portal');
                }
            })
            ->when($childId, fn ($query) => $query->where('context->student_id', $childId));

        if ($user->isTeacher()) {
            $access = AppUserAccess::resolve($user);
            $allowed = (clone $attempts)->get(['id', 'context'])
                ->filter(fn ($attempt) => $attempt->withinScope($access))->modelKeys();
            $attempts->whereKey($allowed);
        }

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
