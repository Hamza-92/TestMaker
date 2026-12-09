<?php

namespace App\Support;

use App\Models\Subscription;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SubscriptionQuestionQuota
{
    public static function summary(User $user): ?array
    {
        return self::summarize(self::questionSubscriptions($user));
    }

    /** @return Collection<int, Subscription> */
    private static function questionSubscriptions(User $user, bool $lock = false): Collection
    {
        $active = $user->schoolOwner()?->activeSubscription()
            ->when($lock, fn ($query) => $query->lockForUpdate())
            ->get();
        $primary = $active?->first();

        if (! $primary?->is_question_based || (int) $primary->allowed_questions <= 0) {
            return collect();
        }

        return $active->filter(fn (Subscription $subscription): bool => $subscription->is_question_based
            && (int) $subscription->allowed_questions > 0
            && ($subscription->is($primary) || ($subscription->isActive() && ! $subscription->started_at?->isFuture())));
    }

    /** @param Collection<int, Subscription> $subscriptions */
    private static function summarize(Collection $subscriptions): ?array
    {
        if ($subscriptions->isEmpty()) {
            return null;
        }

        $allowed = $subscriptions->sum('allowed_questions');
        $remaining = $subscriptions->sum(self::remaining(...));

        return [
            'allowed' => $allowed,
            'remaining' => $remaining,
            'remaining_percent' => round($remaining * 100 / $allowed),
        ];
    }

    private static function remaining(Subscription $subscription): int
    {
        return max(0, min((int) $subscription->allowed_questions, (int) ($subscription->remaining_questions ?? $subscription->allowed_questions)));
    }

    public static function countSections(array $sections): int
    {
        return array_sum(array_map(static function ($section): int {
            if (! is_array($section)) {
                return 0;
            }
            $standard = is_array($section['questions'] ?? null) ? count($section['questions']) : 0;
            $multipart = 0;
            foreach (data_get($section, 'multipart.rows', []) as $row) {
                $multipart += is_array($row['parts'] ?? null) ? count($row['parts']) : 0;
            }

            return $standard + $multipart;
        }, $sections));
    }

    public static function charge(User $user, string $generationKey, int $count): ?array
    {
        return DB::transaction(function () use ($user, $generationKey, $count): ?array {
            $subscriptions = self::questionSubscriptions($user, lock: true);
            $quota = self::summarize($subscriptions);
            if ($quota === null || $count === 0) {
                return $quota;
            }

            $primary = $subscriptions->first();
            $existing = DB::table('subscription_question_usages')
                ->where('generation_key', $generationKey)->lockForUpdate()->first();
            if ($existing && ((int) $existing->subscription_id !== $primary->id || (int) $existing->user_id !== $user->id)) {
                throw ValidationException::withMessages(['paper' => 'This paper generation belongs to another account.']);
            }

            $additional = $count - (int) ($existing->question_count ?? 0);
            if ($additional <= 0) {
                return $quota;
            }

            $remaining = $quota['remaining'];
            if ($additional > $remaining) {
                throw ValidationException::withMessages([
                    'paper' => "Only {$remaining} subscription questions remain. This paper needs {$additional} more.",
                ]);
            }

            // The primary card's share is the total count minus the amounts paid by fallback cards.
            $fallbackAllocations = json_decode($existing->fallback_question_allocations ?? 'null', true, flags: JSON_THROW_ON_ERROR) ?? [];
            foreach ($subscriptions as $subscription) {
                $balance = self::remaining($subscription);
                $deduction = min($balance, $additional);
                if ($deduction === 0) {
                    continue;
                }

                $subscription->remaining_questions = $balance - $deduction;
                $subscription->save();
                if (! $subscription->is($primary)) {
                    $fallbackAllocations[$subscription->id] = ($fallbackAllocations[$subscription->id] ?? 0) + $deduction;
                }

                $additional -= $deduction;
                if ($additional === 0) {
                    break;
                }
            }

            $usage = [
                'question_count' => $count,
                'fallback_question_allocations' => $fallbackAllocations === [] ? null : json_encode($fallbackAllocations, JSON_THROW_ON_ERROR),
                'updated_at' => now(),
            ];
            if ($existing) {
                DB::table('subscription_question_usages')->where('id', $existing->id)->update($usage);
            } else {
                DB::table('subscription_question_usages')->insert($usage + [
                    'subscription_id' => $primary->id,
                    'user_id' => $user->id,
                    'generation_key' => $generationKey,
                    'created_at' => now(),
                ]);
            }

            return self::summarize($subscriptions);
        }, attempts: 3);
    }
}
