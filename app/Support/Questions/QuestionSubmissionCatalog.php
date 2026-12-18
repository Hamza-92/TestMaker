<?php

namespace App\Support\Questions;

use App\Models\Chapter;
use App\Models\Medium;
use App\Models\Question;
use App\Support\AppUserAccess;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class QuestionSubmissionCatalog
{
    public function scopes(?array $access, bool $activeOnly = false, bool $withMedium = false): array
    {
        $activeOnly = $activeOnly || $access !== null;

        $chapterScopes = DB::table('chapters')
            ->select(['pattern_id', 'class_id', 'subject_id'])
            ->when($activeOnly, fn ($query) => $query->where('status', 1))
            ->distinct();

        return DB::query()->fromSub($chapterScopes, 'chapter_scopes')
            ->join('patterns', 'patterns.id', '=', 'chapter_scopes.pattern_id')
            ->join('classes', 'classes.id', '=', 'chapter_scopes.class_id')
            ->join('subjects', 'subjects.id', '=', 'chapter_scopes.subject_id')
            ->when($activeOnly, fn ($query) => $query->where('patterns.status', 1)
                ->where('classes.status', 1)->where('subjects.status', 1))
            ->select(['chapter_scopes.pattern_id', 'chapter_scopes.class_id', 'chapter_scopes.subject_id', 'patterns.name as pattern',
                'classes.name as class_name', 'subjects.name_eng as subject', 'subjects.name_ur as subject_ur'])
            ->when($withMedium, fn ($query) => $query
                ->leftJoin('class_subjects', fn ($join) => $join
                    ->on('class_subjects.pattern_id', 'chapter_scopes.pattern_id')
                    ->on('class_subjects.class_id', 'chapter_scopes.class_id')
                    ->on('class_subjects.subject_id', 'chapter_scopes.subject_id'))
                ->leftJoin('mediums', 'mediums.id', 'class_subjects.medium_id')
                ->addSelect('mediums.name as medium'))
            ->orderBy('patterns.sort_order')->orderBy('patterns.id')
            ->orderBy('classes.sort_order')->orderBy('classes.id')
            ->orderBy('subjects.name_eng')->orderBy('subjects.id')
            ->get()->filter(fn ($row) => $access === null
                || AppUserAccess::allowsSubject($access, (int) $row->pattern_id, (int) $row->class_id, (int) $row->subject_id))
            ->values()->all();
    }

    public function activeChapters(): Builder
    {
        return Chapter::query()->where('status', 1)
            ->whereRelation('pattern', 'status', 1)
            ->whereRelation('schoolClass', 'status', 1)
            ->whereRelation('subject', 'status', 1);
    }

    public function form(int $pattern, int $class, int $subject, ?array $access, ?int $existingTypeId = null): array
    {
        abort_unless($access === null || AppUserAccess::allowsSubject($access, $pattern, $class, $subject), 403);
        $chapters = $this->chapters($pattern, $class, $subject, $access);
        $firstChapter = $chapters->first();
        $subjectType = $firstChapter?->effectiveSubjectType();
        $typeIds = $access !== null && $firstChapter !== null ? $this->bankTypeIds($firstChapter) : null;
        if ($typeIds !== null && $existingTypeId !== null) {
            $typeIds[] = $existingTypeId;
        }

        return [
            'chapters' => $chapters->map(fn (Chapter $chapter) => [
                ...$chapter->only(['id', 'name', 'name_ur', 'chapter_number', 'group_name', 'group_heading', 'status']),
                'subject' => $chapter->subject->only(['id', 'name_eng', 'name_ur', 'status']) + ['subject_type' => $subjectType],
                'pattern' => $chapter->pattern->only(['id', 'name', 'short_name']),
                'class' => $chapter->schoolClass->only(['id', 'name']),
                'topics' => $subjectType === 'topic-wise'
                    ? $chapter->topics->map->only(['id', 'name', 'name_ur', 'status'])->values()
                    : [],
            ])->values(),
            'questionTypes' => $firstChapter === null ? [] : QuestionFormOptions::typesForScope($firstChapter, $typeIds),
            'mediumOptions' => Medium::query()->orderBy('name')->get(['id', 'name']),
            'sourceOptions' => collect(Question::sourceOptions())
                ->map(fn (string $label, string $value) => compact('value', 'label'))->values(),
        ];
    }

    public function bankTypeIds(Chapter $chapter): array
    {
        return Question::query()->whereHas('chapter', fn ($query) => $query
            ->where($chapter->only(['pattern_id', 'class_id', 'subject_id'])))
            ->distinct()->pluck('question_type_id')->map(fn ($id) => (int) $id)->all();
    }

    public function chapters(int $pattern, int $class, int $subject, ?array $access): Collection
    {
        if ($access !== null && ! AppUserAccess::allowsSubject($access, $pattern, $class, $subject)) {
            return collect();
        }

        $chapters = $this->activeChapters()
            ->where('pattern_id', $pattern)->where('class_id', $class)->where('subject_id', $subject)
            ->when($access !== null && AppUserAccess::chapterIds($access, $pattern, $class, $subject) !== null,
                fn ($query) => $query->whereIn('id', AppUserAccess::chapterIds($access, $pattern, $class, $subject)))
            ->with(['subject', 'pattern', 'schoolClass', 'topics' => fn ($query) => $query->where('status', 1)
                ->when($access !== null && AppUserAccess::topicIds($access, $pattern, $class, $subject) !== null,
                    fn ($query) => $query->whereIn('id', AppUserAccess::topicIds($access, $pattern, $class, $subject)))
                ->orderBy('sort_id')->orderBy('id')])
            ->orderBy('group_name')->orderBy('group_heading')
            ->orderBy('chapter_number')->orderBy('sort_id')->orderBy('id')->get();

        return $chapters;
    }
}
