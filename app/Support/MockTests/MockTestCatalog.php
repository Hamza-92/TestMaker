<?php

namespace App\Support\MockTests;

use App\Models\Question;
use App\Support\AppUserAccess;
use App\Support\OnlineTests\OnlineTestQuestionMapper;
use Illuminate\Support\LazyCollection;

class MockTestCatalog
{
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
