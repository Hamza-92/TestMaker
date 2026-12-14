<?php

namespace App\Http\Controllers\Customer;

use App\Enums\TeacherPermission;
use App\Http\Controllers\Controller;
use App\Models\QatPaper;
use App\Support\AppUserAccess;
use App\Support\Qat\QatAccess;
use App\Support\Qat\QatMonthlySyllabus;
use App\Support\Qat\QatPaperBuilder;
use App\Support\Qat\QatQuestionTypeRules;
use App\Support\Qat\QatTotalMarks;
use App\Support\Qat\QatTrial;
use App\Support\Qat\QatTypeMarkPaper;
use App\Support\SubscriptionQuestionQuota;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class QatPaperController extends Controller
{
    public function questions(Request $request, QatPaperBuilder $builder): JsonResponse
    {
        $data = $request->validate([
            'subject_id' => ['required', 'integer'],
            'syllabus' => ['required', 'in:custom,qat'],
            'chapter_ids' => ['array', 'max:200'],
            'chapter_ids.*' => ['integer', 'distinct'],
            'months' => ['array', 'max:1'],
            'months.*' => ['integer', 'between:1,12', 'distinct'],
            'type_id' => ['nullable', 'integer'],
            'q' => ['nullable', 'string', 'max:150'],
            'include_questions' => ['nullable', 'boolean'],
        ]);
        $this->validateSyllabus($data);
        [$subject, $chapters, $access] = $builder->resolve(
            $request->user(), (int) $data['subject_id'], $data['syllabus'],
            $data['chapter_ids'] ?? [], $data['months'] ?? [],
        );
        $rules = QatQuestionTypeRules::forSubject((int) $subject->id);
        $query = $builder->withTypeOrder(
            $builder->questionQuery($subject, $chapters->pluck('id')->all(), $access, $rules),
            $subject,
        );
        $includeQuestions = $data['include_questions'] ?? true;
        if ($subject->medium === 'Both') {
            $types = $builder->orderByType((clone $query)
                ->select('question.question_type_id as id', 'type.name', 'type.is_objective')
                ->selectRaw('count(*) as total')
                ->groupBy('question.question_type_id', 'type.id', 'type.name', 'type.is_objective', 'type_order.sort_order'))
                ->get();
            $questions = $includeQuestions
                ? $builder->orderByType((clone $query)
                    ->when(isset($data['type_id']), fn ($query) => $query->where('question.question_type_id', $data['type_id']))
                    ->when(filled($data['q'] ?? null), fn ($query) => $query->where('question.question_data', 'like', '%'.$data['q'].'%')))
                    ->orderBy('question.id')
                    ->get($builder->questionColumns())
                    ->map(fn ($question) => $builder->presentQuestion($question))
                : collect();
        } else {
            $pool = $builder->availableQuestions($builder->orderByType($query)->orderBy('question.id'), $subject->medium);
            $types = $pool->groupBy('question_type_id')->map(fn ($rows, $id) => (object) [
                'id' => $id,
                'name' => $rows->first()->type_name,
                'is_objective' => $rows->first()->is_objective,
                'total' => $rows->count(),
            ])->values();
            $questions = $includeQuestions
                ? $pool->when(isset($data['type_id']), fn ($rows) => $rows->where('question_type_id', $data['type_id']))
                    ->map(fn ($question) => $builder->presentQuestion($question))
                    ->when(filled($data['q'] ?? null), fn ($rows) => $rows->filter(
                        fn ($question) => mb_stripos(json_encode($question, JSON_UNESCAPED_UNICODE), $data['q']) !== false,
                    ))->values()
                : collect();
        }

        $typeRanks = $builder->customTypeRanks($subject, $rules);
        if ($typeRanks !== null) {
            $types = $types->sortBy(fn ($type) => $typeRanks[$type->id] ?? PHP_INT_MAX)->values();
            $questions = $questions->sortBy(fn ($question) => $typeRanks[$question['question_type_id']] ?? PHP_INT_MAX)->values();
        }
        $availableTypeIds = $types->pluck('id')->map(fn ($id) => (int) $id)->all();
        $availableAnchors = array_map(fn ($group) => $group['type_ids'][0], array_filter(
            $rules->groups, fn ($group) => array_intersect($group['type_ids'], $availableTypeIds) !== [],
        ));

        return response()->json([
            'medium' => $subject->medium,
            'hidden_type_ids' => $rules->hiddenTypeIds,
            'random_or_groups' => $rules->randomGroups,
            'auto_or_groups' => $rules->groups,
            'type_order' => $typeRanks === null ? null : array_values(array_intersect(
                array_keys($typeRanks), [...$availableTypeIds, ...$availableAnchors],
            )),
            'types' => $types->map(fn ($type) => [
                'id' => (int) $type->id,
                'name' => $type->name ?: 'Question type '.$type->id,
                'is_objective' => (bool) $type->is_objective,
                'total' => (int) $type->total,
                'marks' => $rules->marks((int) $type->id, (bool) $type->is_objective),
                'or_partner_id' => in_array($rules->partner((int) $type->id), $availableTypeIds, true)
                    ? $rules->partner((int) $type->id) : null,
            ]),
            'questions' => [
                'data' => $questions,
                'total' => $questions->count(),
            ],
            'chapters' => $chapters->map(fn ($chapter) => [
                'id' => (int) $chapter->id,
                'name' => $chapter->name,
            ]),
        ]);
    }

    public function store(Request $request, QatPaperBuilder $builder): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'mode' => ['required', 'in:auto,manual'],
            'selection_method' => ['nullable', 'in:manual,template'],
            'class_ids' => ['required', 'array', 'size:1'],
            'class_ids.*' => ['required', 'integer', 'distinct'],
            'subject_id' => ['required', 'integer'],
            'syllabus' => ['required', 'in:custom,qat'],
            'chapter_ids' => ['array', 'max:200'],
            'chapter_ids.*' => ['integer', 'distinct'],
            'months' => ['array', 'max:1'],
            'months.*' => ['integer', 'between:1,12', 'distinct'],
            'minutes' => ['nullable', 'integer', 'between:10,240'],
            'template_id' => ['nullable', 'integer'],
            'variants' => ['nullable', 'integer', 'between:1,2'],
            'allow_repeat' => ['nullable', 'boolean'],
            'past_paper' => ['nullable', 'boolean'],
            'sections' => ['array', 'list', 'max:20'],
            'sections.*.question_type_id' => ['required', 'integer'],
            'sections.*.quantity' => ['required', 'integer', 'between:1,100'],
            'sections.*.required_questions' => ['sometimes', 'required', 'integer', 'between:1,100'],
            ...QatTotalMarks::SECTION_RULES,
            ...QatQuestionTypeRules::PAIR_RULES,
            ...QatQuestionTypeRules::AUTO_CHOICE_RULES,
            'manual_questions' => ['array', 'max:200'],
            'manual_questions.*.id' => ['required', 'integer', 'distinct'],
            'manual_questions.*.marks' => ['required', 'numeric', 'between:0.01,20'],
        ]);
        $this->validateSyllabus($data);
        $user = $request->user();
        [$subject, $chapters, $access] = $builder->resolve(
            $user, (int) $data['subject_id'], $data['syllabus'],
            $data['chapter_ids'] ?? [], $data['months'] ?? [],
        );
        $rules = QatQuestionTypeRules::forSubject((int) $subject->id);
        $template = null;
        $templateSections = [];
        $managed = false;
        $usesTemplate = $data['mode'] === 'auto' || ($data['selection_method'] ?? 'manual') === 'template';
        if ($usesTemplate) {
            if (! empty($data['template_id'])) {
                $template = DB::table('qat_paper_templates')
                    ->where('id', $data['template_id'] ?? 0)
                    ->where('qat_subject_id', $subject->id)
                    ->where('status', true)->first();
                if (! $template) {
                    throw ValidationException::withMessages(['template_id' => 'Select an active template for this QAT book.']);
                }
                $stored = json_decode($template->sections, true) ?: [];
                $objective = DB::table('question_types')->whereIn('id', array_column($stored, 'question_type_id'))->pluck('is_objective', 'id');
                $stored = $rules->resolveTemplateMarks($stored, $objective);
                $managed = isset($stored[0]['marks_type_id']);
                $templateSections = $rules->templateSections($stored, $managed || $data['mode'] === 'auto');
            }
            $data['sections'] = $data['sections'] ?? $rules->visibleTemplateSections($templateSections, $managed || $data['mode'] === 'auto');
            if ($managed) {
                $templateTypes = collect($templateSections)->keyBy('question_type_id');
                $objective = DB::table('question_types')->whereIn('id', array_column($data['sections'], 'question_type_id'))->pluck('is_objective', 'id');
                $data['sections'] = array_map(function ($section) use ($templateTypes, $rules, $objective) {
                    $type = (int) $section['question_type_id'];
                    $configured = $templateTypes->get($type);
                    unset($section['marks_mode']);

                    return [...$section, 'marks_type_id' => $configured['marks_type_id'] ?? $type,
                        'marks' => $configured['marks'] ?? $rules->marks($type, (bool) $objective->get($type))];
                }, $data['sections']);
            }
            $data['minutes'] = $data['minutes'] ?? $template?->minutes;
        }
        if (empty($data['minutes'])) {
            throw ValidationException::withMessages(['minutes' => 'Enter the paper duration.']);
        }
        $classIds = array_values(array_unique(array_map('intval', $data['class_ids'])));
        if (! in_array((int) $subject->class_id, $classIds, true)) {
            throw ValidationException::withMessages(['class_ids' => 'The paper class must be selected.']);
        }
        $month = $subject->syllabus_month ?? null;
        $allowedClasses = QatMonthlySyllabus::query('qat_subjects', 'subject', $month, 'subject')
            ->joinSub(QatMonthlySyllabus::query('qat_classes', 'class', $month, 'classes'), 'class', 'class.id', '=', 'subject.qat_class_id')
            ->whereIn('class.id', $classIds)
            ->where('class.status', true)->where('subject.status', true)
            ->get(['class.id', 'class.source_class_id', 'subject.source_pattern_id', 'subject.subject_id'])
            ->filter(fn ($row) => $user->isSchoolOwner() || AppUserAccess::allowsSubject(
                $access, (int) $row->source_pattern_id, (int) $row->source_class_id, (int) $row->subject_id,
            ))->pluck('id')->unique();
        if ($allowedClasses->count() !== count($classIds)) {
            throw ValidationException::withMessages(['class_ids' => 'Some selected classes are unavailable.']);
        }

        $pool = $builder->availableQuestions(
            $builder->questionQuery($subject, $chapters->pluck('id')->all(), $access, $rules),
            $subject->medium,
        )->keyBy('id');
        $typeIds = $pool->pluck('question_type_id')->map(fn ($id) => (int) $id)->unique()->all();
        $customTypeRanks = $builder->customTypeRanks($subject, $rules);
        $requestedPairs = $managed ? [] : ($data['or_pairs'] ?? []);
        if ($data['mode'] === 'auto') {
            $randomMembers = array_merge([], ...array_column($rules->randomGroups, 'type_ids'));
            $requestedPairs = array_filter($requestedPairs, fn ($pair) => array_intersect(
                [$pair['type_id'], $pair['partner_id']], $randomMembers,
            ) === []);
        }
        $pairs = $rules->validatePairs($requestedPairs, $typeIds);
        $layout = DB::table('qat_subjects')->where('id', $subject->id)
            ->first(['paper_section_layout', 'hidden_type_headings', 'heading_text_overrides']);
        $headingOverrides = json_decode($layout?->heading_text_overrides ?? '[]', true) ?: [];
        $typeHeadings = $builder->typeHeadings($subject, $typeIds, $headingOverrides);
        $distribution = collect($data['sections'] ?? []);
        foreach ($distribution as $index => $section) {
            QatTotalMarks::validate($section, $index);
        }
        $autoGroups = collect();
        if ($data['mode'] === 'auto' || $managed) {
            $paired = [...array_column($pairs, 'type_id'), ...array_column($pairs, 'partner_id')];
            $groups = array_filter($rules->groups, fn ($group) => array_intersect($group['type_ids'], $paired) === []);
            $distribution = $rules->autoDistribution($distribution, $groups);
            $data['sections'] = $distribution->values()->all();
            $autoGroups = collect($groups)->mapWithKeys(fn ($group) => [
                $group['type_ids'][0] => $group,
            ]);
        }
        $isPefPattern = $template !== null
            && ($data['mode'] === 'auto' || $pairs === [])
            && (int) $data['minutes'] === (int) $template->minutes
            && $this->normalizedDistribution($data['sections']) === $this->normalizedDistribution($templateSections);
        $variants = $data['mode'] === 'auto' ? (int) ($data['variants'] ?? 1) : 1;
        $selectedOrChoices = $managed ? [] : $rules->validateAutoChoices($data['auto_or_choices'] ?? [], $autoGroups, $distribution, $variants);
        $expandedDistribution = $distribution;
        $partners = [];
        if ($usesTemplate) {
            $typesInDistribution = $distribution->pluck('question_type_id')->map(fn ($id) => (int) $id);
            foreach ($pairs as ['type_id' => $type, 'partner_id' => $partner]) {
                if (! $typesInDistribution->containsStrict($type) || $typesInDistribution->containsStrict($partner)) {
                    throw ValidationException::withMessages(['or_pairs' => 'Set the question distribution for the main type only in each OR pair.']);
                }
            }
            $partners = array_column($pairs, 'partner_id', 'type_id');
            $expandedDistribution = $distribution->concat($distribution
                ->filter(fn ($row) => isset($partners[$row['question_type_id']]))
                ->map(fn ($row, $index) => [
                    ...$row, 'question_type_id' => $partners[$row['question_type_id']], 'primary_index' => $index,
                ]));
        }
        $allowRepeat = $data['allow_repeat'] ?? false;
        [$totalPicks, $reserved] = $usesTemplate && ! $managed
            ? $this->planTotalMarks(
                $distribution, $autoGroups, $partners, $selectedOrChoices, $variants, $allowRepeat,
                $pool->except(array_column($data['mode'] === 'manual' ? ($data['manual_questions'] ?? []) : [], 'id')),
            )
            : [[], []];
        $prepared = [];
        $usedOrChoices = [];
        if ($managed) {
            if ($distribution->isEmpty() || $distribution->sum('quantity') > 100) {
                throw ValidationException::withMessages(['sections' => 'Choose up to 100 questions across the paper sections.']);
            }
            $prepared = (new QatTypeMarkPaper)->build($distribution, $autoGroups, $pool, $rules, $builder, $typeHeadings, $variants, $allowRepeat, $customTypeRanks);
        } elseif ($data['mode'] === 'auto') {
            if ($distribution->isEmpty() || collect($data['sections'])->sum('quantity') > 100) {
                throw ValidationException::withMessages(['sections' => 'Choose up to 100 questions across the paper sections.']);
            }
            $used = [];
            $poolByType = $pool->groupBy('question_type_id');
            foreach (range(1, $variants) as $variant) {
                $paperSections = [];
                $usedInPaper = [];
                foreach ($expandedDistribution as $block => $section) {
                    $typeId = (int) $section['question_type_id'];
                    $quantity = (int) $section['quantity'];
                    $required = (int) ($section['required_questions'] ?? $quantity);
                    if ($required < 1 || $required > $quantity) {
                        throw ValidationException::withMessages(['sections' => 'The required question count must be between 1 and the total for each section.']);
                    }
                    $group = $autoGroups->get($typeId);
                    $members = $group['type_ids'] ?? null;
                    $planned = $totalPicks[$variant][$section['primary_index'] ?? $block] ?? null;
                    $candidates = collect($members ?? [$typeId])->mapWithKeys(fn (int $member) => [
                        $member => $poolByType->get($member, collect())
                            ->reject(fn ($row) => isset($usedInPaper[(int) $row->id])
                                || isset($reserved[$allowRepeat ? $variant : 0][(int) $row->id])
                                || (! $allowRepeat && isset($used[(int) $row->id]))),
                    ]);
                    $selectedTypes = $planned !== null
                        ? ($members ? array_keys($planned) : [$typeId])
                        : ($selectedOrChoices[$block][$variant - 1] ?? (($group['random_pick'] ?? false)
                            ? $this->pickRandomOrTypes($candidates, $quantity, $allowRepeat ? 0 : $variants - $variant)
                            : ($members ?? [$typeId])));
                    if ($members) {
                        $usedOrChoices[$block][] = $selectedTypes;
                    }
                    $choices = [];
                    foreach ($selectedTypes as $member) {
                        $picked = $planned !== null
                            ? collect($planned[$member])
                            : $candidates->get($member)->shuffle()->take($quantity)
                                ->map(fn ($row) => ['question' => $row, 'marks' => (float) $section['marks']]);
                        if ($picked->count() !== $quantity) {
                            throw ValidationException::withMessages(['sections' => 'There are not enough eligible questions for every requested paper.']);
                        }
                        foreach ($picked as ['question' => $row]) {
                            $used[(int) $row->id] = true;
                            $usedInPaper[(int) $row->id] = true;
                        }

                        $choices[] = [
                            'question_type_id' => $member,
                            'title' => $picked->first()['question']->type_name ?: 'Question type '.$member,
                            ...($typeHeadings[$member] ?? []),
                            'required_questions' => $required,
                            'questions' => $picked->map(fn ($item) => [
                                ...$builder->presentQuestion($item['question'], true),
                                'marks' => $item['marks'],
                            ])->values()->all(),
                            ...($planned !== null ? ['marks_mode' => 'total'] : []),
                        ];
                    }
                    $paperSections[] = $members ? $builder->orGroupSection($typeId, $choices, $customTypeRanks) : $choices[0];
                }
                $prepared[] = $paperSections;
            }
        } else {
            $manual = $data['manual_questions'] ?? [];
            if ($manual === [] && $totalPicks === []) {
                throw ValidationException::withMessages(['manual_questions' => 'Choose at least one question.']);
            }
            $ids = array_map(fn ($item) => (int) $item['id'], $manual);
            if ($pool->only($ids)->count() !== count($ids)) {
                throw ValidationException::withMessages(['manual_questions' => 'Some selected questions are unavailable.']);
            }
            $groups = collect($manual)->groupBy(fn ($item) => $pool->get($item['id'])->question_type_id);
            $makeSection = fn ($items, $typeId) => [
                'question_type_id' => (int) $typeId,
                'title' => $pool->get($items->first()['id'])->type_name ?: 'Question type '.$typeId,
                ...($typeHeadings[(int) $typeId] ?? []),
                'questions' => $items->map(fn ($item) => [
                    ...$builder->presentQuestion($pool->get($item['id']), true),
                    'marks' => (float) $item['marks'],
                ])->values()->all(),
            ];
            if ($usesTemplate) {
                $autoFlatTypes = $expandedDistribution->filter(QatTotalMarks::isTotal(...))->pluck('question_type_id')
                    ->map(fn ($id) => (int) $id)->unique()->reject(fn ($id) => $groups->has($id));
                $submittedSections = $expandedDistribution->reject(fn ($section) => QatTotalMarks::isTotal($section)
                    || $autoFlatTypes->containsStrict((int) $section['question_type_id']));
                if ($expandedDistribution->isEmpty()
                    || (int) $submittedSections->sum('quantity') !== count($manual)) {
                    throw ValidationException::withMessages(['sections' => 'The selected questions must match the question distribution.']);
                }
                $paperSections = [];
                $taken = $reserved[$allowRepeat ? 1 : 0] ?? [];
                foreach ($expandedDistribution as $block => $section) {
                    $typeId = (int) $section['question_type_id'];
                    $quantity = (int) $section['quantity'];
                    $required = (int) ($section['required_questions'] ?? $section['quantity']);
                    if (QatTotalMarks::isTotal($section)) {
                        $items = collect($totalPicks[1][$section['primary_index'] ?? $block][$typeId])
                            ->map(fn ($item) => ['id' => (int) $item['question']->id, 'marks' => $item['marks']]);
                        $paperSections[] = [...$makeSection($items, $typeId), 'required_questions' => $required, 'marks_mode' => 'total'];

                        continue;
                    }
                    if ($autoFlatTypes->containsStrict($typeId)) {
                        $available = $pool->where('question_type_id', $typeId)
                            ->reject(fn ($row) => isset($taken[$row->id]))
                            ->shuffle()->take($quantity)
                            ->map(fn ($row) => ['id' => (int) $row->id, 'marks' => (float) $section['marks']]);
                        foreach ($available as $item) {
                            $taken[$item['id']] = true;
                        }
                    } else {
                        $available = $groups->get($typeId, collect());
                    }
                    $items = $available->filter(fn ($item) => abs((float) $item['marks'] - (float) $section['marks']) <= 0.00001)
                        ->take($quantity);
                    if ($required < 1 || $required > $quantity || $items->count() !== $quantity) {
                        throw ValidationException::withMessages(['sections' => 'The selected questions, required counts and marks must match the question distribution.']);
                    }
                    $groups->put($typeId, $available->except($items->keys()->all()));
                    $paperSections[] = [...$makeSection($items, $typeId), 'required_questions' => $required];
                }
                $prepared[] = $paperSections;
            } else {
                $prepared[] = $groups->map($makeSection)->values()->all();
            }
        }

        $typeRanks = $customTypeRanks ?? $builder->typeRanks($subject, $typeIds);
        foreach ($prepared as &$paperSections) {
            $paperSections = $builder->pairSections($paperSections, $pairs, $customTypeRanks);
            if (collect($paperSections)->sum(fn ($section) => count($section['questions'])) > 100) {
                throw ValidationException::withMessages(['sections' => 'Choose up to 100 questions across the paper sections.']);
            }
            if ($template === null) {
                usort($paperSections, fn ($left, $right) => ($typeRanks[$left['question_type_id']] ?? PHP_INT_MAX)
                    <=> ($typeRanks[$right['question_type_id']] ?? PHP_INT_MAX));
            }
        }
        unset($paperSections);

        $generationSettings = [
            'mode' => $data['mode'],
            'selection_method' => $usesTemplate ? 'template' : 'manual',
            'name' => trim($data['name']),
            'class_ids' => $classIds,
            'subject_id' => (int) $subject->id,
            'academic_year' => $subject->academic_year,
            'syllabus' => $data['syllabus'],
            'chapter_ids' => $chapters->pluck('id')->all(),
            'months' => $data['syllabus'] === 'qat' ? $data['months'] : [],
            'minutes' => (int) $data['minutes'],
            'template_id' => $template ? (int) $template->id : null,
            'or_pairs' => $pairs,
            'auto_or_choices' => collect($usedOrChoices)->map(fn ($choices, $block) => [
                'question_type_id' => (int) $distribution[$block]['question_type_id'],
                ...($distribution->where('question_type_id', $distribution[$block]['question_type_id'])->count() > 1 ? ['section_index' => $block] : []),
                'variants' => $choices,
            ])->values()->all(),
            'sections' => collect($data['sections'] ?? [])->map(fn ($section) => [
                'question_type_id' => (int) $section['question_type_id'],
                'quantity' => (int) $section['quantity'],
                'required_questions' => (int) ($section['required_questions'] ?? $section['quantity']),
                'marks' => (float) $section['marks'],
                ...(QatTotalMarks::isTotal($section) ? ['marks_mode' => 'total'] : []),
                ...(isset($section['marks_type_id']) ? ['marks_type_id' => $section['marks_type_id']] : []),
            ])->all(),
            'variants' => $variants,
            'allow_repeat' => (bool) ($data['allow_repeat'] ?? false),
            'past_paper' => (bool) ($data['past_paper'] ?? true),
            'manual_questions' => collect($data['manual_questions'] ?? [])->map(fn ($question) => [
                'id' => (int) $question['id'], 'marks' => (float) $question['marks'],
            ])->all(),
        ];
        $sectionLayout = json_decode($layout?->paper_section_layout ?? 'null', true);
        $hiddenTypeHeadings = json_decode($layout?->hidden_type_headings ?? '[]', true) ?: [];
        $papers = [];
        foreach ($prepared as $index => $sections) {
            $sections = array_map(function (array $section) use ($hiddenTypeHeadings): array {
                if (in_array((int) $section['question_type_id'], $hiddenTypeHeadings, true)) {
                    $section['hide_heading'] = true;
                }

                return $section;
            }, $sections);
            $name = trim($data['name']).(count($prepared) > 1 ? ' — Paper '.chr(65 + $index) : '');
            $questions = collect($sections)->flatMap(fn ($section) => $section['questions']);
            $papers[] = [
                'id' => null,
                'name' => $name,
                'mode' => $data['mode'],
                'class_ids' => $classIds,
                'class_name' => $subject->class_name,
                'subject_name' => $subject->subject_name,
                'total_marks' => round($usesTemplate
                    ? collect($sections)->sum(fn ($section) => QatTotalMarks::isTotal($section)
                        ? array_sum(array_column($section['questions'], 'marks'))
                        : (int) $section['required_questions'] * (float) ($section['questions'][0]['marks'] ?? 0))
                    : $questions->sum('marks'), 2),
                'question_count' => $questions->count(),
                'paper_data' => [
                    'medium' => $subject->medium,
                    'generation_settings' => $generationSettings,
                    'class_id' => (int) $subject->class_id,
                    'subject_id' => (int) $subject->id,
                    'academic_year' => $subject->academic_year,
                    'syllabus' => $data['syllabus'],
                    'months' => $data['syllabus'] === 'qat' ? $data['months'] : [],
                    'chapter_ids' => $chapters->pluck('id')->all(),
                    'chapters' => $chapters->map(fn ($chapter) => [
                        'id' => (int) $chapter->id,
                        'name' => $chapter->name,
                        'chapter_number' => $chapter->chapter_number !== null ? (int) $chapter->chapter_number : null,
                    ])->all(),
                    'minutes' => (int) $data['minutes'],
                    'is_pef_pattern' => $isPefPattern,
                    'template' => $template ? [
                        'id' => (int) $template->id,
                        'name' => $template->name,
                        'category' => $template->category,
                        'sections' => $templateSections,
                    ] : null,
                    'variant' => count($prepared) > 1 ? chr(65 + $index) : null,
                    'use_template_order' => $template !== null,
                    'sections' => $sections,
                    'answer_lines' => $rules->answerLines,
                    'section_layout' => ! empty($sectionLayout['is_active']) ? $sectionLayout : null,
                ],
            ];
        }

        $preview = (string) Str::uuid();
        $trialSchool = QatTrial::school($user);
        $finalTrialPreview = false;
        if ($trialSchool !== null) {
            $finalTrialPreview = QatTrial::charge($trialSchool, count($papers));
        } else {
            SubscriptionQuestionQuota::charge(
                $user,
                'qat_'.$preview,
                collect($prepared)->sum(fn ($sections) => collect($sections)
                    ->sum(fn ($section) => collect($section['questions'])->sum(fn ($question) => 1 + count($question['or_questions'] ?? (isset($question['or_question']) ? [$question['or_question']] : [])))
                        + collect($section['or_sections'] ?? [])->sum(fn ($alternative) => count($alternative['questions'])))),
                [
                    'source' => 'qat_generation',
                    'name' => trim($data['name']),
                    'class_name' => $subject->class_name,
                    'subject' => $subject->subject_name,
                    'pattern' => $subject->source_pattern_name,
                ],
            );
        }
        $request->session()->put('qat_preview', [
            'id' => $preview,
            'user_id' => (int) $user->id,
            'papers' => $papers,
            'trial_final' => $finalTrialPreview,
        ]);

        return response()->json([
            'preview_url' => route('customer.qat.previews.show', $preview),
            'final_trial_preview' => $finalTrialPreview,
        ], 201);
    }

    public function preview(Request $request, string $preview, QatPaperBuilder $builder): Response
    {
        $papers = $this->previewPapers($request, $preview);
        $finalTrialPreview = $request->session()->get('qat_preview.trial_final', false)
            && QatTrial::school($request->user()) !== null;
        $papers = array_map(fn ($paper) => [...$paper, 'paper_data' => $builder->withChapters($builder->withObjectiveAnswers($paper['paper_data']))], $papers);

        return Inertia::render('customer/qat/paper', [
            'paper' => $papers[0],
            'variants' => $papers,
            'previewId' => $preview,
            'backUrl' => $finalTrialPreview ? route('customer.qat.upgrade')
                : route('customer.qat.create', ['mode' => $papers[0]['mode'], 'preview' => $preview]),
            'finalTrialPreview' => $finalTrialPreview,
            'schoolDetails' => $this->schoolDetails($request),
        ]);
    }

    public function savePreview(Request $request, string $preview): JsonResponse
    {
        $papers = $this->previewPapers($request, $preview);
        $finalTrialPreview = $request->session()->get('qat_preview.trial_final', false)
            && QatTrial::school($request->user()) !== null;
        $userId = (int) $request->user()->id;
        $saved = DB::transaction(fn () => array_map(function (array $paper) use ($userId): QatPaper {
            return QatPaper::create([
                'user_id' => $userId,
                'name' => $paper['name'],
                'mode' => $paper['mode'],
                'class_ids' => $paper['class_ids'],
                'class_names' => $paper['class_name'],
                'subject_name' => $paper['subject_name'],
                'total_marks' => $paper['total_marks'],
                'question_count' => $paper['question_count'],
                'paper_data' => $paper['paper_data'],
            ]);
        }, $papers));
        $request->session()->forget('qat_preview');

        return response()->json([
            'paper_id' => $saved[0]->id,
            'paper_ids' => array_map(fn (QatPaper $paper) => $paper->id, $saved),
            'paper_url' => route('customer.qat.papers.show', $saved[0]),
            'stay_on_preview' => $finalTrialPreview,
        ], 201);
    }

    public function show(Request $request, QatPaper $qatPaper, QatPaperBuilder $builder): Response
    {
        abort_unless(in_array((int) $qatPaper->user_id, QatAccess::visiblePaperUserIds($request->user()), true), 403);

        $paperData = $qatPaper->paper_data;
        $sections = $paperData['sections'] ?? [];
        if (collect($sections)->contains(fn ($section) => ! array_key_exists('heading_en', $section) || ! array_key_exists('heading_ur', $section))) {
            $subject = DB::table('qat_subjects')->where('id', $paperData['subject_id'] ?? 0)
                ->first(['source_pattern_id', 'subject_id', 'class_id']);
            if ($subject !== null) {
                $subject->source_class_id = $subject->class_id;
                $headings = $builder->typeHeadings($subject, array_column($sections, 'question_type_id'));
                $paperData['sections'] = array_map(fn ($section) => [
                    ...$section,
                    'heading_en' => $section['heading_en'] ?? $headings[(int) $section['question_type_id']]['heading_en'] ?? null,
                    'heading_ur' => $section['heading_ur'] ?? $headings[(int) $section['question_type_id']]['heading_ur'] ?? null,
                ], $sections);
            }
        }

        return Inertia::render('customer/qat/paper', [
            'backUrl' => isset($paperData['generation_settings'])
                ? route('customer.qat.create', ['mode' => $qatPaper->mode, 'paper' => $qatPaper->id])
                : route('customer.qat.index'),
            'showAnswerKey' => $request->boolean('answer_key'),
            'paper' => [
                'id' => $qatPaper->id,
                'name' => $qatPaper->name,
                'mode' => $qatPaper->mode,
                'class_name' => $qatPaper->class_names,
                'subject_name' => $qatPaper->subject_name,
                'total_marks' => $qatPaper->total_marks,
                'question_count' => $qatPaper->question_count,
                'created_at' => $qatPaper->created_at?->toISOString(),
                'paper_data' => $builder->withChapters($builder->withObjectiveAnswers($paperData)),
            ],
            'schoolDetails' => $this->schoolDetails($request),
        ]);
    }

    public function destroy(Request $request, QatPaper $qatPaper): JsonResponse
    {
        $user = $request->user();
        abort_unless((int) $qatPaper->user_id === (int) $user->id
            && ($user->isSchoolOwner() || $user->hasTeacherPermission(TeacherPermission::ManageOwnPapers->value)), 403);

        $qatPaper->delete();

        return response()->json(['deleted' => true]);
    }

    private function normalizedDistribution(array $sections): array
    {
        return collect($sections)->map(fn ($section) => [
            'question_type_id' => (int) $section['question_type_id'],
            'quantity' => (int) $section['quantity'],
            'required_questions' => (int) ($section['required_questions'] ?? $section['quantity']),
            'marks' => (float) $section['marks'],
            'marks_mode' => QatTotalMarks::isTotal($section) ? 'total' : 'per_question',
        ])->values()->all();
    }

    private function planTotalMarks(
        Collection $distribution, Collection $groups, array $partners, array $selectedChoices,
        int $variants, bool $allowRepeat, Collection $pool,
    ): array {
        $blocks = [];
        foreach (range(1, $variants) as $variant) {
            foreach ($distribution as $index => $section) {
                if (! QatTotalMarks::isTotal($section)) {
                    continue;
                }
                $typeId = (int) $section['question_type_id'];
                $group = $groups->get($typeId);
                $types = $group['type_ids'] ?? (isset($partners[$typeId]) ? [$typeId, $partners[$typeId]] : [$typeId]);
                $explicit = $selectedChoices[$index][$variant - 1] ?? null;
                $choices = $explicit !== null ? [$explicit] : [$types];
                if ($explicit === null && ($group['random_pick'] ?? false)) {
                    $choices = [...$choices, ...collect($types)->shuffle()->map(fn ($id) => [$id])->all()];
                }
                $blocks[] = [
                    'section' => $section, 'number' => $index + 1, 'variant' => $variant,
                    'pool' => $allowRepeat ? $variant : 0, 'choices' => $choices,
                ];
            }
        }
        if ($blocks === []) {
            return [[], []];
        }

        $picks = [];
        $reserved = [];
        foreach ((new QatTotalMarks)->pick($blocks, $pool->groupBy('question_type_id')) as $index => $items) {
            $block = $blocks[$index];
            $picks[$block['variant']][$block['number'] - 1] = $items;
            foreach ($items as $choices) {
                foreach ($choices as $choice) {
                    $reserved[$block['pool']][(int) $choice['question']->id] = true;
                }
            }
        }

        return [$picks, $reserved];
    }

    private function pickRandomOrTypes(Collection $candidates, int $quantity, int $remainingVariants): array
    {
        $eligible = $candidates->filter(fn ($rows) => $rows->count() >= $quantity);
        $capacity = $eligible->sum(fn ($rows) => intdiv($rows->count(), $quantity));
        $maximum = min($eligible->count(), $capacity - $remainingVariants);
        if ($maximum < 1) {
            throw ValidationException::withMessages(['sections' => 'There are not enough eligible questions in the random OR group for every requested paper.']);
        }

        $selected = $eligible->keys()->shuffle()->take(random_int(1, $maximum))->all();

        return $eligible->keys()->intersect($selected)->values()->all();
    }

    private function schoolDetails(Request $request): array
    {
        $school = $request->user()->schoolOwner() ?? $request->user();

        return [
            'name' => $school->school_name ?: $school->name,
            'logo' => $school->logo,
        ];
    }

    private function validateSyllabus(array $data): void
    {
        if (($data['mode'] ?? null) === 'auto' && $data['syllabus'] !== 'qat') {
            throw ValidationException::withMessages(['syllabus' => 'Automatic QAT papers use the QAT monthly syllabus.']);
        }
        if (($data['mode'] ?? null) === 'manual' && $data['syllabus'] !== 'custom') {
            throw ValidationException::withMessages(['syllabus' => 'Manual QAT papers use the selected chapters.']);
        }
        if ($data['syllabus'] === 'custom' && empty($data['chapter_ids'])) {
            throw ValidationException::withMessages(['chapter_ids' => 'Select at least one chapter.']);
        }
        if ($data['syllabus'] === 'qat' && empty($data['months'])) {
            throw ValidationException::withMessages(['months' => 'Select at least one QAT month.']);
        }
    }

    private function previewPapers(Request $request, string $preview): array
    {
        $entry = $request->session()->get('qat_preview');
        abort_unless(is_array($entry) && ($entry['id'] ?? null) === $preview, 404);
        abort_unless((int) ($entry['user_id'] ?? 0) === (int) $request->user()->id, 403);

        return $entry['papers'];
    }
}
