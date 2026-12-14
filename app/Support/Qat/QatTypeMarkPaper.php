<?php

namespace App\Support\Qat;

use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

final class QatTypeMarkPaper
{
    public function build(Collection $distribution, Collection $groups, Collection $pool, QatQuestionTypeRules $rules, QatPaperBuilder $builder, array $headings, int $variants, bool $allowRepeat, ?array $typeRanks): array
    {
        $pool = $pool->groupBy('question_type_id')->map(fn ($rows) => $rows->shuffle()->values());
        $blocks = [];
        foreach (range(0, $variants - 1) as $variant) {
            foreach ($distribution as $index => $section) {
                $type = (int) $section['question_type_id'];
                $basis = (int) ($section['marks_type_id'] ?? $type);
                $quantity = (int) $section['quantity'];
                $required = (int) ($section['required_questions'] ?? $quantity);
                if ($required > $quantity) {
                    throw ValidationException::withMessages(['sections' => 'Required questions cannot exceed total questions.']);
                }
                $rate = (int) round($section['marks'] * 100);
                $group = $groups->get($type);
                $alternatives = [];
                foreach ($group['type_ids'] ?? [$type] as $member) {
                    $rows = $pool->get($member, collect());
                    if ($rows->isEmpty()) {
                        continue;
                    }
                    $memberRate = $member === $basis ? $rate : (int) round($rules->marks($member, (bool) $rows->first()->is_objective) * 100);
                    if (($required * $rate) % $memberRate !== 0) {
                        continue;
                    }
                    $memberRequired = intdiv($required * $rate, $memberRate);
                    $memberQuantity = max($memberRequired, intdiv($quantity * $rate, $memberRate));
                    if ($memberQuantity <= min(100, $rows->count())) {
                        $alternatives[$member] = ['quantity' => $memberQuantity, 'required' => $memberRequired, 'marks' => $memberRate / 100];
                    }
                }
                $blocks[] = [
                    'type' => $type, 'variant' => $variant, 'scope' => $allowRepeat ? $variant : 0,
                    'index' => $index, 'alternatives' => $alternatives, 'random' => $group['random_pick'] ?? false,
                ];
            }
        }
        $used = [];
        $steps = 20000;
        $failed = 0;
        $plans = $this->allocate($blocks, $pool, 0, $used, $steps, $failed);
        if ($plans === null) {
            $number = $blocks[$failed]['index'] + 1;
            throw ValidationException::withMessages(['sections' => "Block $number cannot be filled for the selected syllabus with its question counts and configured marks."]);
        }

        $papers = [];
        foreach ($plans as $index => $plan) {
            $block = $blocks[$index];
            $choices = [];
            foreach ($plan as $type => $rows) {
                $settings = $block['alternatives'][$type];
                $choices[] = [
                    'question_type_id' => $type, 'title' => $rows->first()->type_name ?: 'Question type '.$type,
                    ...($headings[$type] ?? []),
                    'required_questions' => $settings['required'],
                    'questions' => $rows->map(fn ($row) => [...$builder->presentQuestion($row, true), 'marks' => $settings['marks']])->all(),
                ];
            }
            $sameShape = collect(array_keys($plan))->map(fn ($type) => $block['alternatives'][$type])->uniqueStrict()->count() === 1;
            if (count($choices) > 1 && $sameShape) {
                $papers[$block['variant']][] = $builder->orGroupSection($block['type'], $choices, $typeRanks);

                continue;
            }
            $main = array_shift($choices);
            $papers[$block['variant']][] = [
                ...$main, 'question_type_id' => $block['type'],
                ...($choices === [] ? [] : ['or_sections' => $choices]),
            ];
        }

        return $papers;
    }

    private function allocate(array $blocks, Collection $pool, int $index, array &$used, int &$steps, int &$failed): ?array
    {
        if (! isset($blocks[$index])) {
            return [];
        }
        if (--$steps < 0) {
            return null;
        }
        $block = $blocks[$index];
        $scope = $block['scope'];
        $choices = [];
        foreach ($block['alternatives'] as $type => $settings) {
            $offset = $used[$scope][$type] ?? 0;
            $count = $settings['quantity'];
            if ($pool[$type]->count() >= $offset + $count) {
                $choices[$type] = $pool[$type]->slice($offset, $count)->values();
            }
        }
        $options = $choices === [] ? [] : [$choices];
        if ($block['random'] && count($choices) > 1) {
            $keys = array_keys($choices);
            shuffle($keys);
            foreach ($keys as $type) {
                $options[] = [$type => $choices[$type]];
            }
            shuffle($options);
        }
        foreach ($options as $pick) {
            foreach ($pick as $type => $rows) {
                $used[$scope][$type] = ($used[$scope][$type] ?? 0) + $rows->count();
            }
            $rest = $this->allocate($blocks, $pool, $index + 1, $used, $steps, $failed);
            if ($rest !== null) {
                return [$index => $pick] + $rest;
            }
            foreach ($pick as $type => $rows) {
                $used[$scope][$type] -= $rows->count();
            }
        }
        $failed = max($index, $failed);

        return null;
    }
}
