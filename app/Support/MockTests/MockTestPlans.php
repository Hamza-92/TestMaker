<?php

namespace App\Support\MockTests;

use App\Models\MockTestAttempt;
use App\Models\Subscription;
use App\Models\User;
use App\Support\CustomerPaymentAccess;
use App\Support\SubscriptionAccess;
use App\Support\TeacherAccess;

final class MockTestPlans
{
    private array $grants = [];

    private array $access = [];

    private ?array $archives = null;

    private bool $only = false;

    public static function for(User $user): self
    {
        $key = '_mock_plans_'.$user->id;
        $attributes = request()->attributes;
        if (! $attributes->has($key)) {
            $attributes->set($key, new self($user));
        }

        return $attributes->get($key);
    }

    public static function settings(Subscription $subscription, User $owner): array
    {
        if (! $subscription->allow_mock_tests) {
            return [];
        }

        return $subscription->mock_portals ?? [
            ($owner->isMockTestParent() ? 'parent' : 'school') => [
                'limit' => null, 'inherit' => true, 'scope' => null, 'chapters' => [],
            ],
        ];
    }

    private function __construct(private User $actor)
    {
        $owner = $actor->schoolOwner();
        if (! $owner) {
            return;
        }
        $base = $actor->activeSchoolSubscription();
        $plans = $owner->subscriptions()->where('mock_only', true)
            ->where('status', 'active')->where('started_at', '<=', now())
            ->where(fn ($q) => $q->whereNull('expired_at')->orWhere('expired_at', '>', now()))
            ->latest('started_at')->orderByDesc('id')->get();
        $this->only = ($owner->isMockTestParent() && $base?->mock_portals === null)
            || (! $base && ($plans->isNotEmpty() || $owner->subscriptions()->where('mock_only', true)->exists()));

        if ($base?->allowsMockTests()) {
            $plans->push($base);
        }
        // Resolve each portal independently. Overlapping plans never add seats together.
        foreach ($plans->sortBy([['started_at', 'desc'], ['id', 'desc']]) as $plan) {
            if (! $plan->allowsMockTests() || ($plan->mock_only && app(CustomerPaymentAccess::class)->isOverdueAndUnpaid($plan))) {
                continue;
            }
            foreach (self::settings($plan, $owner) as $portal => $config) {
                if ($actor->isTeacher() && ($portal !== 'school' || ! $base?->allow_teachers)) {
                    continue;
                }
                $this->grants[$portal] ??= [$plan, $config];
            }
        }
    }

    // Past submissions remain readable by their owner even after a portal expires.
    public function archives(): array
    {
        if ($this->archives !== null || ! $this->actor->isCustomer()) {
            return $this->archives ?? [];
        }
        $this->archives = [];
        foreach (array_diff(['parent', 'school'], $this->available()) as $portal) {
            if ($this->actor->subscriptions()->whereNotNull('mock_portals->'.$portal)->where('started_at', '<=', now())->exists()
                && MockTestAttempt::query()->visibleTo($this->actor)->whereNotNull('submitted_at')->where('context->portal', $portal)->exists()) {
                $this->archives[] = $portal;
            }
        }

        return $this->archives;
    }

    public function only(): bool
    {
        return $this->only;
    }

    public function available(): array
    {
        return array_keys($this->grants);
    }

    public function has(string $portal): bool
    {
        return isset($this->grants[$portal]);
    }

    public function limit(string $portal): ?int
    {
        return $this->grants[$portal][1]['limit'] ?? null;
    }

    public function access(string $portal): array
    {
        abort_unless($this->has($portal), 403);
        if (isset($this->access[$portal])) {
            return $this->access[$portal];
        }

        [$plan, $config] = $this->grants[$portal];
        $maps = SubscriptionAccess::buildMaps();
        $scope = $config['inherit'] ? SubscriptionAccess::resolveScope($plan, $maps)
            : SubscriptionAccess::normalizeScope($config['scope'], $maps);
        if ($this->actor->isTeacher()) {
            $scope = TeacherAccess::boundedScope($this->actor->access_scope, $scope, $maps) ?? $scope;
        }

        return $this->access[$portal] = [
            'scope' => $scope, 'ids' => SubscriptionAccess::summaryIds($scope, $maps),
            'maps' => $maps, 'chapter_access' => $config['chapters'] ?? [], 'topic_access' => [],
        ];
    }
}
