<?php

namespace App\Http\Controllers\Customer;

use App\Enums\AuditEvent;
use App\Enums\TeacherPermission;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Chapter;
use App\Models\Paper;
use App\Models\PaperFolder;
use App\Models\Subject;
use App\Support\SchoolTeacherSummary;
use App\Support\SubjectiveAnswerAccess;
use App\Support\SubscriptionQuestionQuota;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class PaperController extends Controller
{
    private const PER_PAGE = 25;

    /** Upper bound on a single bulk request, so one call cannot delete a whole library. */
    private const MAX_BULK = 200;

    public function index(Request $request): Response
    {
        $cols = ['id', 'name', 'subject', 'class_name', 'total_marks', 'user_id', 'folder_id', 'created_at', 'updated_at'];
        $user = auth()->user();
        $userIds = $this->visibleUserIds($user);
        $search = trim((string) $request->query('q', ''));
        $folderParam = $request->query('folder');
        $folderFilter = $folderParam === null || $folderParam === '' ? null : $folderParam;
        $map = fn (Paper $paper) => [
            'id' => $paper->id,
            'name' => $paper->name,
            'subject' => $paper->subject,
            'class_name' => $paper->class_name,
            'total_marks' => $paper->total_marks,
            'folder_id' => $paper->folder_id,
            'created_at' => $paper->created_at->toISOString(),
            'updated_at' => $paper->updated_at->toISOString(),
            'author_name' => $paper->relationLoaded('user') ? $paper->user?->name : null,
            'is_mine' => (int) $paper->user_id === (int) $user->id,
        ];

        $base = Paper::query()
            ->whereIn('user_id', $userIds)
            ->with('user:id,name')
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($qq) use ($search) {
                    $qq->where('name', 'like', "%{$search}%")
                        ->orWhere('subject', 'like', "%{$search}%")
                        ->orWhere('class_name', 'like', "%{$search}%");
                });
            })
            ->when($folderFilter === 'unfiled', fn ($q) => $q->whereNull('folder_id'))
            ->when(is_numeric($folderFilter), fn ($q) => $q->where('folder_id', (int) $folderFilter))
            ->orderByDesc('updated_at');

        $folders = PaperFolder::where('user_id', $user->id)
            ->orderBy('name')
            ->withCount(['papers as papers_count' => fn ($q) => $q->whereIn('user_id', $userIds)])
            ->get(['id', 'name', 'color'])
            ->map(fn (PaperFolder $folder) => [
                'id' => $folder->id,
                'name' => $folder->name,
                'color' => $folder->color,
                'papers_count' => (int) ($folder->papers_count ?? 0),
            ]);

        // Only the active tab's rows are fetched. The other tab needs just a
        // number for its badge, so it costs a COUNT instead of a full result
        // set — before this, every paper AND every draft was serialised into
        // the payload on each load and on each debounced search keystroke.
        $tab = $request->query('tab') === 'drafts' ? 'drafts' : 'papers';

        $tabCounts = (clone $base)
            ->reorder()
            ->selectRaw('SUM(CASE WHEN is_draft = 0 THEN 1 ELSE 0 END) as papers_count')
            ->selectRaw('SUM(CASE WHEN is_draft = 1 THEN 1 ELSE 0 END) as drafts_count')
            ->first();
        $papersCount = (int) ($tabCounts?->papers_count ?? 0);
        $draftsCount = (int) ($tabCounts?->drafts_count ?? 0);

        $items = (clone $base)
            ->where('is_draft', $tab === 'drafts')
            ->paginate(self::PER_PAGE, $cols)
            ->withQueryString();

        // Sidebar totals ignore the current folder and search, exactly like
        // the per-folder counts above — they are navigation targets, so they
        // must not change as you filter. They used to be derived from the
        // full client-side list, which no longer exists.
        $sidebarCounts = Paper::query()
            ->whereIn('user_id', $userIds)
            ->selectRaw('COUNT(*) as all_count')
            ->selectRaw('SUM(CASE WHEN folder_id IS NULL THEN 1 ELSE 0 END) as unfiled_count')
            ->first();
        $sidebar = [
            'all' => (int) ($sidebarCounts?->all_count ?? 0),
            'unfiled' => (int) ($sidebarCounts?->unfiled_count ?? 0),
        ];

        return Inertia::render('customer/papers/index', [
            'items' => [
                'data' => collect($items->items())->map($map)->values(),
                'current_page' => $items->currentPage(),
                'last_page' => $items->lastPage(),
                'per_page' => $items->perPage(),
                'total' => $items->total(),
                'from' => $items->firstItem(),
                'to' => $items->lastItem(),
            ],
            'counts' => ['papers' => $papersCount, 'drafts' => $draftsCount],
            'sidebar' => $sidebar,
            'folders' => $folders,
            'filters' => ['q' => $search, 'folder' => $folderFilter, 'tab' => $tab],
        ]);
    }

    /**
     * Restrict a set of submitted ids to papers the current user actually
     * owns. Teachers can *see* colleagues' papers but must not be able to
     * delete, move or duplicate them via a hand-crafted request.
     */
    private function ownedPapers(Request $request): Collection
    {
        $data = $request->validate([
            'ids' => ['required', 'array', 'min:1', 'max:'.self::MAX_BULK],
            'ids.*' => ['integer'],
        ]);

        return Paper::whereIn('id', $data['ids'])
            ->where('user_id', auth()->id())
            ->get();
    }

    public function bulkDestroy(Request $request): JsonResponse
    {
        $papers = $this->ownedPapers($request);

        foreach ($papers as $paper) {
            $this->recordPaperActivity($paper, AuditEvent::Deleted, 'deleted', true);
            $paper->delete();
        }

        return response()->json(['deleted' => $papers->count()]);
    }

    public function bulkMove(Request $request): JsonResponse
    {
        $request->validate([
            'folder_id' => ['nullable', 'integer', Rule::exists('paper_folders', 'id')->where('user_id', auth()->id())],
        ]);

        $folderId = $request->input('folder_id') ?: null;
        $papers = $this->ownedPapers($request);

        foreach ($papers as $paper) {
            $paper->folder_id = $folderId;
            $paper->save();
        }

        return response()->json(['moved' => $papers->count()]);
    }

    public function bulkDuplicate(Request $request): JsonResponse
    {
        $papers = $this->ownedPapers($request);
        $created = 0;

        foreach ($papers as $paper) {
            $copy = $paper->replicate(['created_at', 'updated_at']);
            $copy->user_id = auth()->id();
            $copy->name = $this->buildCopyName($paper->name);
            $copy->is_draft = false;
            $copy->save();
            $this->recordPaperActivity($copy, AuditEvent::Created, 'duplicated');
            $created++;
        }

        return response()->json(['duplicated' => $created]);
    }

    public function move(Request $request, Paper $paper): JsonResponse
    {
        abort_if($paper->user_id !== auth()->id(), 403);

        $data = $request->validate([
            'folder_id' => ['nullable', 'integer', Rule::exists('paper_folders', 'id')->where('user_id', auth()->id())],
        ]);

        $paper->folder_id = $data['folder_id'] ?? null;
        $paper->save();

        return response()->json(['folder_id' => $paper->folder_id]);
    }

    public function duplicate(Paper $paper): JsonResponse
    {
        abort_unless($this->canView($paper), 403);

        $copy = $paper->replicate(['created_at', 'updated_at']);
        $copy->user_id = auth()->id();
        $copy->name = $this->buildCopyName($paper->name);
        $copy->is_draft = false;
        $copy->save();
        $this->recordPaperActivity($copy, AuditEvent::Created, 'duplicated');

        return response()->json([
            'id' => $copy->id,
            'name' => $copy->name,
        ], 201);
    }

    private function canView(Paper $paper): bool
    {
        $user = auth()->user();

        return in_array((int) $paper->user_id, $this->visibleUserIds($user), true);
    }

    private function buildCopyName(string $name): string
    {
        $base = preg_replace('/\s*\(Copy(?:\s+\d+)?\)\s*$/i', '', $name);
        $candidate = "{$base} (Copy)";

        if (! Paper::where('user_id', auth()->id())->where('name', $candidate)->exists()) {
            return $candidate;
        }

        $n = 2;
        while (Paper::where('user_id', auth()->id())->where('name', "{$base} (Copy {$n})")->exists()) {
            $n++;
        }

        return "{$base} (Copy {$n})";
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'subject' => 'nullable|string|max:150',
            'class_name' => 'nullable|string|max:150',
            'total_marks' => 'required|numeric|decimal:0,2|min:0|max:99999999.99',
            'paper_data' => 'required|array',
            'is_draft' => 'boolean',
        ]);

        $this->validateVersionCodes($data['paper_data']);

        if (! SubjectiveAnswerAccess::allows(auth()->user())) {
            $data['paper_data'] = SubjectiveAnswerAccess::redactPaperData($data['paper_data']);
        }

        $paper = DB::transaction(function () use ($data): Paper {
            $count = Paper::countQuestions($data['paper_data']);
            $key = data_get($data, 'paper_data.paper.id');
            $key = is_string($key) && $key !== '' ? $key : (string) str()->uuid();
            SubscriptionQuestionQuota::charge(
                auth()->user(), $key, $count, [
                    'source' => 'paper_save',
                    'name' => $data['name'],
                    'class_name' => $data['class_name'] ?? null,
                    'subject' => $data['subject'] ?? null,
                ],
            );

            $usage = DB::table('subscription_question_usages')->where('generation_key', $key)->first();
            if ($usage?->paper_id) {
                return Paper::query()->whereKey($usage->paper_id)->where('user_id', auth()->id())->firstOrFail();
            }

            $paper = auth()->user()->papers()->create($data);
            if ($usage) {
                DB::table('subscription_question_usages')->where('id', $usage->id)->update(['paper_id' => $paper->id]);
            }
            $this->recordPaperActivity(
                $paper,
                AuditEvent::Created,
                $paper->is_draft ? 'drafted' : 'generated',
            );

            return $paper;
        }, attempts: 3);

        return response()->json([
            'id' => $paper->id,
            'name' => $paper->name,
            'updated_at' => $paper->updated_at->toISOString(),
        ], 201);
    }

    public function update(Request $request, Paper $paper): JsonResponse
    {
        abort_if($paper->user_id !== auth()->id(), 403);

        $data = $request->validate([
            'name' => 'required|string|max:255',
            'subject' => 'nullable|string|max:150',
            'class_name' => 'nullable|string|max:150',
            'total_marks' => 'required|numeric|decimal:0,2|min:0|max:99999999.99',
            'paper_data' => 'required|array',
            'is_draft' => 'boolean',
        ]);

        $this->validateVersionCodes($data['paper_data']);

        if (! SubjectiveAnswerAccess::allows(auth()->user())) {
            $data['paper_data'] = SubjectiveAnswerAccess::redactPaperData($data['paper_data']);
        }

        $wasDraft = (bool) $paper->is_draft;
        $oldValues = $paper->only(['name', 'subject', 'class_name', 'total_marks', 'is_draft']);
        $paper->update($data);

        $action = $paper->is_draft
            ? 'drafted'
            : ($wasDraft ? 'saved' : 'updated');

        AuditLog::record(
            model: $paper,
            event: AuditEvent::Updated,
            oldValues: $oldValues,
            newValues: [
                ...$paper->only(['name', 'subject', 'class_name', 'total_marks', 'is_draft']),
                'activity' => $action,
            ],
            notes: "Paper {$action}.",
        );

        return response()->json([
            'updated_at' => $paper->fresh()->updated_at->toISOString(),
        ]);
    }

    private function validateVersionCodes(array $paperData): void
    {
        Validator::make(['paper_data' => $paperData], [
            'paper_data.paper.versionCodes' => ['sometimes', 'required', 'array', 'list', 'size:3'],
            'paper_data.paper.versionCodes.*' => ['required', 'string', 'regex:/^[1-9][0-9]{3}$/D', 'distinct:strict'],
        ])->validate();
    }

    public function printPreview(Request $request): Response
    {
        $data = $request->validate([
            'ids' => ['required', 'array', 'list', 'min:2', 'max:'.self::PER_PAGE],
            'ids.*' => ['required', 'integer', 'min:1', 'distinct'],
        ]);

        $user = $request->user();
        $papers = Paper::query()
            ->whereIn('id', $data['ids'])
            ->whereIn('user_id', $this->visibleUserIds($user))
            ->get(['id', 'subject', 'class_name', 'paper_data', 'is_draft'])
            ->keyBy('id');

        abort_unless($papers->count() === count($data['ids']), 403);

        $canViewAnswers = SubjectiveAnswerAccess::allows($user);
        $arabicSubjectIds = Subject::query()->where('is_arabic', true)->pluck('id')->flip();
        $school = $user->schoolOwner() ?? $user;

        return Inertia::render('customer/papers/print-preview', [
            'papers' => array_map(function (int|string $id) use ($papers, $canViewAnswers, $arabicSubjectIds): array {
                $paper = $papers->get((int) $id);
                $paperData = $paper->paper_data;

                abort_unless(
                    ! $paper->is_draft
                    && is_array($paperData['paper']['header'] ?? null)
                    && is_array($paperData['paper']['sections'] ?? null)
                    && ($paperData['paper']['sections'] !== [] || ($paperData['paper']['documentKind'] ?? null) === 'bubble-sheet'),
                    422,
                    'The selection includes a draft or a paper without printable content.',
                );

                if (! $canViewAnswers) {
                    $paperData = SubjectiveAnswerAccess::redactPaperData($paperData);
                }

                $printablePaper = $paperData['paper'];
                if (! isset($printablePaper['chapterNumbersText']) && ! isset($printablePaper['selectedChapterNumbers'])) {
                    $printablePaper['selectedChapterNumbers'] = $this->legacyPrintChapterNumbers($paperData);
                }

                $numSets = max(1, min(3, (int) data_get($paperData, 'pdfState.numSets', 1)));

                return [
                    'id' => $paper->id,
                    'subject' => $paper->subject,
                    'className' => $paper->class_name,
                    'paper' => $printablePaper,
                    'printSet' => [
                        'numSets' => $numSets,
                        'activeSetIndex' => max(0, min($numSets - 1, (int) data_get($paperData, 'pdfState.activeSetIndex', 0))),
                    ],
                    'enableArabicFont' => $arabicSubjectIds->has((int) (data_get($paperData, 'paper.scope.subjectId')
                        ?? data_get($paperData, 'meta.subject.id'))),
                ];
            }, $data['ids']),
            'schoolDetails' => [
                'logo' => $school->logo,
                'address' => $school->address ?? '',
                'showAddress' => (bool) $school->is_show_address,
            ],
        ]);
    }

    private function legacyPrintChapterNumbers(array $paperData): array
    {
        $selection = $paperData['chapterSelection'] ?? null;
        if (! is_array($selection) || $selection === []) {
            return [];
        }

        return Chapter::query()
            ->whereKey(array_keys($selection))
            ->where('pattern_id', (int) (data_get($paperData, 'paper.scope.patternId') ?? data_get($paperData, 'meta.pattern.id')))
            ->where('class_id', (int) (data_get($paperData, 'paper.scope.classId') ?? data_get($paperData, 'meta.klass.id')))
            ->where('subject_id', (int) (data_get($paperData, 'paper.scope.subjectId') ?? data_get($paperData, 'meta.subject.id')))
            ->where('chapter_number', '>', 0)
            ->distinct()
            ->orderBy('chapter_number')
            ->pluck('chapter_number')
            ->map(fn ($number) => (int) $number)
            ->all();
    }

    public function downloadSavedPdf(
        Request $request,
        Paper $paper,
    ): Response {
        abort_unless($this->canView($paper), 403);

        $paperData = $paper->paper_data;

        if (! SubjectiveAnswerAccess::allows($request->user())) {
            $paperData = SubjectiveAnswerAccess::redactPaperData($paperData);
        }

        $pdfState = is_array($paperData['pdfState'] ?? null)
            ? $paperData['pdfState']
            : [];
        $paperData['pdfState'] = [
            'activeSetIndex' => 0,
            'numSets' => max(1, min(3, (int) ($pdfState['numSets'] ?? 1))),
            'viewMode' => 'paper',
        ];

        abort_unless(is_array($paperData['paper'] ?? null), 422, 'This paper has no printable content.');

        return Inertia::render('customer/papers/generate', array_merge(
            GeneratePaperController::pageData(),
            [
                'autoDownloadPdf' => true,
                'savedPaper' => [
                    'id' => $paper->id,
                    'name' => $paper->name,
                    'is_draft' => $paper->is_draft,
                    'paper' => $paperData['paper'],
                    'questionPoolsByType' => [],
                    'questionSelection' => $paperData['questionSelection'] ?? null,
                    'chapterSelection' => $paperData['chapterSelection'] ?? null,
                    'meta' => $paperData['meta'] ?? null,
                    'pdfState' => $paperData['pdfState'],
                ],
            ],
        ));
    }

    /**
     * Returns JSON, like every other write method here.
     *
     * This used to redirect to the index. Its only caller is a `fetch` from
     * the papers page, so the browser silently followed that redirect and
     * rendered the whole index server-side — after which the client called
     * router.reload() and rendered it a second time. Two full renders per
     * delete, and the response the client ended up inspecting was the
     * followed page rather than the delete itself.
     */
    public function destroy(Paper $paper): JsonResponse
    {
        abort_if($paper->user_id !== auth()->id(), 403);

        $paper->delete();
        $this->recordPaperActivity($paper, AuditEvent::Deleted, 'deleted', true);

        return response()->json(['deleted' => true]);
    }

    public function edit(Paper $paper): Response
    {
        abort_if($paper->user_id !== auth()->id(), 403);

        $paperData = $paper->paper_data;

        if (! SubjectiveAnswerAccess::allows(auth()->user())) {
            $paperData = SubjectiveAnswerAccess::redactPaperData($paperData);
        }

        $savedPaper = [
            'id' => $paper->id,
            'name' => $paper->name,
            'is_draft' => $paper->is_draft,
            'paper' => $paperData['paper'] ?? null,
            'questionPoolsByType' => $paperData['questionPoolsByType'] ?? [],
            'questionSelection' => $paperData['questionSelection'] ?? null,
            'chapterSelection' => $paperData['chapterSelection'] ?? null,
            'meta' => $paperData['meta'] ?? null,
            'pdfState' => $paperData['pdfState'] ?? null,
        ];

        return Inertia::render('customer/papers/generate', array_merge(
            GeneratePaperController::pageData(),
            ['savedPaper' => $savedPaper]
        ));
    }

    private function visibleUserIds($user): array
    {
        $ids = [$user->id];

        if ($user->isSchoolOwner()) {
            $ids = array_values(array_unique([
                ...$ids,
                ...SchoolTeacherSummary::for($user)['ids'],
            ]));

            return $ids;
        }

        if ($user->isTeacher() && $user->hasTeacherPermission(TeacherPermission::ViewSchoolPapers->value)) {
            $owner = $user->schoolOwner();

            if ($owner !== null) {
                $ids = array_values(array_unique([
                    ...$ids,
                    $owner->id,
                    ...SchoolTeacherSummary::for($user)['ids'],
                ]));
            }
        }

        return $ids;
    }

    private function recordPaperActivity(
        Paper $paper,
        AuditEvent $event,
        string $action,
        bool $asOldValues = false,
    ): void {
        $values = [
            ...$paper->only(['name', 'subject', 'class_name', 'total_marks', 'is_draft']),
            'activity' => $action,
        ];

        AuditLog::record(
            model: $paper,
            event: $event,
            oldValues: $asOldValues ? $values : null,
            newValues: $asOldValues ? null : $values,
            notes: "Paper {$action}.",
        );
    }
}
