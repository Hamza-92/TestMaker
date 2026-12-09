<?php

namespace App\Http\Controllers\Customer;

use App\Http\Controllers\Controller;
use App\Models\Chapter;
use App\Models\ClassSubject;
use App\Models\CustomPaperLayout;
use App\Models\ESheetAnswerSpace;
use App\Models\MultipartQuestionSetting;
use App\Models\PaperLayoutAssignment;
use App\Models\PaperQuestionSection;
use App\Models\PaperQuestionSectionScope;
use App\Models\PaperTemplate;
use App\Models\Pattern;
use App\Models\Question;
use App\Models\QuestionType;
use App\Models\QuestionTypeOrGroup;
use App\Models\SubjectiveColumnSetting;
use App\Support\AppUserAccess;
use App\Support\CustomerPaperDefaults;
use App\Support\PaperLayouts\PaperLayoutRegistry;
use App\Support\Questions\QuestionTypeHeadingResolver;
use App\Support\Questions\QuestionTypeSchemaRegistry;
use App\Support\Questions\SubjectMediumResolver;
use App\Support\SmartSyllabus;
use App\Support\SubjectiveAnswerAccess;
use App\Support\SubscriptionQuestionQuota;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class GeneratePaperController extends Controller
{
    public function chargeQuestions(Request $request): JsonResponse
    {
        $data = $request->validate([
            'generation_key' => ['required', 'string', 'max:100'],
            'sections' => ['required', 'array'],
            'scope' => ['sometimes', 'array:patternId,classId,subjectId', 'required_array_keys:patternId,classId,subjectId'],
            'scope.patternId' => ['required_with:scope', 'integer'],
            'scope.classId' => ['required_with:scope', 'integer'],
            'scope.subjectId' => ['required_with:scope', 'integer'],
        ]);

        $sections = collect($data['sections']);
        $paperContext = ['source' => 'paper_generation'];
        $fallbackSections = $sections->filter(fn ($section) => data_get($section, 'federalOrFallback') === true);
        if ($fallbackSections->isNotEmpty() && ! isset($data['scope'])) {
            throw ValidationException::withMessages(['paper' => 'Select a subject for Federal OR pairing.']);
        }

        if (isset($data['scope'])) {
            $scope = (object) [
                'pattern_id' => (int) $data['scope']['patternId'],
                'class_id' => (int) $data['scope']['classId'],
                'subject_id' => (int) $data['scope']['subjectId'],
            ];
            abort_unless(AppUserAccess::allowsSubject(
                AppUserAccess::resolve($request->user()),
                $scope->pattern_id,
                $scope->class_id,
                $scope->subject_id,
            ), 403);

            $paperContext += (array) DB::table('class_subjects')
                ->join('patterns', 'patterns.id', '=', 'class_subjects.pattern_id')
                ->join('classes', 'classes.id', '=', 'class_subjects.class_id')
                ->join('subjects', 'subjects.id', '=', 'class_subjects.subject_id')
                ->where('class_subjects.pattern_id', $scope->pattern_id)
                ->where('class_subjects.class_id', $scope->class_id)
                ->where('class_subjects.subject_id', $scope->subject_id)
                ->first(['patterns.name as pattern', 'classes.name as class_name', 'subjects.name_eng as subject']);

            $federalSubject = $this->federalSubjectAssignment($scope);
            $singleIds = $federalSubject?->federal_single_question_type_ids ?? [];
            if ($singleIds !== [] || $fallbackSections->isNotEmpty()) {
                $customLayout = $this->customPaperLayout($scope);
                if ($singleIds !== [] && $customLayout === null) {
                    $invalid = $sections->contains(fn ($section) => is_array($section)
                        && in_array((int) ($section['questionTypeId'] ?? 0), $singleIds, true)
                        && (! empty($section['orGroupId']) || ! empty($section['orRole'])));
                    if ($invalid) {
                        throw ValidationException::withMessages([
                            'paper' => 'A question type in this subject is set to Single question. Refresh the paper settings and try again.',
                        ]);
                    }
                }

                if ($fallbackSections->isNotEmpty()) {
                    $this->validateFederalOrFallback(
                        $request,
                        $scope,
                        $sections,
                        $fallbackSections,
                        $customLayout === null ? ($federalSubject?->federal_optional_or_question_type_ids ?? []) : [],
                    );
                }
            }
        }

        $count = SubscriptionQuestionQuota::countSections($data['sections']);

        return response()->json([
            'question_count' => $count,
            'quota' => SubscriptionQuestionQuota::charge($request->user(), $data['generation_key'], $count, $paperContext),
        ]);
    }

    private function validateFederalOrFallback(Request $request, object $scope, Collection $sections, Collection $fallbackSections, array $optionalTypeIds): void
    {
        if ($fallbackSections->contains(fn ($section) => ! in_array((int) ($section['questionTypeId'] ?? 0), $optionalTypeIds, true))) {
            throw ValidationException::withMessages(['paper' => 'OR when available is disabled for a question type in this paper. Refresh the paper settings and try again.']);
        }

        $data = $request->validate([
            'federal_chapter_numbers' => ['array'],
            'federal_chapter_numbers.*' => ['array', 'list'],
            'federal_chapter_numbers.*.*' => ['integer', 'min:1'],
        ]);
        [$chapterIds, $topicIds, $sources, $difficulties, , $chapterScope] = $this->questionScope($request);
        abort_unless(
            (int) $chapterScope->pattern_id === $scope->pattern_id
            && (int) $chapterScope->class_id === $scope->class_id
            && (int) $chapterScope->subject_id === $scope->subject_id,
            403,
        );

        $usedIds = $sections->flatMap(fn ($section) => collect(data_get($section, 'questions', []))
            ->concat(collect(data_get($section, 'multipart.rows', []))->flatMap(
                fn ($row) => collect(data_get($row, 'parts', []))->pluck('question'),
            )))
            ->pluck('sourceQuestionId')
            ->filter(fn ($id) => is_int($id) && $id > 0)
            ->unique()->values()->all();
        $pool = $this->scopedQuestionsQuery($chapterIds, $topicIds, $sources, $scope, $difficulties);

        foreach ($fallbackSections as $section) {
            $typeId = (int) $section['questionTypeId'];
            $groupId = $section['orGroupId'] ?? null;
            $primaryIds = collect($section['questions'] ?? [])->pluck('sourceQuestionId');
            $alternative = $groupId === null ? null : $sections->first(fn ($candidate) => data_get($candidate, 'orGroupId') === $groupId
                && data_get($candidate, 'orRole') === 'alternative'
                && (int) data_get($candidate, 'questionTypeId') === $typeId);
            $alternativeIds = collect($alternative['questions'] ?? [])->pluck('sourceQuestionId');
            $selectedIds = $primaryIds->concat($alternativeIds);
            $sectionId = $section['id'] ?? null;
            $chapterNumbers = is_string($sectionId) ? ($data['federal_chapter_numbers'][$sectionId] ?? []) : [];
            $eligible = (clone $pool)
                ->where('questions.question_type_id', $typeId)
                ->whereHas('questionType', fn ($query) => $query->where('is_objective', false)->where('status', 1))
                ->when($chapterNumbers !== [], fn ($query) => $query->whereHas('chapter', fn ($chapters) => $chapters->whereIn('chapter_number', $chapterNumbers)));

            if ($alternativeIds->count() >= $primaryIds->count()
                || $selectedIds->contains(fn ($id) => ! is_int($id) || $id < 1)
                || (clone $eligible)->whereIn('questions.id', $selectedIds)->count() !== $selectedIds->count()
                || $eligible->whereIntegerNotInRaw('questions.id', $usedIds)->exists()) {
                throw ValidationException::withMessages(['paper' => 'The available Federal OR questions changed. Refresh the selection and generate the paper again.']);
            }
        }
    }

    public function eSheetAnswerSpaces(Request $request): JsonResponse
    {
        $data = $request->validate([
            'pattern_id' => ['required', 'integer', 'exists:patterns,id'],
            'class_id' => ['required', 'integer', 'exists:classes,id'],
            'subject_id' => ['required', 'integer', 'exists:subjects,id'],
        ]);
        $patternId = (int) $data['pattern_id'];
        $classId = (int) $data['class_id'];
        $subjectId = (int) $data['subject_id'];
        $access = AppUserAccess::resolve($request->user());

        abort_unless(
            AppUserAccess::allowsSubject($access, $patternId, $classId, $subjectId)
                && DB::table('class_subjects')->where('pattern_id', $patternId)
                    ->where('class_id', $classId)->where('subject_id', $subjectId)->exists(),
            403,
        );

        $settings = ESheetAnswerSpace::query()
            ->where('pattern_id', $patternId)->where('class_id', $classId)
            ->where('subject_id', $subjectId)->get(['question_type_id', 'lines', 'page_break']);

        return response()->json([
            'linesByType' => $settings->pluck('lines', 'question_type_id'),
            'pageBreakTypeIds' => $settings->where('page_break', true)->pluck('question_type_id')->values(),
        ]);
    }

    public static function pageData(): array
    {
        $user = auth()->user();
        $school = $user->schoolOwner() ?? $user;
        $access = AppUserAccess::resolve($user);
        $patternIds = $access['ids']['pattern_access'];
        $classIds = $access['ids']['class_access'];
        $subjectIds = $access['ids']['subject_access'];

        $patterns = Pattern::where('status', 1)
            ->when($patternIds !== null, fn ($q) => $q->whereIn('id', $patternIds))
            ->with('paperLayoutAssignments:id,pattern_id,class_id,paper_layout')
            ->ordered()
            ->get(['id', 'name', 'icon', 'color'])
            ->map(fn (Pattern $pattern) => [
                'id' => $pattern->id,
                'name' => $pattern->name,
                'icon' => $pattern->icon,
                'color' => $pattern->color,
                'paper_layouts' => $pattern->paperLayoutAssignments
                    ->mapWithKeys(fn (PaperLayoutAssignment $assignment) => [
                        (string) $assignment->class_id => $assignment->paper_layout,
                    ])
                    ->all(),
            ]);

        $patternClasses = DB::table('pattern_classes')
            ->join('classes', 'classes.id', '=', 'pattern_classes.class_id')
            ->where('classes.status', 1)
            ->when($patternIds !== null, fn ($q) => $q->whereIn('pattern_classes.pattern_id', $patternIds))
            ->when($classIds !== null, fn ($q) => $q->whereIn('pattern_classes.class_id', $classIds))
            ->orderBy('classes.sort_order')
            ->orderBy('classes.id')
            ->select('pattern_classes.pattern_id', 'pattern_classes.circular_labels_default', 'classes.id', 'classes.name', 'classes.color')
            ->get()
            ->map(function (object $row) {
                $row->circular_labels_default = (bool) $row->circular_labels_default;

                return $row;
            })
            ->filter(fn ($row) => AppUserAccess::allowsClass($access, (int) $row->pattern_id, (int) $row->id))
            ->values();

        $classSubjects = ClassSubject::join('subjects', 'subjects.id', '=', 'class_subjects.subject_id')
            ->leftJoin('mediums', 'mediums.id', '=', 'class_subjects.medium_id')
            ->leftJoin('objective_layout_assignments', function ($join): void {
                $join->on('objective_layout_assignments.pattern_id', '=', 'class_subjects.pattern_id')
                    ->on('objective_layout_assignments.class_id', '=', 'class_subjects.class_id')
                    ->on('objective_layout_assignments.subject_id', '=', 'class_subjects.subject_id');
            })
            ->where('subjects.status', 1)
            ->whereExists(function ($query): void {
                $query->selectRaw('1')
                    ->from('chapters')
                    ->join('questions', 'questions.chapter_id', '=', 'chapters.id')
                    ->join('question_types', 'question_types.id', '=', 'questions.question_type_id')
                    ->whereColumn('chapters.pattern_id', 'class_subjects.pattern_id')
                    ->whereColumn('chapters.class_id', 'class_subjects.class_id')
                    ->whereColumn('chapters.subject_id', 'class_subjects.subject_id')
                    ->where('chapters.status', 1)
                    ->where('questions.status', 1)
                    ->where('question_types.status', 1)
                    ->whereIn('questions.source', Question::sourceValues());
            })
            ->when($patternIds !== null, fn ($q) => $q->whereIn('class_subjects.pattern_id', $patternIds))
            ->when($classIds !== null, fn ($q) => $q->whereIn('class_subjects.class_id', $classIds))
            ->when($subjectIds !== null, fn ($q) => $q->whereIn('class_subjects.subject_id', $subjectIds))
            ->orderBy('subjects.name_eng')
            ->select(
                'class_subjects.class_id',
                'class_subjects.pattern_id',
                'class_subjects.subject_id',
                'class_subjects.federal_single_question_type_ids',
                'class_subjects.federal_optional_or_question_type_ids',
                'subjects.name_eng as name',
                'subjects.name_ur',
                'subjects.color',
                'subjects.is_arabic',
                'mediums.name as medium',
                'objective_layout_assignments.objective_layout',
                'objective_layout_assignments.show_bubbles as objective_bubbles',
            )
            ->get()
            ->filter(fn ($row) => AppUserAccess::allowsSubject(
                $access,
                (int) $row->pattern_id,
                (int) $row->class_id,
                (int) $row->subject_id,
            ))
            ->values();

        // A choice is useful only when its pattern, class, and subject scope
        // contains at least one usable question. Keep all three selectors in sync.
        $subjectScopes = $classSubjects
            ->map(fn ($row) => $row->pattern_id.':'.$row->class_id)
            ->flip();
        $patternClasses = $patternClasses
            ->filter(fn ($row) => $subjectScopes->has($row->pattern_id.':'.$row->id))
            ->values();
        $classScopes = $patternClasses
            ->map(fn ($row) => $row->pattern_id.':'.$row->id)
            ->flip();
        $classSubjects = $classSubjects
            ->filter(fn ($row) => $classScopes->has($row->pattern_id.':'.$row->class_id))
            ->values();
        $availablePatternIds = $patternClasses->pluck('pattern_id')->flip();
        $patterns = $patterns
            ->filter(fn (array $pattern) => $availablePatternIds->has($pattern['id']))
            ->values();

        return [
            'schoolDetails' => [
                'name' => $school->school_name ?: $school->name,
                'address' => $school->address ?? '',
                'showAddress' => (bool) $school->is_show_address,
                'logo' => $school->logo,
            ],
            'paperDefaults' => CustomerPaperDefaults::forUser($user),
            'canEditWatermark' => CustomerPaperDefaults::canEditWatermark(request()),
            'patterns' => $patterns,
            'patternClasses' => $patternClasses,
            'classSubjects' => $classSubjects->map(fn (ClassSubject $row) => [
                ...$row->toArray(),
                'is_arabic' => (bool) $row->is_arabic,
            ]),
            'sourceOptions' => collect(Question::sourceOptions())
                ->map(fn (string $label, string $value) => [
                    'value' => $value,
                    'label' => $label,
                ])
                ->values(),
            'difficultyOptions' => collect(Question::difficultyValues())
                ->map(fn (string $value) => [
                    'value' => $value,
                    'label' => ucfirst($value),
                ])
                ->values(),
            'canViewSubjectiveAnswers' => SubjectiveAnswerAccess::allows(auth()->user()),
        ];
    }

    public function index(Request $request)
    {
        $props = self::pageData();

        $templateId = (int) $request->query('template', 0);
        if ($templateId > 0) {
            $template = PaperTemplate::where('user_id', auth()->id())->find($templateId);
            if ($template !== null) {
                $props['appliedTemplate'] = [
                    'id' => $template->id,
                    'name' => $template->name,
                    'settings' => $template->settings,
                    'structure' => $template->structure,
                ];
            }
        }

        $requestedPatternId = (int) $request->query('pattern', 0);
        $props['initialPatternId'] = $props['patterns']->contains('id', $requestedPatternId)
            ? $requestedPatternId
            : null;

        return Inertia::render('customer/papers/generate', $props);
    }

    /**
     * Return chapters (with their topics) for the given pattern + class + subject.
     * Used by the Generate Paper page once the three smart selects are filled.
     */
    public function chapters(Request $request): JsonResponse
    {
        $data = $request->validate([
            'pattern_id' => 'required|integer|exists:patterns,id',
            'class_id' => 'required|integer|exists:classes,id',
            'subject_id' => 'required|integer|exists:subjects,id',
        ]);

        $access = AppUserAccess::resolve(auth()->user());
        abort_unless(
            AppUserAccess::allowsSubject(
                $access,
                (int) $data['pattern_id'],
                (int) $data['class_id'],
                (int) $data['subject_id'],
            ),
            403,
        );

        $displayMedium = SubjectMediumResolver::resolve(
            (int) $data['pattern_id'],
            (int) $data['class_id'],
            (int) $data['subject_id'],
        );

        $patternId = (int) $data['pattern_id'];
        $classId = (int) $data['class_id'];
        $subjectId = (int) $data['subject_id'];
        $chapterAccess = AppUserAccess::chapterIds($access, $patternId, $classId, $subjectId);
        $topicAccess = AppUserAccess::topicIds($access, $patternId, $classId, $subjectId);
        $smartExcluded = SmartSyllabus::excludedForScope($patternId, $classId, $subjectId);

        $chapters = Chapter::query()
            ->where('pattern_id', $data['pattern_id'])
            ->where('class_id', $data['class_id'])
            ->where('subject_id', $data['subject_id'])
            ->where('status', 1)
            ->withCount(['questions as question_count' => function ($query) use ($access, $patternId, $classId, $subjectId, $smartExcluded) {
                $query->where('status', 1);
                if ($smartExcluded['topics'] !== []) {
                    $query->where(fn ($query) => $query->whereNull('topic_id')->orWhereNotIn('topic_id', $smartExcluded['topics']));
                }
                AppUserAccess::restrictQuestions($query, $access, $patternId, $classId, $subjectId);
            }])
            ->with(['topics' => function ($q) {
                $q->where('status', 1)
                    ->orderBy('sort_id')
                    ->orderBy('id')
                    ->select('id', 'chapter_id', 'name', 'name_ur')
                    ->withCount(['questions as question_count' => fn ($qq) => $qq->where('status', 1)]);
            }])
            ->orderBy('group_name')
            ->orderBy('group_heading')
            ->orderBy('chapter_number')
            ->orderBy('sort_id')
            ->orderBy('id')
            ->get(['id', 'name', 'name_ur', 'chapter_number', 'group_name', 'group_heading'])
            ->map(function (Chapter $c) use ($chapterAccess, $topicAccess, $displayMedium, $smartExcluded) {
                $chapterSmartExcluded = in_array($c->id, $smartExcluded['chapters'], true);
                $chapterLocked = $chapterSmartExcluded || ($chapterAccess !== null && ! in_array($c->id, $chapterAccess, true));

                return [
                    'id' => $c->id,
                    'name' => $this->localizedLabel($c->name, $c->name_ur, $displayMedium),
                    'name_eng' => $c->name,
                    'name_ur' => $c->name_ur,
                    'chapter_number' => $c->chapter_number,
                    'group_name' => $c->group_name,
                    'group_heading' => $c->group_heading,
                    'locked' => $chapterLocked,
                    'smart_excluded' => $chapterSmartExcluded,
                    'question_count' => $chapterLocked ? 0 : (int) ($c->question_count ?? 0),
                    'topics' => $c->topics->map(function ($t) use ($chapterLocked, $chapterSmartExcluded, $topicAccess, $displayMedium, $smartExcluded) {
                        $topicSmartExcluded = $chapterSmartExcluded || in_array($t->id, $smartExcluded['topics'], true);
                        $topicLocked = $chapterLocked || $topicSmartExcluded || ($topicAccess !== null && ! in_array($t->id, $topicAccess, true));

                        return [
                            'id' => $t->id,
                            'name' => $this->localizedLabel($t->name, $t->name_ur, $displayMedium),
                            'name_eng' => $t->name,
                            'name_ur' => $t->name_ur,
                            'locked' => $topicLocked,
                            'smart_excluded' => $topicSmartExcluded,
                            'question_count' => $topicLocked ? 0 : (int) ($t->question_count ?? 0),
                        ];
                    })->values(),
                ];
            })
            ->values();

        return response()
            ->json([
                'chapters' => $chapters,
                'medium' => $displayMedium,
            ])
            // Chapter data can change immediately after a legacy transfer.
            // Never let the browser reuse a previously empty response for the
            // same pattern/class/subject URL.
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    }

    public function questionTypes(Request $request): JsonResponse
    {
        [$chapterIds, $validTopicIds, $sources, $difficulties, $requestedMedium, $scope] = $this->questionScope($request);
        $displayMedium = $requestedMedium ?? $this->subjectMediumForChapters($chapterIds);
        $customLayout = $this->customPaperLayout($scope);

        if ($sources->isEmpty()) {
            return response()->json([
                'sections' => [],
                'groups' => [],
                'multipart' => null,
                'paperSectioning' => $customLayout['sectioning'] ?? $this->paperSectioning($scope),
            ]);
        }

        $rows = $this->scopedQuestionsQuery($chapterIds, $validTopicIds, $sources, $scope, $difficulties)
            ->join('question_types', 'question_types.id', '=', 'questions.question_type_id')
            ->leftJoin('question_type_orders as question_type_orders', function ($join) use ($scope): void {
                $join->on('question_type_orders.question_type_id', '=', 'question_types.id')
                    ->where('question_type_orders.pattern_id', $scope->pattern_id)
                    ->where('question_type_orders.class_id', $scope->class_id)
                    ->where('question_type_orders.subject_id', $scope->subject_id);
            })
            ->where('question_types.status', 1)
            ->groupBy('question_types.id', 'question_types.name', 'question_types.name_ur', 'question_types.heading_en', 'question_types.heading_ur', 'question_types.is_objective', 'question_types.options_only', 'question_types.question_text_rtl', 'question_types.schema_key', 'question_types.column_per_row', 'question_type_orders.sort_order')
            ->orderByDesc('question_types.is_objective')
            ->orderByRaw('question_type_orders.sort_order IS NULL')
            ->orderBy('question_type_orders.sort_order')
            ->orderBy('question_types.id')
            ->select([
                'question_types.id',
                'question_types.name',
                'question_types.name_ur',
                'question_types.heading_en',
                'question_types.heading_ur',
                'question_types.is_objective',
                'question_types.options_only',
                'question_types.question_text_rtl',
                'question_types.schema_key',
                'question_types.column_per_row',
                DB::raw('question_type_orders.sort_order as sort_order'),
                DB::raw('COUNT(questions.id) as available_count'),
            ])
            ->get()
            ->values();

        $rows = QuestionTypeHeadingResolver::apply($rows, (int) $scope->pattern_id, (int) $scope->class_id, (int) $scope->subject_id);

        $columnSettings = SubjectiveColumnSetting::query()
            ->where('pattern_id', $scope->pattern_id)
            ->where('class_id', $scope->class_id)
            ->where('subject_id', $scope->subject_id)
            ->whereIn('question_type_id', $rows->pluck('id'))
            ->get(['question_type_id', 'columns', 'apply_to_both'])
            ->keyBy('question_type_id');

        $customItemsByType = collect($customLayout['items'] ?? [])->keyBy('questionTypeId');
        $sections = $rows->map(fn ($row, int $index) => [
            'id' => 'sec_'.str_pad((string) ($index + 1), 3, '0', STR_PAD_LEFT),
            'questionTypeId' => (int) $row->id,
            'category' => (bool) $row->is_objective ? 'Objective Questions' : 'Subjective Questions',
            'sortOrder' => $customItemsByType->get((int) $row->id)['itemOrder']
                ?? ($row->sort_order === null ? null : (int) $row->sort_order),
            'title' => $this->localizedLabel(
                $this->visibleQuestionTypeLabel($row->name),
                $this->visibleQuestionTypeLabel($row->name_ur),
                $displayMedium,
            ),
            'titleEnglish' => $this->visibleQuestionTypeLabel($row->name),
            'titleUrdu' => $this->visibleQuestionTypeLabel($row->name_ur),
            'heading' => $this->localizedLabel(
                $this->visibleQuestionTypeLabel($row->heading_en),
                $this->visibleQuestionTypeLabel($row->heading_ur),
                $displayMedium,
            ) ?: $this->localizedLabel(
                $this->visibleQuestionTypeLabel($row->name),
                $this->visibleQuestionTypeLabel($row->name_ur),
                $displayMedium,
            ),
            'headingEnglish' => $this->visibleQuestionTypeLabel($row->heading_en ?: $row->name),
            'headingUrdu' => $this->visibleQuestionTypeLabel($row->heading_ur ?: $row->name_ur),
            'availableCount' => (int) $row->available_count,
            'columnPerRow' => (bool) $row->is_objective || ($displayMedium === 'Both' && ! $columnSettings->get($row->id)?->apply_to_both)
                ? 1
                : (int) ($columnSettings->get($row->id)?->columns ?? 1),
            'questionTextRtl' => (bool) $row->question_text_rtl,
            'layoutNumberGroup' => $customItemsByType->get((int) $row->id)['numberGroup'] ?? null,
            'layoutItemOrder' => $customItemsByType->get((int) $row->id)['itemOrder'] ?? null,
            'layoutOrGroupId' => $customItemsByType->get((int) $row->id)['orGroupId'] ?? null,
        ]);

        $availableSubjectiveTypeIds = $rows
            ->filter(fn ($row) => ! (bool) $row->is_objective)
            ->pluck('id')
            ->map(fn ($id) => (int) $id);

        $pairableTypeIds = $customLayout === null
            ? $availableSubjectiveTypeIds->diff($this->federalSingleQuestionTypeIds($scope))
            : $availableSubjectiveTypeIds;

        $groups = $customLayout !== null ? collect($customLayout['orGroups']) : QuestionTypeOrGroup::query()
            ->with('members')
            ->where('pattern_id', (int) $scope->pattern_id)
            ->where('class_id', (int) $scope->class_id)
            ->where('subject_id', (int) $scope->subject_id)
            ->where('is_active', true)
            ->orderBy('id')
            ->get()
            ->filter(fn (QuestionTypeOrGroup $group) => $group->members->isNotEmpty()
                && $group->members->every(
                    fn ($member) => $pairableTypeIds->contains($member->question_type_id),
                ))
            ->map(fn (QuestionTypeOrGroup $group) => [
                'id' => $group->id,
                'questionTypeIds' => $group->members
                    ->sortBy('sort_order')
                    ->pluck('question_type_id')
                    ->map(fn ($id) => (int) $id)
                    ->values()
                    ->all(),
            ])
            ->values();

        return response()->json([
            'sections' => $sections,
            'groups' => $groups,
            'multipart' => $this->multipartSetting($scope, $availableSubjectiveTypeIds),
            'paperSectioning' => $customLayout['sectioning'] ?? $this->paperSectioning($scope),
        ]);
    }

    private function federalSingleQuestionTypeIds(object $scope): array
    {
        return $this->federalSubjectAssignment($scope)?->federal_single_question_type_ids ?? [];
    }

    private function federalSubjectAssignment(object $scope): ?ClassSubject
    {
        if (! PaperLayoutAssignment::query()
            ->where('pattern_id', $scope->pattern_id)
            ->where('class_id', $scope->class_id)
            ->where('paper_layout', PaperLayoutRegistry::FEDERAL_BOARD)
            ->exists()) {
            return null;
        }

        return ClassSubject::query()
            ->where('pattern_id', $scope->pattern_id)
            ->where('class_id', $scope->class_id)
            ->where('subject_id', $scope->subject_id)
            ->first(['federal_single_question_type_ids', 'federal_optional_or_question_type_ids']);
    }

    private function customPaperLayout(object $scope): ?array
    {
        $layout = CustomPaperLayout::query()
            ->with('sections.items')
            ->where('pattern_id', (int) $scope->pattern_id)
            ->where('class_id', (int) $scope->class_id)
            ->where('subject_id', (int) $scope->subject_id)
            ->where('is_active', true)
            ->first();

        if ($layout === null) {
            return null;
        }

        $items = $layout->sections->flatMap(fn ($section, int $sectionIndex) => $section->items->map(
            fn ($item, int $itemIndex) => [
                'questionTypeId' => (int) $item->question_type_id,
                'numberGroup' => $item->shared_number_group === null
                    ? null
                    : "custom:{$layout->id}:number:{$item->shared_number_group}",
                'itemOrder' => ($sectionIndex * 1000) + $itemIndex,
                'orGroup' => $item->or_group,
                'orGroupId' => $item->or_group === null
                    ? null
                    : -(($layout->id * 100000) + $item->or_group),
                'sectionIndex' => $sectionIndex,
            ],
        ))->values();

        return [
            'items' => $items->all(),
            'orGroups' => $items->whereNotNull('orGroup')->groupBy('orGroup')->map(
                fn ($members) => [
                    'id' => $members->first()['orGroupId'],
                    'questionTypeIds' => $members->pluck('questionTypeId')->values()->all(),
                ],
            )->values()->all(),
            'sectioning' => [
                'active' => true,
                'groups' => $layout->sections->map(fn ($section) => [
                    'id' => $section->id,
                    'questionTypeIds' => $section->items->pluck('question_type_id')->map(fn ($id) => (int) $id)->values()->all(),
                ])->values()->all(),
                'custom' => true,
            ],
        ];
    }

    private function paperSectioning(object $scope): array
    {
        $sectionScope = PaperQuestionSectionScope::query()
            ->where('pattern_id', (int) $scope->pattern_id)
            ->where('class_id', (int) $scope->class_id)
            ->where('subject_id', (int) $scope->subject_id)
            ->where('is_active', true)
            ->first();

        if ($sectionScope === null) {
            return ['active' => false, 'groups' => []];
        }

        $groups = PaperQuestionSection::query()
            ->with('members:id,section_id,question_type_id,sort_order')
            ->where('pattern_id', (int) $scope->pattern_id)
            ->where('class_id', (int) $scope->class_id)
            ->where('subject_id', (int) $scope->subject_id)
            ->orderBy('sort_order')
            ->get()
            ->map(fn (PaperQuestionSection $section) => [
                'id' => $section->id,
                'labelEnglish' => $section->label_en,
                'labelUrdu' => $section->label_ur,
                'questionTypeIds' => $section->members
                    ->pluck('question_type_id')
                    ->map(fn ($id) => (int) $id)
                    ->values()
                    ->all(),
            ])
            ->values()
            ->all();

        return [
            'active' => true,
            'groups' => $groups,
            'showObjectiveSection' => $sectionScope->show_objective_section,
            'objectiveLabelEnglish' => $sectionScope->objective_label_en,
            'objectiveLabelUrdu' => $sectionScope->objective_label_ur,
        ];
    }

    private function multipartSetting(object $scope, $availableSubjectiveTypeIds): ?array
    {
        $setting = MultipartQuestionSetting::query()
            ->where('pattern_id', (int) $scope->pattern_id)
            ->where('class_id', (int) $scope->class_id)
            ->where('subject_id', (int) $scope->subject_id)
            ->where('is_active', true)
            ->first();

        if ($setting === null) {
            return null;
        }

        $typeIds = collect($setting->part_type_ids ?? [])
            ->map(fn ($id) => (int) $id)
            ->filter(fn (int $id) => $availableSubjectiveTypeIds->contains($id))
            ->values();

        if ($typeIds->isEmpty()) {
            return null;
        }

        $types = QuestionType::query()
            ->whereIn('id', $typeIds)
            ->get(['id', 'name', 'name_ur', 'heading_en', 'heading_ur', 'question_text_rtl'])
            ->keyBy('id');

        $types = QuestionTypeHeadingResolver::apply($types, (int) $scope->pattern_id, (int) $scope->class_id, (int) $scope->subject_id);

        return [
            'id' => $setting->id,
            'maxParts' => min(5, max(2, (int) $setting->max_parts)),
            'choiceCount' => min($typeIds->count(), max(1, (int) $setting->choice_count)),
            'headingEnglish' => $setting->heading_en,
            'headingUrdu' => $setting->heading_ur,
            'partTypes' => $typeIds->map(fn (int $id) => [
                'id' => $id,
                'name' => $types->get($id)?->name,
                'nameUrdu' => $types->get($id)?->name_ur,
                'headingEnglish' => $types->get($id)?->heading_en,
                'headingUrdu' => $types->get($id)?->heading_ur,
                'questionTextRtl' => (bool) $types->get($id)?->question_text_rtl,
            ])->filter(fn ($type) => $type['name'] !== null)->values()->all(),
        ];
    }

    public function questions(Request $request): JsonResponse
    {
        [$chapterIds, $validTopicIds, $sources, $difficulties, $requestedMedium, $scope] = $this->questionScope($request);
        $data = $request->validate([
            'question_type_id' => ['required', 'integer', 'exists:question_types,id'],
        ]);

        if ($sources->isEmpty()) {
            return response()->json(['questions' => []]);
        }

        $displayMedium = $requestedMedium ?? $this->subjectMediumForChapters($chapterIds);
        $canViewSubjectiveAnswers = SubjectiveAnswerAccess::allows(auth()->user());
        $questions = $this->scopedQuestionsQuery($chapterIds, $validTopicIds, $sources, $scope, $difficulties)
            ->where('questions.question_type_id', $data['question_type_id'])
            ->with([
                'questionType',
                'chapter:id,name,name_ur,chapter_number',
                'topic:id,name,name_ur',
                'options',
            ])
            ->orderBy('questions.chapter_id')
            ->orderBy('questions.topic_id')
            ->orderBy('questions.sort_order')
            ->orderBy('questions.id')
            ->get();
        $effectiveType = $questions->isEmpty()
            ? null
            : QuestionTypeHeadingResolver::one(
                $questions->first()->questionType,
                (int) $scope->pattern_id,
                (int) $scope->class_id,
                (int) $scope->subject_id,
            );
        $questions = $questions
            ->map(function (Question $question) use ($displayMedium, $canViewSubjectiveAnswers, $effectiveType) {
                $questionType = QuestionTypeSchemaRegistry::typeForQuestion(
                    $question,
                    $effectiveType ?? $question->questionType,
                );
                $content = QuestionTypeSchemaRegistry::contentFromQuestion(
                    $question,
                    $questionType,
                );
                $schema = QuestionTypeSchemaRegistry::resolve(
                    $questionType->schema_key,
                    $questionType->is_objective,
                    [
                        'objective_type_id' => $questionType->objective_type_id,
                        'have_description' => $questionType->have_description,
                        'have_answer' => $questionType->have_answer,
                    ],
                );
                $includeAnswers = (bool) $question->questionType->is_objective
                    || $canViewSubjectiveAnswers;

                $summaryEn = $this->localizedQuestionSummary($question, $content, 'en', $includeAnswers);
                $summaryUr = $this->localizedQuestionSummary($question, $content, 'ur', $includeAnswers);

                if (! $includeAnswers) {
                    $content = SubjectiveAnswerAccess::redactQuestionContent($content);
                }

                return [
                    'id' => $question->id,
                    'summaryText' => $this->localizedLabel(
                        $summaryEn,
                        $summaryUr,
                        $displayMedium,
                        QuestionTypeSchemaRegistry::summarize(
                            $effectiveType,
                            $content,
                        ),
                    ),
                    'summaryTextEn' => $summaryEn,
                    'summaryTextUr' => $summaryUr,
                    'descriptionTextEn' => $question->questionType->is_objective ? null : $question->description_en,
                    'descriptionTextUr' => $question->questionType->is_objective ? null : $question->description_ur,
                    'medium' => $displayMedium,
                    'verseLayout' => $question->questionType->is_objective ? false : match ($content['verse_layout_override'] ?? null) {
                        'on' => true,
                        'off' => false,
                        default => $question->questionType->usesVerseLayout(),
                    },
                    'schemaKey' => $schema['key'],
                    'isObjective' => (bool) $question->questionType->is_objective,
                    'optionsOnly' => (bool) $question->questionType->options_only,
                    'content' => $content,
                    'source' => $question->source,
                    'sourceLabel' => Question::sourceLabel($question->source),
                    'difficulty' => $question->difficulty,
                    'chapter' => [
                        'id' => $question->chapter->id,
                        'name' => $this->localizedLabel(
                            $question->chapter->name,
                            $question->chapter->name_ur,
                            $displayMedium,
                        ),
                        'nameEng' => $question->chapter->name,
                        'nameUr' => $question->chapter->name_ur,
                        'chapterNumber' => $question->chapter->chapter_number,
                    ],
                    'topic' => $question->topic
                        ? [
                            'id' => $question->topic->id,
                            'name' => $this->localizedLabel(
                                $question->topic->name,
                                $question->topic->name_ur,
                                $displayMedium,
                            ),
                            'nameEng' => $question->topic->name,
                            'nameUr' => $question->topic->name_ur,
                        ]
                        : null,
                ];
            })
            ->values();

        return response()->json(['questions' => $questions]);
    }

    private function questionScope(Request $request): array
    {
        $data = $request->validate([
            'chapter_ids' => ['required', 'array', 'min:1'],
            'chapter_ids.*' => ['integer', 'exists:chapters,id'],
            'topic_ids' => ['array'],
            'topic_ids.*' => ['integer', 'exists:topics,id'],
            'sources' => ['array'],
            'sources.*' => ['string', Rule::in(Question::sourceValues())],
            'difficulties' => ['array'],
            'difficulties.*' => ['string', Rule::in(Question::difficultyValues())],
            'medium' => ['nullable', Rule::in(['English', 'Urdu', 'Both'])],
        ]);

        $chapterIds = collect($data['chapter_ids'])->map(fn ($id) => (int) $id)->unique()->values();

        $access = AppUserAccess::resolve(auth()->user());
        $allowedChapters = DB::table('chapters')
            ->whereIn('id', $chapterIds)
            ->where('status', 1)
            ->get(['id', 'pattern_id', 'class_id', 'subject_id'])
            ->filter(fn ($row) => AppUserAccess::allowsSubject(
                $access,
                (int) $row->pattern_id,
                (int) $row->class_id,
                (int) $row->subject_id,
            ) && AppUserAccess::allowsChapter($access, (int) $row->pattern_id, (int) $row->class_id, (int) $row->subject_id, (int) $row->id))
            ->values();
        $allowedChapterIds = $allowedChapters->pluck('id')->map(fn ($id) => (int) $id);

        abort_if($allowedChapterIds->count() !== $chapterIds->count(), 403);

        $scopeKeys = $allowedChapters
            ->map(fn ($row) => "{$row->pattern_id}:{$row->class_id}:{$row->subject_id}")
            ->unique()
            ->values();
        abort_unless($scopeKeys->count() === 1, 422, 'Select chapters from one pattern, class, and subject.');
        $scope = $allowedChapters->first();
        $smartExcluded = SmartSyllabus::excludedForScope(
            (int) $scope->pattern_id, (int) $scope->class_id, (int) $scope->subject_id,
        );
        abort_if($chapterIds->intersect($smartExcluded['chapters'])->isNotEmpty(), 403);

        $topicIds = collect($data['topic_ids'] ?? [])
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values();
        $sources = collect($data['sources'] ?? [])
            ->filter(fn ($source) => in_array($source, Question::sourceValues(), true))
            ->values();
        $difficulties = collect($data['difficulties'] ?? [])
            ->filter(fn ($value) => in_array($value, Question::difficultyValues(), true))
            ->values();
        $requestedMedium = $data['medium'] ?? null;
        $validTopicIds = $topicIds->isEmpty()
            ? collect()
            : DB::table('topics')
                ->whereIn('id', $topicIds)
                ->whereIn('chapter_id', $chapterIds)
                ->pluck('id');
        abort_if($topicIds->intersect($smartExcluded['topics'])->isNotEmpty(), 403);

        abort_if($validTopicIds->contains(fn ($id) => ! AppUserAccess::allowsTopic(
            $access, (int) $scope->pattern_id, (int) $scope->class_id, (int) $scope->subject_id, (int) $id,
        )), 403);

        return [$chapterIds, $validTopicIds, $sources, $difficulties, $requestedMedium, $scope];
    }

    private function subjectMediumForChapters($chapterIds): string
    {
        $scope = Chapter::query()
            ->whereIn('id', $chapterIds)
            ->first(['pattern_id', 'class_id', 'subject_id']);

        return $scope
            ? SubjectMediumResolver::resolve(
                (int) $scope->pattern_id,
                (int) $scope->class_id,
                (int) $scope->subject_id,
            )
            : 'Both';
    }

    private function localizedQuestionSummary(
        Question $question,
        array $content,
        string $locale,
        bool $includeAnswers = true,
    ): ?string {
        if ((bool) $question->questionType->options_only) {
            return null;
        }

        $attributes = [
            "statement_{$locale}",
            "description_{$locale}",
        ];

        if ($includeAnswers) {
            $attributes[] = "answer_{$locale}";
        }

        foreach ($attributes as $attribute) {
            $value = trim((string) $question->{$attribute});
            if ($value !== '') {
                return $value;
            }
        }

        return $this->firstLocalizedContentValue($content, "_{$locale}", $includeAnswers);
    }

    private function firstLocalizedContentValue(
        array $content,
        string $suffix,
        bool $includeAnswers = true,
    ): ?string {
        foreach ($content as $key => $value) {
            if (! $includeAnswers && is_string($key) && preg_match('/^(?:answer|correct)(?:_|$)|^is_correct$/i', $key) === 1) {
                continue;
            }

            if (is_string($key) && str_ends_with($key, $suffix) && ! is_array($value)) {
                $normalized = trim((string) $value);
                if ($normalized !== '') {
                    return $normalized;
                }
            }
        }

        foreach ($content as $value) {
            if (is_array($value)) {
                $localized = $this->firstLocalizedContentValue($value, $suffix, $includeAnswers);
                if ($localized !== null) {
                    return $localized;
                }
            }
        }

        return null;
    }

    private function visibleQuestionTypeLabel(mixed $value): string
    {
        $label = trim((string) $value);
        $schemaKeys = array_map(
            'strtolower',
            array_keys(QuestionTypeSchemaRegistry::definitions()),
        );

        return in_array(strtolower($label), $schemaKeys, true) ? '' : $label;
    }

    private function localizedLabel(
        mixed $english,
        mixed $urdu,
        string $medium,
        string $fallback = '',
    ): string {
        $english = trim((string) $english);
        $urdu = trim((string) $urdu);

        if ($medium === 'English') {
            return $english !== '' ? $english : ($urdu !== '' ? $urdu : $fallback);
        }

        if ($medium === 'Urdu') {
            return $urdu !== '' ? $urdu : ($english !== '' ? $english : $fallback);
        }

        if ($english !== '' && $urdu !== '' && $english !== $urdu) {
            return "{$english} / {$urdu}";
        }

        return $english !== '' ? $english : ($urdu !== '' ? $urdu : $fallback);
    }

    private function scopedQuestionsQuery($chapterIds, $validTopicIds, $sources, $scope, $difficulties = null)
    {
        $access = AppUserAccess::resolve(auth()->user());
        $smartExcluded = SmartSyllabus::excludedForScope(
            (int) $scope->pattern_id, (int) $scope->class_id, (int) $scope->subject_id,
        );
        $query = Question::query()
            ->whereIn('questions.chapter_id', $chapterIds)
            ->where('questions.status', 1)
            ->whereIn('questions.source', $sources)
            ->when($smartExcluded['topics'] !== [], fn ($query) => $query->where(
                fn ($query) => $query->whereNull('questions.topic_id')->orWhereNotIn('questions.topic_id', $smartExcluded['topics']),
            ))
            ->when($validTopicIds->isNotEmpty(), function ($query) use ($validTopicIds) {
                $query->where(function ($query) use ($validTopicIds) {
                    $query->whereIn('questions.topic_id', $validTopicIds)
                        ->orWhereNull('questions.topic_id');
                });
            });

        AppUserAccess::restrictQuestions($query, $access, (int) $scope->pattern_id, (int) $scope->class_id, (int) $scope->subject_id);

        if ($difficulties !== null && $difficulties->isNotEmpty()) {
            $query->whereIn('questions.difficulty', $difficulties);
        }

        return $query;
    }
}
