<?php

namespace App\Support\Qat;

use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

final class QatTotalMarks
{
    private const EXACT = 0;

    private const FILL_BLANKS = 1;

    private const REDISTRIBUTE = 2;

    private const REDISTRIBUTE_ONLY = 3;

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

    private static function units(mixed $marks): int
    {
        return (int) round((float) $marks * 100);
    }

    private static function questionMarks(object $row): ?float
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
                $buckets[$type][$marks][] = $row;
            }
        }
        // Keep the original marks whenever every block can be filled that way.
        foreach ([self::EXACT, self::FILL_BLANKS, self::REDISTRIBUTE, self::REDISTRIBUTE_ONLY] as $fallback) {
            $used = [];
            $steps = 200000;
            $failed = 0;
            $picks = $this->plan($blocks, 0, $buckets, $used, $steps, $failed, $fallback);
            if ($picks !== null) {
                return $picks;
            }
        }

        $section = $blocks[$failed]['section'];
        $number = $blocks[$failed]['number'];
        $message = $steps < 0
            ? 'Could not fill all blocks with the selected syllabus and question counts.'
            : "Block $number does not have enough eligible questions to pick {$section['quantity']} questions.";
        throw ValidationException::withMessages(['sections' => $message]);
    }

    private function plan(array $blocks, int $index, array $buckets, array &$used, int &$steps, int &$failed, int $fallback): ?array
    {
        if (! isset($blocks[$index])) {
            return [];
        }

        $block = $blocks[$index];
        $scope = $block['pool'];
        foreach ($block['choices'] as $types) {
            $available = [];
            foreach ($types as $type) {
                $available[$type] = array_map(
                    fn ($rows) => array_values(array_filter($rows, fn ($row) => ! isset($used[$scope][$row->id]))),
                    $buckets[$type] ?? [],
                );
            }
            $quantity = (int) $block['section']['quantity'];
            $total = self::units($block['section']['marks']);
            foreach ($this->blockPicks($available, $quantity, $total, $steps, $fallback) as $picked) {
                foreach ($picked as $items) {
                    foreach ($items as $item) {
                        $used[$scope][$item['question']->id] = true;
                    }
                }
                $rest = $this->plan($blocks, $index + 1, $buckets, $used, $steps, $failed, $fallback);
                if ($rest !== null) {
                    return [$index => $picked] + $rest;
                }
                foreach ($picked as $items) {
                    foreach ($items as $item) {
                        unset($used[$scope][$item['question']->id]);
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

    private function blockPicks(array $available, int $quantity, int $total, int &$steps, int $fallback): \Generator
    {
        if (--$steps < 0 || min(array_map(fn ($buckets) => array_sum(array_map('count', $buckets)), $available)) < $quantity) {
            return;
        }

        // OR choices share a mark at each position, including when marks are assigned on the paper.
        if ($fallback !== self::REDISTRIBUTE_ONLY) {
            $limits = $this->markLimits($available);
            $marks = array_keys($limits);
            $counts = array_values($limits);
            foreach ($this->combinations($marks, $counts, 0, $quantity, $total, $steps) as $combination) {
                yield $this->assignPicks($available, $combination);
            }

            if ($fallback >= self::FILL_BLANKS) {
                $blanks = min(array_map(fn ($buckets) => count($buckets[0] ?? []), $available));
                $useMixedBlanks = count($available) > 1 && collect($available)->contains(fn ($buckets) => ! empty($buckets[0]));
                if ($useMixedBlanks) {
                    $limits = $this->markLimits($available, allowBlanks: true);
                    $marks = array_keys($limits);
                    $counts = array_values($limits);
                }
                for ($count = $useMixedBlanks ? 0 : 1; $count <= min($blanks, $quantity, $total) && $steps >= 0; $count++) {
                    foreach ($this->combinations($marks, $counts, 0, $quantity - $count, $total - $count, $steps, exact: $count === 0) as $combination) {
                        $remainder = $total;
                        foreach ($combination as $mark => $used) {
                            $remainder -= $mark * $used;
                        }

                        $blankMarks = $count > 0 ? $this->splitMarks($remainder, $count) : [];
                        $picks = $this->assignPicks($available, $combination, $blankMarks);
                        if ($picks !== null) {
                            yield $picks;
                        }
                    }
                }
            }
        }

        if ($fallback >= self::REDISTRIBUTE && $steps >= 0) {
            $marks = $this->splitMarks($total, $quantity);
            yield array_map(fn ($buckets) => array_map(
                fn ($row, $mark) => ['question' => $row, 'marks' => $mark / 100],
                array_slice(array_merge(...array_values($buckets)), 0, $quantity),
                $marks,
            ), $available);
        }
    }

    private function markLimits(array $available, bool $allowBlanks = false): array
    {
        $limits = [];
        foreach ($available as $buckets) {
            foreach ($buckets as $marks => $rows) {
                if ($marks !== 0) {
                    $limits[$marks] = max($limits[$marks] ?? 0, count($rows));
                }
            }
        }
        foreach ($limits as $marks => &$limit) {
            foreach ($available as $buckets) {
                $limit = min($limit, count($buckets[$marks] ?? []) + ($allowBlanks ? count($buckets[0] ?? []) : 0));
            }
        }
        unset($limit);
        ksort($limits);

        return array_filter($limits);
    }

    private function assignPicks(array $available, array $combination, array $blankMarks = []): ?array
    {
        $picks = [];
        foreach ($available as $type => $buckets) {
            $blankIndex = 0;
            foreach ($combination as $mark => $count) {
                $marked = array_slice($buckets[$mark] ?? [], 0, $count);
                foreach ($marked as $row) {
                    $picks[$type][] = ['question' => $row, 'marks' => $mark / 100];
                }
                for ($missing = $count - count($marked); $missing > 0; $missing--) {
                    if (! isset($buckets[0][$blankIndex])) {
                        return null;
                    }
                    $picks[$type][] = ['question' => $buckets[0][$blankIndex++], 'marks' => $mark / 100];
                }
            }
            foreach ($blankMarks as $mark) {
                if (! isset($buckets[0][$blankIndex])) {
                    return null;
                }
                $picks[$type][] = ['question' => $buckets[0][$blankIndex++], 'marks' => $mark / 100];
            }
        }

        return $picks;
    }

    private function splitMarks(int $total, int $quantity): array
    {
        $base = intdiv($total, $quantity);
        $remainder = $total % $quantity;

        return [...array_fill(0, $quantity - $remainder, $base), ...array_fill(0, $remainder, $base + 1)];
    }

    private function combinations(array $marks, array $limits, int $index, int $count, int $total, int &$steps, bool $exact = true): \Generator
    {
        if (--$steps < 0) {
            return;
        }
        if ($count === 0) {
            if ($total === 0 || (! $exact && $total > 0)) {
                yield [];
            }

            return;
        }
        if (! isset($marks[$index]) || $total < $count * $marks[$index] || ($exact && $total > $count * $marks[array_key_last($marks)])) {
            return;
        }

        for ($offset = $index; isset($marks[$offset]) && $steps >= 0; $offset++) {
            $value = $marks[$offset];
            if ($value * $count > $total) {
                break;
            }
            $maximum = min($count, $limits[$offset]);
            for ($take = $maximum; $take >= 1 && $steps >= 0; $take--) {
                foreach ($this->combinations($marks, $limits, $offset + 1, $count - $take, $total - $take * $value, $steps, $exact) as $rest) {
                    yield [$value => $take] + $rest;
                }
            }
        }
    }
}
