<?php

namespace App\Support\MockTests;

use App\Models\Question;
use App\Support\AppUserAccess;
use App\Support\OnlineTests\OnlineTestQuestionMapper;
use Illuminate\Support\LazyCollection;
use Illuminate\Validation\ValidationException;

class MockTestCatalog
{
    public function sample(int $chapterId, int $curriculum, int $class, int $subject, array $access, int $questionCount, ?string $source = null): array
    {
        $pool = $this->eligibleQuestions([$chapterId], $curriculum, $class, $subject, $access, includePrompts: true)
            ->filter(fn (Question $question) => $source === null || Question::normalizeSource($question->source) === $source);

        // Keep a uniform sample without buffering the entire chapter in memory.
        $selected = [];
        $seen = 0;
        foreach ($pool as $question) {
            $slot = $seen < $questionCount ? $seen : random_int(0, $seen);
            if ($slot < $questionCount) {
                $selected[$slot] = $question;
            }
            $seen++;
        }
        if (count($selected) !== $questionCount) {
            throw ValidationException::withMessages([
                'question_count' => $seen === 0
                    ? 'This source has no questions available for the selected chapter.'
                    : "Only {$seen} questions are available. Choose a smaller count.",
            ]);
        }

        shuffle($selected);

        return collect($selected)->map(
            fn (Question $question, int $index) => OnlineTestQuestionMapper::snapshot($question, $index + 1)
        )->all();
    }

    public function eligibleQuestions(array $chapterIds, int $curriculum, int $class, int $subject, array $access, bool $includePrompts = false): LazyCollection
    {
        $questions = Question::query()
            ->whereIn('chapter_id', $chapterIds)
            ->where('status', 1)
            ->whereRelation('questionType', 'is_objective', true)
            ->with(['questionType:id,name,is_objective,schema_key', 'options:id,question_id,text_en,text_ur,is_correct'])
            ->select(['id', 'chapter_id', 'topic_id', 'question_type_id', 'source']);

        if ($includePrompts) {
            $questions->addSelect(['statement_en', 'statement_ur'])
                ->with(['chapter:id,name', 'topic:id,name']);
        }

        AppUserAccess::restrictQuestions($questions, $access, $curriculum, $class, $subject);

        return $questions->lazyById()->filter(OnlineTestQuestionMapper::supports(...));
    }
}
