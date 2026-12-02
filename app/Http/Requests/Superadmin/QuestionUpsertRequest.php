<?php

namespace App\Http\Requests\Superadmin;

use App\Models\Chapter;
use App\Models\Medium;
use App\Models\Question;
use App\Models\QuestionType;
use App\Models\Topic;
use App\Support\Questions\QuestionTypeHeadingResolver;
use App\Support\Questions\QuestionTypeSchemaRegistry;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class QuestionUpsertRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'question_type_id' => ['required', 'integer', Rule::exists('question_types', 'id')],
            'chapter_id' => ['required', 'integer', Rule::exists('chapters', 'id')],
            'medium_id' => ['nullable', 'integer', Rule::exists('mediums', 'id')],
            'topic_id' => ['nullable', 'integer', Rule::exists('topics', 'id')],
            'content' => ['required', 'array'],
            'source' => ['nullable', 'string', 'max:100', Rule::in(Question::sourceValues())],
            'status' => ['required', 'boolean'],
            'is_past_qat_paper' => ['sometimes', 'boolean'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            $questionType = QuestionType::query()->find($this->input('question_type_id'));
            $chapter = Chapter::query()->with([
                'subject:id,subject_type',
                'topics' => fn ($query) => $query->where('status', 1)->select('id', 'chapter_id'),
            ])->find($this->input('chapter_id'));

            if (! $questionType || ! $chapter) {
                return;
            }

            $verseOverride = $this->input('content.verse_layout_override');
            if ($verseOverride !== null && ! in_array($verseOverride, ['default', 'on', 'off'], true)) {
                $validator->errors()->add('content.verse_layout_override', 'Select a valid verse layout setting.');
            } elseif ($questionType->is_objective && $verseOverride === 'on') {
                $validator->errors()->add('content.verse_layout_override', 'Verse layout is available for subjective questions.');
            }

            $topicId = $this->input('topic_id');
            $content = is_array($this->input('content')) ? $this->input('content') : [];

            if ($topicId) {
                $topic = Topic::query()->find($topicId);

                if (! $topic || $topic->chapter_id !== $chapter->id) {
                    $validator->errors()->add('topic_id', 'Selected topic is invalid.');
                }
            }

            $subjectType = $chapter->effectiveSubjectType();

            if ($subjectType !== 'topic-wise' && $topicId) {
                $validator->errors()->add('topic_id', 'Selected topic is invalid.');
            }

            if (
                $subjectType === 'topic-wise'
                && $chapter->topics->isNotEmpty()
                && ! $topicId
            ) {
                $validator->errors()->add('topic_id', 'Topic is required.');
            }

            $existingQuestion = $this->route('question');
            $effectiveType = $existingQuestion instanceof Question && filled($existingQuestion->schema_key)
                ? QuestionTypeSchemaRegistry::typeForQuestion($existingQuestion, $questionType)
                : QuestionTypeHeadingResolver::one(
                    $questionType,
                    (int) $chapter->pattern_id,
                    (int) $chapter->class_id,
                    (int) $chapter->subject_id,
                );

            QuestionTypeSchemaRegistry::validateQuestionContent(
                $effectiveType,
                $content,
                $validator,
            );
        });
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'question_type_id' => filled($this->input('question_type_id'))
                ? (int) $this->input('question_type_id')
                : null,
            'chapter_id' => filled($this->input('chapter_id'))
                ? (int) $this->input('chapter_id')
                : null,
            'topic_id' => filled($this->input('topic_id')) ? (int) $this->input('topic_id') : null,
            'content' => $this->normalizeContent($this->input('content', [])),
            'medium_id' => filled($this->input('medium_id'))
                ? (int) $this->input('medium_id')
                : Medium::query()->where('name', 'Both')->value('id'),
            'source' => Question::normalizeSource($this->input('source')),
            'status' => $this->boolean('status'),
        ]);
    }

    private function normalizeNullableString(mixed $value): ?string
    {
        $normalized = trim((string) $value);

        if (preg_match('/<\s*\/?\s*[a-z][^>]*>/i', $normalized)
            && ! preg_match('/<\s*(img|math)\b|data-latex\s*=/i', $normalized)) {
            $plain = html_entity_decode(strip_tags($normalized), ENT_QUOTES | ENT_HTML5, 'UTF-8');
            $plain = preg_replace('/[\s\x{00A0}]+/u', '', $plain) ?? $plain;
            if ($plain === '') {
                return null;
            }
        }

        return $normalized === '' ? null : $normalized;
    }

    private function normalizeContent(mixed $value): array
    {
        if (! is_array($value)) {
            return [];
        }

        $normalized = [];

        foreach ($value as $key => $item) {
            if (is_array($item)) {
                $normalized[$key] = $this->normalizeContent($item);

                continue;
            }

            if ($key === 'is_correct') {
                $normalized[$key] = filter_var($item, FILTER_VALIDATE_BOOLEAN);

                continue;
            }

            if ($key === 'correct_boolean') {
                $normalized[$key] = in_array($item, ['true', 'false'], true)
                    ? $item
                    : '';

                continue;
            }

            $normalized[$key] = $this->normalizeNullableString($item);
        }

        return $normalized;
    }
}
