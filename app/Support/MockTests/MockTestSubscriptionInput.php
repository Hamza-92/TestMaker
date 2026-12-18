<?php

namespace App\Support\MockTests;

use App\Models\Chapter;
use App\Models\Subscription;
use App\Support\SubscriptionAccess;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

final class MockTestSubscriptionInput
{
    public static function normalize(array $data, array $maps, ?Subscription $existing = null): array
    {
        $only = $existing?->mock_only ?? (bool) ($data['mock_only'] ?? false);
        $data['mock_only'] = $only;
        // Keep old clients and existing plans working until their portal options are edited.
        if (! array_key_exists('mock_portals', $data)) {
            $data['mock_portals'] = $existing?->mock_portals;
        }
        $portals = $data['mock_portals'];
        if (is_string($portals)) {
            // A receipt switches Inertia to multipart. JSON preserves empty scopes and nulls.
            $portals = json_decode($portals, true);
            if (! is_array($portals)) {
                throw ValidationException::withMessages(['mock_portals' => 'Invalid portal settings.']);
            }
        }
        if ($only && ! $portals) {
            throw ValidationException::withMessages(['mock_portals' => 'Select at least one portal.']);
        }
        if ($only) {
            foreach (['allow_teachers', 'allow_qat_tests', 'allow_online_mcq_tests', 'allow_subjective_answers', 'is_question_based'] as $flag) {
                $data[$flag] = false;
            }
            $data['access_scope'] = [];
        }
        if ($portals === null) {
            return $data;
        }
        $validator = Validator::make(['portals' => $portals], [
            'portals' => ['array:parent,school'],
            'portals.*' => ['array:limit,inherit,scope,chapters'],
            'portals.*.limit' => ['present', 'nullable', 'integer', 'min:1', 'max:1000000'],
            'portals.*.inherit' => ['required', 'boolean'],
            'portals.*.scope' => ['present', 'nullable', 'array'],
            'portals.*.chapters' => ['sometimes', 'array'],
            'portals.*.chapters.*' => ['array', 'min:1'],
            'portals.*.chapters.*.*' => ['integer', 'min:1'],
        ]);
        if ($validator->fails()) {
            throw ValidationException::withMessages(['mock_portals' => $validator->errors()->first()]);
        }
        foreach ($portals as $key => $config) {
            $inherit = ! $only && (bool) $config['inherit'];
            $scope = SubscriptionAccess::normalizeScope($inherit ? ($data['access_scope'] ?? null) : $config['scope'], $maps);
            if ($scope === []) {
                throw ValidationException::withMessages(['mock_portals' => 'Choose curriculum access for the '.$key.' portal.']);
            }
            $rules = [];
            foreach ($config['chapters'] ?? [] as $subject => $ids) {
                if (! preg_match('/^([1-9]\d*):([1-9]\d*):([1-9]\d*)$/', $subject, $matches)) {
                    throw ValidationException::withMessages(['mock_portals' => 'Choose a valid subject for chapter access.']);
                }
                $ids = array_values(array_unique(array_map('intval', $ids)));
                if (Chapter::where('pattern_id', $matches[1])->where('class_id', $matches[2])->where('subject_id', $matches[3])
                    ->where('status', 1)->whereIn('id', $ids)->count() !== count($ids)) {
                    throw ValidationException::withMessages(['mock_portals' => 'Review the selected chapters for the '.$key.' portal.']);
                }
                $rules[$subject] = $ids;
            }
            $portals[$key] = [
                'inherit' => $inherit, 'scope' => $inherit ? null : $scope,
                'limit' => $config['limit'] === null ? null : (int) $config['limit'],
                'chapters' => $rules,
            ];
        }

        $data['mock_portals'] = $portals;
        $data['allow_mock_tests'] = $portals !== [];

        return $data;
    }
}
