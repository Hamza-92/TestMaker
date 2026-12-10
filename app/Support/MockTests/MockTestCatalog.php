<?php

namespace App\Support\MockTests;

use App\Enums\AccountType;
use App\Models\Question;
use App\Models\User;
use App\Support\AppUserAccess;
use App\Support\OnlineTests\OnlineTestQuestionMapper;
use Illuminate\Support\LazyCollection;

class MockTestCatalog
{
    public function access(User $user): ?array
    {
        return $user->isTeacher() || $user->account_type === AccountType::Trial || $user->activeSchoolSubscription()
            ? AppUserAccess::resolve($user)
            : null;
    }

    public function eligibleQuestions(array $chapterIds, int $curriculum, int $class, int $subject, ?array $access, bool $includePrompts = false): LazyCollection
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

        if ($access !== null) {
            AppUserAccess::restrictQuestions($questions, $access, $curriculum, $class, $subject);
        }

        return $questions->lazyById()->filter(OnlineTestQuestionMapper::supports(...));
    }
}
