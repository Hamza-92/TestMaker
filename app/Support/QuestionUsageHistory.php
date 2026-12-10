<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Pagination\Paginator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class QuestionUsageHistory
{
    public static function total(User $user): int
    {
        return (int) self::usage($user)->sum('charges.question_count');
    }

    public static function page(User $user): Paginator
    {
        $usage = self::usage($user);
        $events = (clone $usage)
            ->join('subscription_question_usage_events as event', 'event.usage_id', '=', 'charges.id')
            ->select('charges.id as usage_id', 'event.id as event_id', 'event.charged_at', 'event.paper_context', 'event.question_count');

        // Earlier charges have only a cumulative count. Show its unlogged portion once per generation.
        $eventTotal = DB::table('subscription_question_usage_events as recorded')
            ->whereColumn('recorded.usage_id', 'charges.id')
            ->selectRaw('COALESCE(SUM(recorded.question_count), 0)');
        $legacyTotals = $usage
            ->selectRaw('charges.id as usage_id, 0 as event_id, charges.created_at as charged_at, NULL as paper_context')
            ->selectRaw('charges.question_count - ('.$eventTotal->toSql().') as question_count', $eventTotal->getBindings());
        $legacy = DB::query()->fromSub($legacyTotals, 'earlier')->where('question_count', '>', 0);

        return DB::query()->fromSub($events->unionAll($legacy), 'entry')
            ->join('subscription_question_usages as charges', 'charges.id', '=', 'entry.usage_id')
            ->join('users as actor', 'actor.id', '=', 'charges.user_id')
            ->leftJoin('papers as paper', fn (JoinClause $join) => $join
                ->on('paper.id', '=', 'charges.paper_id')
                ->on('paper.user_id', '=', 'charges.user_id'))
            ->orderByDesc('entry.charged_at')
            ->orderByDesc('entry.usage_id')
            ->orderByDesc('entry.event_id')
            ->simplePaginate(20, [
                'entry.usage_id', 'entry.event_id', 'entry.charged_at', 'entry.question_count', 'entry.paper_context',
                'charges.generation_key', 'actor.name as actor_name',
                'paper.name as paper_name', 'paper.class_name', 'paper.subject',
            ])
            ->through(self::present(...));
    }

    private static function usage(User $user): Builder
    {
        return DB::table('subscription_question_usages as charges')
            ->join('subscriptions as card', 'card.id', '=', 'charges.subscription_id')
            ->where('card.user_id', $user->schoolOwner()?->id)
            ->when($user->isTeacher(), fn (Builder $query) => $query->where('charges.user_id', $user->id));
    }

    private static function present(object $entry): array
    {
        $context = json_decode($entry->paper_context ?? 'null', true) ?? [];
        $source = $context['source'] ?? (str_starts_with($entry->generation_key, 'qat_') ? 'qat_generation' : 'earlier_paper');

        return [
            'id' => $entry->usage_id.'-'.$entry->event_id,
            'charged_at' => $entry->charged_at === null ? null : Carbon::parse($entry->charged_at)->toISOString(),
            'questions' => (int) $entry->question_count,
            'generated_by' => $entry->actor_name,
            'source' => $source,
            'paper_name' => $context['name'] ?? $entry->paper_name,
            'class_name' => $context['class_name'] ?? $entry->class_name,
            'subject' => $context['subject'] ?? $entry->subject,
            'pattern' => $context['pattern'] ?? null,
            'earlier_record' => (int) $entry->event_id === 0,
        ];
    }
}
