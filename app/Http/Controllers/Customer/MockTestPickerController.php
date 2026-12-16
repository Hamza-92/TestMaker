<?php

namespace App\Http\Controllers\Customer;

use App\Http\Controllers\Controller;
use App\Models\Chapter;
use App\Models\MockTestAttempt;
use App\Models\Question;
use App\Support\AppUserAccess;
use App\Support\MockTests\MockTestCatalog;
use App\Support\MockTests\MockTestPortals;
use App\Support\Questions\QuestionSubmissionCatalog;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class MockTestPickerController extends Controller
{
    public function __invoke(Request $request, QuestionSubmissionCatalog $catalog, MockTestCatalog $mockTests, MockTestPortals $portals): Response
    {
        $validator = Validator::make($request->query(), [
            'curriculum' => ['required_with:class,subject,chapter', 'integer', 'min:1'],
            'class' => ['required_with:subject,chapter', 'integer', 'min:1'],
            'subject' => ['required_with:chapter', 'integer', 'min:1'],
            'chapter' => ['sometimes', 'required', 'integer', 'min:1'],
        ]);
        abort_if($validator->fails(), 404);

        $user = $request->user();
        $access = AppUserAccess::resolve($user);
        $portal = $portals->resolve();
        $child = $portals->child($portal);
        $parameters = $portals->parameters($portal);
        if ($child) {
            $parameters['child'] = $child->id;
        }
        $navigation = [
            'picker_url' => route('customer.mock-tests.tests.index', $parameters, false),
            'portal_url' => route('customer.mock-tests.portal.show', ['portal' => $portal, 'child' => $child?->id], false),
            'child_name' => $child?->name,
        ];

        $scopes = collect($catalog->scopes($access, activeOnly: true));
        if ($child) {
            $scopes = $scopes->where('class_id', $child->class_id);
        }
        $selection = [];
        $steps = [
            'curriculum' => ['pattern_id', 'pattern'],
            'class' => ['class_id', 'class_name'],
            'subject' => ['subject_id', 'subject'],
        ];

        foreach ($steps as $key => [$idField, $nameField]) {
            $id = $request->integer($key);
            if ($key === 'class' && $child && ! $id) {
                $id = (int) $child->class_id;
            }
            if ($id === 0) {
                return Inertia::render('customer/mock-tests/picker', [
                    ...$navigation,
                    'stage' => $key,
                    'selection' => (object) $selection,
                    'options' => $scopes->unique($idField)->map(fn ($scope) => [
                        'id' => (int) $scope->{$idField},
                        'name' => $scope->{$nameField},
                        'name_ur' => $key === 'subject' ? $scope->subject_ur : null,
                    ])->values(),
                ]);
            }

            $scopes = $scopes->where($idField, $id);
            abort_if($scopes->isEmpty(), 404);
            $selection[$key] = ['id' => $id, 'name' => $scopes->first()->{$nameField}];
        }

        $curriculum = $selection['curriculum']['id'];
        $class = $selection['class']['id'];
        $subject = $selection['subject']['id'];
        $chapters = $catalog->chapters($curriculum, $class, $subject, $access);

        $chapterId = $request->integer('chapter');
        if ($chapterId !== 0) {
            $chapter = $chapters->firstWhere('id', $chapterId);
            abort_unless($chapter, 404);

            $questionCount = 0;
            $sourceCounts = [];
            foreach ($mockTests->eligibleQuestions([$chapterId], $curriculum, $class, $subject, $access) as $question) {
                $questionCount++;
                $source = Question::normalizeSource($question->source);
                if ($source !== null) {
                    $sourceCounts[$source] = ($sourceCounts[$source] ?? 0) + 1;
                }
            }
            abort_if($questionCount === 0, 404);

            return Inertia::render('customer/mock-tests/setup', [
                'selection' => $selection,
                'chapter' => [
                    'id' => $chapterId,
                    'name' => $chapter->name,
                    'name_ur' => $chapter->name_ur,
                    'number' => $chapter->chapter_number,
                    'question_count' => $questionCount,
                ],
                'source_options' => collect(Question::sourceOptions())
                    ->filter(fn (string $label, string $value) => isset($sourceCounts[$value]))
                    ->map(fn (string $label, string $value) => [
                        'value' => $value,
                        'label' => $label,
                        'question_count' => $sourceCounts[$value],
                    ])
                    ->values(),
                'child_name' => $child?->name,
                'start_url' => route('customer.mock-tests.attempts.store', ['chapter' => $chapterId] + $parameters, false),
                'start_token' => (string) Str::uuid(),
                'max_duration_minutes' => MockTestAttempt::MAX_DURATION_MINUTES,
                'chapters_url' => route('customer.mock-tests.tests.index', [
                    ...$parameters,
                    'curriculum' => $curriculum,
                    'class' => $class,
                    'subject' => $subject,
                ], false),
            ]);
        }

        $counts = [];
        foreach ($mockTests->eligibleQuestions($chapters->pluck('id')->all(), $curriculum, $class, $subject, $access) as $question) {
            $counts[$question->chapter_id] = ($counts[$question->chapter_id] ?? 0) + 1;
        }

        return Inertia::render('customer/mock-tests/picker', [
            ...$navigation,
            'stage' => 'chapter',
            'selection' => (object) $selection,
            'options' => $chapters->map(fn (Chapter $chapter) => [
                'id' => $chapter->id,
                'name' => $chapter->name,
                'name_ur' => $chapter->name_ur,
                'number' => $chapter->chapter_number,
                'group' => $chapter->group_heading ?: $chapter->group_name,
                'question_count' => $counts[$chapter->id] ?? 0,
            ])->values(),
        ]);
    }
}
