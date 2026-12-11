<?php

namespace App\Support\Qat;

use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

final class QatTotalMarks
{
    public const SECTION_RULES = [
        'sections.*.marks_mode' => ['sometimes', 'required', 'in:per_question,total'],
        'sections.*.marks' => ['required', 'numeric', 'between:0.01,999999'],
    ];

    public static function isTotal(array $section): bool
    {
        return ($section['marks_mode'] ?? 'per_question') === 'total';
    }

    public static function validate(array $section, int $index): void
    {
        if (self::isTotal($section)) {
            if (abs((float) $section['marks'] - self::units($section['marks']) / 100) > 0.0000001) {
                throw ValidationException::withMessages([
                    "sections.$index.marks" => 'Enter the total marks with up to two decimal places.',
                ]);
            }
            if ((int) ($section['required_questions'] ?? $section['quantity']) !== (int) $section['quantity']) {
                throw ValidationException::withMessages([
                    "sections.$index.required_questions" => 'All questions must be required when using total marks.',
                ]);
            }
        } elseif ($section['marks'] < 0.01 || $section['marks'] > 20) {
            throw ValidationException::withMessages([
                "sections.$index.marks" => 'Marks per question must be between 0.01 and 20.',
            ]);
        }
    }

    public static function units(mixed $marks): int
    {
        return (int) round((float) $marks * 100);
    }

    public static function questionMarks(object $row): ?float
    {
        $data = $row->display_data ?? (json_decode((string) $row->question_data, true) ?: []);
        $marks = $data['qat_marks'] ?? null;

        return is_numeric($marks) && (float) $marks > 0 ? (float) $marks : null;
    }

    /**
     * Plan total-mark blocks together so a valid pick for one block cannot
     * consume the only match for another block or a non-repeating variant.
     */
    public function pick(array $blocks, Collection $questionsByType): array
    {
        $types = collect($blocks)->pluck('choices')->flatten()->unique()->all();
        $buckets = [];
        foreach ($questionsByType->only($types) as $type => $rows) {
            foreach ($rows->shuffle() as $row) {
                $marks = self::units(self::questionMarks($row));
                if ($marks > 0) {
                    $buckets[$type][$marks][] = $row;
                }
            }
        }
        $used = [];
        $steps = 200000;
        $failed = 0;
        $picks = $this->plan($blocks, 0, $buckets, $used, $steps, $failed);
        if ($picks !== null) {
            return $picks;
        }

        $section = $blocks[$failed]['section'];
        $number = $blocks[$failed]['number'];
        $message = $steps < 0
            ? 'The marks search reached its limit. Try fewer questions or a smaller syllabus.'
            : "Block $number could not be filled with {$section['quantity']} questions totaling {$section['marks']} marks.";
        throw ValidationException::withMessages(['sections' => $message]);
    }

    private function plan(array $blocks, int $index, array $buckets, array &$used, int &$steps, int &$failed): ?array
    {
        if (! isset($blocks[$index])) {
            return [];
        }

        $block = $blocks[$index];
        $scope = $block['pool'];
        foreach ($block['choices'] as $types) {
            $available = [];
            $limits = null;
            foreach ($types as $type) {
                $available[$type] = array_map(
                    fn ($rows) => array_values(array_filter($rows, fn ($row) => ! isset($used[$scope][$row->id]))),
                    $buckets[$type] ?? [],
                );
                $counts = array_map('count', $available[$type]);
                if ($limits === null) {
                    $limits = $counts;
                } else {
                    foreach ($limits as $marks => &$limit) {
                        $limit = min($limit, $counts[$marks] ?? 0);
                    }
                    unset($limit);
                }
            }
            $limits = array_filter($limits ?? []);
            ksort($limits);
            foreach ($this->combinations(array_keys($limits), array_values($limits), 0, (int) $block['section']['quantity'], self::units($block['section']['marks']), $steps) as $combination) {
                $picked = [];
                foreach ($types as $type) {
                    foreach ($combination as $marks => $count) {
                        foreach (array_slice($available[$type][$marks], 0, $count) as $row) {
                            $picked[$type][] = $row;
                            $used[$scope][$row->id] = true;
                        }
                    }
                }
                $rest = $this->plan($blocks, $index + 1, $buckets, $used, $steps, $failed);
                if ($rest !== null) {
                    return [$index => $picked] + $rest;
                }
                foreach ($picked as $rows) {
                    foreach ($rows as $row) {
                        unset($used[$scope][$row->id]);
                    }
                }
                if ($steps < 0) {
                    return null;
                }
            }
        }
        $failed = max($failed, $index);

        return null;
    }

    private function combinations(array $marks, array $limits, int $index, int $count, int $total, int &$steps): \Generator
    {
        if (--$steps < 0) {
            return;
        }
        if ($count === 0) {
            if ($total === 0) {
                yield [];
            }

            return;
        }
        if (! isset($marks[$index]) || $total < $count * $marks[$index] || $total > $count * $marks[array_key_last($marks)]) {
            return;
        }

        for ($offset = $index; isset($marks[$offset]) && $steps >= 0; $offset++) {
            $value = $marks[$offset];
            if ($value * $count > $total) {
                break;
            }
            $maximum = min($count, $limits[$offset]);
            for ($take = $maximum; $take >= 1 && $steps >= 0; $take--) {
                foreach ($this->combinations($marks, $limits, $offset + 1, $count - $take, $total - $take * $value, $steps) as $rest) {
                    yield [$value => $take] + $rest;
                }
            }
        }
    }
}
