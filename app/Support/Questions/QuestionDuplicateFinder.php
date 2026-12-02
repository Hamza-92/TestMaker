<?php

namespace App\Support\Questions;

use App\Models\Chapter;
use App\Models\Question;
use App\Models\QuestionType;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Str;

class QuestionDuplicateFinder
{
    public function scan(int $patternId, int $classId, int $subjectId): array
    {
        $questions = $this->questionsInScope($patternId, $classId, $subjectId);

        $scanned = 0;
        $firstMatches = [];
        $groups = [];

        foreach ($questions->lazyById(500) as $question) {
            $scanned++;
            $key = $this->signature($question);
            if ($key === null) {
                continue;
            }

            if (isset($firstMatches[$key])) {
                $groups[$key] ??= [$firstMatches[$key]];
                $groups[$key][] = $question->id;
            } else {
                $firstMatches[$key] = $question->id;
            }
        }

        $perPage = 20;
        $groupCount = count($groups);
        $page = min(LengthAwarePaginator::resolveCurrentPage(), max(1, (int) ceil($groupCount / $perPage)));
        $visible = array_slice($groups, ($page - 1) * $perPage, $perPage);
        $ids = array_merge([], ...array_values($visible));
        $rows = (clone $questions)->whereIntegerInRaw('id', $ids)
            ->addSelect(['chapter_id', 'topic_id', 'source', 'status'])
            ->with(['chapter:id,name', 'topic:id,name'])
            ->get()
            ->keyBy('id');
        $items = collect($visible)->map(fn (array $group) => [
            'questions' => collect($group)->map(fn (int $id) => $rows->get($id))
                ->filter()
                ->map(fn (Question $question) => [
                    'id' => $question->id,
                    ...QuestionTypeSchemaRegistry::preview($question, QuestionTypeSchemaRegistry::typeForQuestion($question, $question->questionType)),
                    'chapter' => $question->chapter->name,
                    'topic' => $question->topic?->name,
                    'type' => $question->questionType->name,
                    'source' => Question::sourceLabel($question->source),
                    'active' => (bool) $question->status,
                    'href' => route('superadmin.questions.show', $question, false),
                ])->values(),
        ])->filter(fn (array $group) => $group['questions']->count() > 1)->values();

        return [
            'scanned' => $scanned,
            'matchingQuestions' => array_sum(array_map('count', $groups)),
            'groups' => new LengthAwarePaginator($items, $groupCount, $perPage, $page),
        ];
    }

    public function matchesForSubmission(Chapter $chapter, array $payload): array
    {
        $type = QuestionType::find($payload['question_type_id']);
        if ($type === null) {
            return [];
        }

        $candidate = new Question($payload);
        $candidate->setRelation('questionType', $type);
        $signature = $this->signature($candidate);
        if ($signature === null) {
            return [];
        }

        return $this->questionsInScope($chapter->pattern_id, $chapter->class_id, $chapter->subject_id)
            ->lazyById(500)->filter(fn (Question $question) => $this->signature($question) === $signature)
            ->take(5)->map(fn (Question $question) => [
                'id' => $question->id,
                'href' => route('superadmin.questions.show', $question, false),
            ])->values()->all();
    }

    private function questionsInScope(int $patternId, int $classId, int $subjectId): Builder
    {
        return Question::query()
            ->whereHas('chapter', fn ($query) => $query
                ->where('pattern_id', $patternId)
                ->where('class_id', $classId)
                ->where('subject_id', $subjectId))
            ->select(['id', 'question_type_id', 'schema_key', 'content', 'statement_en', 'statement_ur',
                'description_en', 'description_ur', 'answer_en', 'answer_ur'])
            ->with([
                'questionType:id,name,schema_key,is_objective,objective_type_id,have_description,have_answer,options_only',
                'options:id,question_id,text_en,text_ur,is_correct,sort_order',
            ]);
    }

    private function signature(Question $question): ?string
    {
        $type = QuestionTypeSchemaRegistry::typeForQuestion($question, $question->questionType);
        $content = QuestionTypeSchemaRegistry::contentFromQuestion($question, $type);
        $schema = QuestionTypeSchemaRegistry::resolve($type->schema_key, $type->is_objective, [
            'objective_type_id' => $type->objective_type_id,
            'have_description' => $type->have_description,
            'have_answer' => $type->have_answer,
        ]);

        if (empty($question->content) && $schema['key'] === QuestionTypeSchemaRegistry::SUBJECTIVE_GROUPED) {
            $content['guidance_en'] = $question->description_en;
            $content['guidance_ur'] = $question->description_ur;
        }

        $normalized = $this->normalize($content);

        return $normalized === [] ? null : hash('sha256', serialize([$schema['key'], $normalized]));
    }

    private function normalize(array $content): array
    {
        $isList = array_is_list($content);

        foreach ($content as $key => $value) {
            $normalized = match (true) {
                is_array($value) => $this->normalize($value),
                is_string($value) => $this->normalizeText($value),
                default => $value,
            };

            if ($normalized === null || $normalized === '' || $normalized === [] || ($key === 'is_correct' && $normalized === false)) {
                unset($content[$key]);
            } else {
                $content[$key] = $normalized;
            }
        }

        if ($isList) {
            return array_values($content);
        }

        ksort($content);

        return $content;
    }

    private function normalizeText(string $value): string
    {
        $text = preg_replace(['/<\/?(?:p|div)\s*>|<br\s*\/?>/i', '/<\/?span\s*>/i'], [' ', ''], $value);

        // Compare plain text and unstyled editor markup alike. Retain richer
        // markup so images, equations and text formatting remain significant.
        if ($text === strip_tags($text)) {
            return Str::squish(html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8'));
        }

        return trim($value);
    }
}
