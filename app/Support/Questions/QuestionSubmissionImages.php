<?php

namespace App\Support\Questions;

use DOMDocument;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class QuestionSubmissionImages
{
    public const PREFIX = '/question-submission-images/';

    public static function validate(array $content, int $ownerId): array
    {
        $ids = [];
        foreach (Arr::flatten($content) as $value) {
            if (! is_string($value) || ! preg_match('/<[a-z!\/]/i', $value)) {
                continue;
            }

            $document = new DOMDocument;
            $document->loadHTML('<?xml encoding="UTF-8">'.$value, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
            foreach ($document->getElementsByTagName('*') as $element) {
                if (in_array($element->tagName, ['script', 'style', 'iframe', 'object', 'embed', 'link', 'meta', 'base', 'form', 'audio', 'video', 'source', 'template', 'foreignobject', 'image', 'use'], true)) {
                    throw ValidationException::withMessages(['content' => 'Remove embedded webpages, scripts, or media from the question.']);
                }
                foreach ($element->attributes as $attribute) {
                    $name = strtolower($attribute->name);
                    if (str_starts_with($name, 'on') || $name === 'srcset'
                        || ($name === 'style' && preg_match('/url\s*\(|expression\s*\(|[@\\\\]/i', $attribute->value))
                        || (in_array($name, ['href', 'xlink:href'], true) && ! preg_match('~\A(?:https?://|/(?!/)|#)~i', $attribute->value))) {
                        throw ValidationException::withMessages(['content' => 'Remove unsupported links or formatting from the question.']);
                    }
                }
            }
            foreach ($document->getElementsByTagName('img') as $image) {
                $source = $image->getAttribute('src');
                $id = substr($source, strlen(self::PREFIX));
                if (! str_starts_with($source, self::PREFIX) || ! preg_match('/\A[0-9a-f-]{36}\z/', $id)
                    || ! str_contains($value, $source)) {
                    throw ValidationException::withMessages(['content' => 'Upload question images through the editor.']);
                }
                $ids[$id] = $id;
            }
        }

        if (count($ids) > 30 || ($ids !== [] && DB::table('question_submission_images')
            ->where('user_id', $ownerId)->whereIn('id', $ids)->count() !== count($ids))) {
            throw ValidationException::withMessages(['content' => 'Use up to 30 images uploaded for this account.']);
        }

        return array_values($ids);
    }

    public static function publish(array $payload, array $options, array $ids): array
    {
        $replacements = [];
        foreach ($ids as $id) {
            $replacements[self::PREFIX.$id] = route('question-images.show', $id, false);
        }

        if ($ids !== []) {
            DB::table('question_images')->insertOrIgnoreUsing(
                ['id', 'mime_type', 'data', 'created_at'],
                DB::table('question_submission_images')->whereIn('id', $ids)
                    ->select(['id', 'mime_type', 'data', 'created_at']),
            );
            array_walk_recursive($payload, function (&$value) use ($replacements): void {
                if (is_string($value)) {
                    $value = strtr($value, $replacements);
                }
            });
            array_walk_recursive($options, function (&$value) use ($replacements): void {
                if (is_string($value)) {
                    $value = strtr($value, $replacements);
                }
            });
        }

        return [$payload, $options];
    }
}
