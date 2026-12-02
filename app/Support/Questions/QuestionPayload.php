<?php

namespace App\Support\Questions;

use App\Models\Chapter;
use App\Models\Medium;
use App\Models\Question;
use App\Models\QuestionType;

class QuestionPayload
{
    public static function build(
        array $validated,
        QuestionType $questionType,
        Chapter $chapter,
        ?Question $existingQuestion = null,
    ): array {
        $effectiveType = $existingQuestion !== null && filled($existingQuestion->schema_key)
            ? QuestionTypeSchemaRegistry::typeForQuestion($existingQuestion, $questionType)
            : QuestionTypeHeadingResolver::one(
                $questionType,
                (int) $chapter->pattern_id,
                (int) $chapter->class_id,
                (int) $chapter->subject_id,
            );
        $questionPayload = QuestionTypeSchemaRegistry::buildQuestionPayload(
            $effectiveType,
            $validated['content'] ?? [],
        );

        $verseOverride = $validated['content']['verse_layout_override'] ?? null;
        if (in_array($verseOverride, ['on', 'off'], true)) {
            $questionPayload['content']['verse_layout_override'] = $verseOverride;
        } elseif ($existingQuestion !== null && ! array_key_exists('verse_layout_override', $validated['content'] ?? [])) {
            $existingOverride = $existingQuestion->content['verse_layout_override'] ?? null;
            if (in_array($existingOverride, ['on', 'off'], true)) {
                $questionPayload['content']['verse_layout_override'] = $existingOverride;
            }
        }

        return [[
            'question_type_id' => $questionType->id,
            'schema_key' => $effectiveType->schema_key,
            'medium_id' => $validated['medium_id'] ?? Medium::query()->where('name', 'Both')->value('id'),
            'chapter_id' => $validated['chapter_id'],
            'topic_id' => $chapter->effectiveSubjectType() === 'topic-wise'
                ? ($validated['topic_id'] ?? null)
                : null,
            'statement_en' => $questionPayload['statement_en'],
            'statement_ur' => $questionPayload['statement_ur'],
            'description_en' => $questionPayload['description_en'],
            'description_ur' => $questionPayload['description_ur'],
            'answer_en' => $questionPayload['answer_en'],
            'answer_ur' => $questionPayload['answer_ur'],
            'content' => $questionPayload['content'],
            'source' => $validated['source'] ?? null,
            'status' => $validated['status'],
            'is_past_qat_paper' => $validated['is_past_qat_paper'] ?? $existingQuestion?->is_past_qat_paper ?? false,
        ], $questionPayload['options']];
    }
}
