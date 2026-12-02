<?php

namespace App\Support\Questions;

use App\Models\Chapter;
use App\Models\QuestionType;
use Illuminate\Support\Collection;

class QuestionFormOptions
{
    public static function typesForScope(Chapter $chapter, ?array $typeIds = null): Collection
    {
        $types = QuestionType::query()
            ->where('status', 1)
            ->when($typeIds !== null, fn ($query) => $query->whereIntegerInRaw('id', $typeIds))
            ->orderBy('name')
            ->get([
                'id', 'name', 'heading_en', 'is_objective', 'options_only', 'is_single',
                'have_answer', 'have_description', 'schema_key', 'objective_type_id',
                'column_per_row', 'verse_layout', 'status',
            ]);

        return QuestionTypeHeadingResolver::apply(
            $types,
            (int) $chapter->pattern_id,
            (int) $chapter->class_id,
            (int) $chapter->subject_id,
        )
            ->map(fn (QuestionType $type) => self::serializeType($type))
            ->values();
    }

    public static function serializeType(QuestionType $questionType): array
    {
        $schema = QuestionTypeSchemaRegistry::resolve($questionType->schema_key, $questionType->is_objective, [
            'objective_type_id' => $questionType->objective_type_id,
            'have_description' => $questionType->have_description,
            'have_answer' => $questionType->have_answer,
        ]);

        return [
            'id' => $questionType->id,
            'name' => $questionType->name,
            'heading_en' => $questionType->heading_en,
            'is_objective' => $questionType->is_objective,
            'options_only' => $questionType->options_only,
            'is_single' => $questionType->is_single,
            'have_answer' => $questionType->have_answer,
            'supports_simple_import' => QuestionTypeSchemaRegistry::supportsSimpleImport($questionType),
            'verse_layout' => $questionType->usesVerseLayout(),
            'schema_key' => $schema['key'],
            'schema' => $schema,
            'scope_rules' => $questionType->relationLoaded('headingRules')
                ? $questionType->headingRules
                    ->filter(fn ($rule) => filled($rule->schema_key))
                    ->map(fn ($rule) => [
                        'pattern_id' => (int) $rule->pattern_id,
                        'class_id' => $rule->class_id === null ? null : (int) $rule->class_id,
                        'subject_id' => $rule->subject_id === null ? null : (int) $rule->subject_id,
                        'schema_key' => $rule->schema_key,
                        'supports_simple_import' => QuestionTypeSchemaRegistry::supportsSimpleImportSchema($rule->schema_key),
                        'schema' => QuestionTypeSchemaRegistry::resolve(
                            $rule->schema_key,
                            (bool) $questionType->is_objective,
                        ),
                    ])->values()
                : collect(),
            'status' => $questionType->status,
        ];
    }
}
