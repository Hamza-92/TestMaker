<?php

namespace App\Http\Requests;

use App\Http\Requests\Superadmin\QuestionUpsertRequest;

class QuestionSubmissionRequest extends QuestionUpsertRequest
{
    public function authorize(): bool
    {
        $submission = $this->route('submission');

        return ! $this->user()->isSchoolOwner() || $submission === null
            || (int) $submission->user_id === (int) $this->user()->id;
    }

    public function rules(): array
    {
        return parent::rules() + [
            'revision' => [$this->route('submission') === null ? 'sometimes' : 'required', 'integer', 'min:1'],
            'content.options' => ['nullable', 'array', 'list', 'max:20'],
            'content.options.*' => ['array'],
            'content.items' => ['nullable', 'array', 'list', 'max:50'],
            'content.items.*' => ['array'],
            'content.items.*.options' => ['nullable', 'array', 'list', 'max:20'],
            'content.items.*.options.*' => ['array'],
            'content.pairs' => ['nullable', 'array', 'list', 'max:50'],
            'content.pairs.*' => ['array'],
            'content.options.*.is_correct' => ['sometimes', 'boolean'],
            'content.items.*.options.*.is_correct' => ['sometimes', 'boolean'],
            'content.correct_boolean' => ['nullable', 'in:true,false'],
            'content.verse_layout_override' => ['nullable', 'in:default,on,off'],
            ...$this->textRules(),
        ];
    }

    private function textRules(): array
    {
        $rules = [];
        foreach (['prompt', 'shared', 'guidance', 'answer', 'passage', 'intro',
            'options.*.text', 'items.*.prompt', 'items.*.answer', 'items.*.options.*.text', 'pairs.*.left', 'pairs.*.right'] as $field) {
            foreach (['en', 'ur'] as $language) {
                $rules["content.{$field}_{$language}"] = ['nullable', 'string', 'max:50000'];
            }
        }

        return $rules;
    }
}
