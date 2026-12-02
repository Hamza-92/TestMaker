<?php

namespace App\Http\Controllers;

use App\Enums\AuditEvent;
use App\Http\Requests\QuestionSubmissionRequest;
use App\Models\AuditLog;
use App\Models\Question;
use App\Models\QuestionSubmission;
use App\Models\QuestionType;
use App\Models\Topic;
use App\Support\AppUserAccess;
use App\Support\Questions\QuestionDuplicateFinder;
use App\Support\Questions\QuestionPayload;
use App\Support\Questions\QuestionSubmissionCatalog;
use App\Support\Questions\QuestionSubmissionImages;
use App\Support\Questions\QuestionTypeSchemaRegistry;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class QuestionSubmissionController extends Controller
{
    public function __construct(private QuestionSubmissionCatalog $catalog) {}

    public function index(Request $request): Response
    {
        $review = $request->routeIs('superadmin.review-questions.*');
        $filters = $request->validate([
            'pattern_id' => ['nullable', 'integer', 'min:1'],
            'class_id' => ['nullable', 'integer', 'min:1'],
            'subject_id' => ['nullable', 'integer', 'min:1'],
            'chapter_id' => ['nullable', 'integer', 'min:1'],
            'topic_id' => ['nullable', 'integer', 'min:1'],
            'status' => ['nullable', Rule::in(['all', QuestionSubmission::PENDING, QuestionSubmission::APPROVED, QuestionSubmission::REJECTED])],
            'customer' => ['nullable', 'string', 'max:100'],
        ]);
        $filters['status'] ??= $review ? QuestionSubmission::PENDING : 'all';
        $customer = $review ? trim($filters['customer'] ?? '') : '';
        $access = $review ? null : AppUserAccess::resolve($request->user());
        $chapters = isset($filters['pattern_id'], $filters['class_id'], $filters['subject_id'])
            ? $this->catalog->chapters($filters['pattern_id'], $filters['class_id'], $filters['subject_id'], $access)
            : collect();
        $topics = $chapters->first()?->effectiveSubjectType() === 'topic-wise'
            ? $chapters->firstWhere('id', $filters['chapter_id'] ?? null)?->topics
            : null;

        $items = QuestionSubmission::query()
            ->when(! $review, fn ($query) => $query->where('user_id', $request->user()->id))
            ->when($filters['status'] !== 'all', fn ($query) => $query->where('status', $filters['status']))
            ->when($filters['chapter_id'] ?? null, fn ($query, $id) => $query->where('chapter_id', $id))
            ->when($filters['topic_id'] ?? null, fn ($query, $id) => $query->where('topic_id', $id))
            ->when($customer !== '', fn ($query) => $query->whereHas('user', fn ($query) => $query
                ->where('name', 'like', '%'.$customer.'%')))
            ->when(array_filter(array_intersect_key($filters, array_flip(['pattern_id', 'class_id', 'subject_id']))),
                fn ($query, $scope) => $query->whereHas('chapter', fn ($query) => $query->where($scope)))
            ->with(['chapter.subject:id,name_eng', 'chapter.schoolClass:id,name', 'chapter.pattern:id,name',
                'topic:id,name', 'questionType:id,name', 'user:id,name'])
            ->latest('updated_at')->orderByDesc('id')->paginate(20)->withQueryString()
            ->through(fn (QuestionSubmission $submission) => $this->row($submission, $review));

        return Inertia::render($review ? 'superadmin/question-submissions/index' : 'customer/question-submissions/index', [
            'review' => $review,
            'items' => $items,
            'filters' => $filters,
            'scopes' => $this->catalog->scopes($access),
            'chapters' => $chapters->map->only(['id', 'name', 'name_ur'])->values(),
            'topics' => $topics?->map->only(['id', 'name', 'name_ur'])->values() ?? [],
        ]);
    }

    public function create(Request $request): Response
    {
        $scope = $request->validate([
            'pattern_id' => ['required', 'integer', 'min:1'],
            'class_id' => ['required', 'integer', 'min:1'],
            'subject_id' => ['required', 'integer', 'min:1'],
            'chapter_id' => ['nullable', 'integer', 'min:1'],
            'topic_id' => ['nullable', 'integer', 'min:1'],
        ]);
        $options = $this->catalog->form($scope['pattern_id'], $scope['class_id'], $scope['subject_id'], AppUserAccess::resolve($request->user()));
        $chapter = $options['chapters']->firstWhere('id', $scope['chapter_id'] ?? null);
        $topic = collect($chapter['topics'] ?? [])->firstWhere('id', $scope['topic_id'] ?? null);

        return Inertia::render('customer/question-submissions/show', [
            'review' => false,
            'formOptions' => $options,
            'submission' => null,
            'matches' => [],
            'initialChapterId' => $chapter['id'] ?? null,
            'initialTopicId' => $topic['id'] ?? null,
        ]);
    }

    public function show(Request $request, QuestionSubmission $submission, QuestionDuplicateFinder $duplicates): Response
    {
        $review = $request->routeIs('superadmin.review-questions.*');
        if (! $review) {
            $this->assertOwner($request, $submission);
        }

        $submission->load(['chapter.subject', 'chapter.pattern', 'chapter.schoolClass', 'topic', 'questionType', 'user:id,name']);
        $chapter = $submission->chapter;
        $access = $review ? null : AppUserAccess::resolve($request->user());
        $canAccess = $chapter !== null && ($review || AppUserAccess::allowsSubject($access, $chapter->pattern_id, $chapter->class_id, $chapter->subject_id));
        $canEdit = $canAccess && ($review
            ? $submission->status === QuestionSubmission::PENDING && Gate::allows('questions.edit') && Gate::allows('questions.create')
            : $submission->status !== QuestionSubmission::APPROVED);
        $options = $canEdit
            ? $this->catalog->form($chapter->pattern_id, $chapter->class_id, $chapter->subject_id, $access, $submission->question_type_id)
            : null;
        $matches = $review && $canAccess && $submission->status === QuestionSubmission::PENDING
            ? $duplicates->matchesForSubmission($chapter, $submission->payload)
            : [];

        return Inertia::render($review ? 'superadmin/question-submissions/show' : 'customer/question-submissions/show', [
            'review' => $review,
            'submission' => $this->row($submission, $review) + [
                'pattern' => $chapter?->pattern?->name,
                'class_name' => $chapter?->schoolClass?->name,
                'subject' => $chapter?->subject?->name_eng,
                'revision' => $submission->revision,
                'chapter_id' => $submission->chapter_id,
                'topic_id' => $submission->topic_id,
                'question_type_id' => $submission->question_type_id,
                'payload' => $submission->payload,
                'canWithdraw' => ! $review && $submission->status !== QuestionSubmission::APPROVED,
                'canReject' => $review && $submission->status === QuestionSubmission::PENDING && Gate::allows('questions.edit'),
                'publishedHref' => $review && $submission->published_question_id !== null
                    ? route('superadmin.questions.show', $submission->published_question_id, false) : null,
            ],
            'formOptions' => $options,
            'matches' => $matches,
        ]);
    }

    public function store(QuestionSubmissionRequest $request): RedirectResponse
    {
        [$payload] = $this->build($request, (int) $request->user()->id, customer: true);
        $submission = QuestionSubmission::create($this->submissionValues($payload) + ['user_id' => $request->user()->id]);

        return to_route('customer.my-questions.show', $submission)->with('success', 'Question submitted for review.');
    }

    public function update(QuestionSubmissionRequest $request, QuestionSubmission $submission): RedirectResponse
    {
        $this->assertOwner($request, $submission);
        DB::transaction(function () use ($request, $submission): void {
            $locked = $this->locked($submission, $request->integer('revision'));
            abort_if($locked->status === QuestionSubmission::APPROVED, 403);
            [$payload] = $this->build($request, (int) $locked->user_id, customer: true, existing: $locked);
            $locked->update($this->submissionValues($payload) + [
                'status' => QuestionSubmission::PENDING,
                'revision' => $locked->revision + 1,
                'reviewed_by' => null,
                'review_reason' => null,
                'reviewed_at' => null,
            ]);
        }, 3);

        return to_route('customer.my-questions.show', $submission)->with('success', 'Question submitted for review.');
    }

    public function destroy(Request $request, QuestionSubmission $submission): RedirectResponse
    {
        $this->assertOwner($request, $submission);
        $revision = $request->validate(['revision' => ['required', 'integer', 'min:1']])['revision'];
        DB::transaction(function () use ($submission, $revision): void {
            $locked = $this->locked($submission, (int) $revision);
            abort_if($locked->status === QuestionSubmission::APPROVED, 403);
            $locked->delete();
        }, 3);

        return to_route('customer.my-questions.index')->with('success', 'Submission withdrawn.');
    }

    public function approve(QuestionSubmissionRequest $request, QuestionSubmission $submission): RedirectResponse
    {
        DB::transaction(function () use ($request, $submission): void {
            $locked = $this->locked($submission, $request->integer('revision'), pendingOnly: true);
            [$payload, $options, $images] = $this->build($request, (int) $locked->user_id);
            [$payload, $options] = QuestionSubmissionImages::publish($payload, $options, $images);
            $question = Question::create($payload + ['created_by' => $request->user()->id]);
            $question->options()->createMany($options);
            AuditLog::record($question, AuditEvent::Created, newValues: ['submission_id' => $locked->id],
                notes: 'Published from a customer question submission.');

            $locked->update($this->submissionValues($payload) + [
                ...$this->reviewValues($request, $locked, QuestionSubmission::APPROVED),
                'published_question_id' => $question->id,
            ]);
        }, 3);

        return to_route('superadmin.review-questions.show', $submission)->with('success', 'Question approved and added to the bank.');
    }

    public function reject(Request $request, QuestionSubmission $submission): RedirectResponse
    {
        $data = $request->validate([
            'revision' => ['required', 'integer', 'min:1'],
            'reason' => ['required', 'string', 'max:2000'],
        ]);
        DB::transaction(function () use ($request, $submission, $data): void {
            $locked = $this->locked($submission, (int) $data['revision'], pendingOnly: true);
            $locked->update($this->reviewValues($request, $locked, QuestionSubmission::REJECTED) + ['review_reason' => $data['reason']]);
        }, 3);

        return to_route('superadmin.review-questions.show', $submission)->with('success', 'Question rejected.');
    }

    private function build(QuestionSubmissionRequest $request, int $ownerId, bool $customer = false, ?QuestionSubmission $existing = null): array
    {
        $data = $request->validated();
        $chapter = $this->catalog->activeChapters()->with('subject')->findOrFail($data['chapter_id']);
        $type = QuestionType::query()->where('status', 1)->findOrFail($data['question_type_id']);
        $topicId = $data['topic_id'] ?? null;
        if ($topicId !== null && ! Topic::query()->whereKey($topicId)->where('chapter_id', $chapter->id)->where('status', 1)->exists()) {
            throw ValidationException::withMessages(['topic_id' => 'Select an active topic in this chapter.']);
        }
        if ($customer) {
            $access = AppUserAccess::resolve($request->user());
            $scope = [(int) $chapter->pattern_id, (int) $chapter->class_id, (int) $chapter->subject_id];
            abort_unless(AppUserAccess::allowsSubject($access, ...$scope)
                && AppUserAccess::allowsChapter($access, ...[...$scope, (int) $chapter->id])
                && ($topicId === null || AppUserAccess::allowsTopic($access, ...[...$scope, (int) $topicId])), 403);
            $scopeKeys = ['pattern_id', 'class_id', 'subject_id'];
            $keptType = $existing?->question_type_id === $type->id
                && $existing->chapter?->only($scopeKeys) === $chapter->only($scopeKeys);
            if (! $keptType && ! in_array((int) $type->id, $this->catalog->bankTypeIds($chapter), true)) {
                throw ValidationException::withMessages(['question_type_id' => 'Select a question type already used in this subject.']);
            }
            $data['status'] = true;
        }
        $data['is_past_qat_paper'] = false;
        if (strlen(json_encode($data['content'], JSON_UNESCAPED_UNICODE)) > 500000
            || collect(Arr::flatten($data['content']))->contains(fn ($part) => is_string($part) && strlen($part) > 60000)) {
            throw ValidationException::withMessages(['content' => 'The question is too long. Shorten its text or move images into the uploader.']);
        }
        [$payload, $options] = QuestionPayload::build($data, $type, $chapter);
        $images = QuestionSubmissionImages::validate($payload['content'], $ownerId);

        return [$payload, $options, $images];
    }

    private function locked(QuestionSubmission $submission, int $revision, bool $pendingOnly = false): QuestionSubmission
    {
        $locked = QuestionSubmission::query()->lockForUpdate()->findOrFail($submission->id);
        if (($pendingOnly && $locked->status !== QuestionSubmission::PENDING) || $locked->revision !== $revision) {
            throw ValidationException::withMessages(['revision' => 'This submission has changed. Reload the page to continue.']);
        }

        return $locked;
    }

    private function assertOwner(Request $request, QuestionSubmission $submission): void
    {
        abort_unless((int) $submission->user_id === (int) $request->user()->id, 404);
    }

    private function submissionValues(array $payload): array
    {
        return [
            'chapter_id' => $payload['chapter_id'],
            'topic_id' => $payload['topic_id'],
            'question_type_id' => $payload['question_type_id'],
            'payload' => $payload,
        ];
    }

    private function reviewValues(Request $request, QuestionSubmission $submission, string $status): array
    {
        return [
            'status' => $status,
            'revision' => $submission->revision + 1,
            'reviewed_by' => $request->user()->id,
            'reviewed_at' => now(),
        ];
    }

    private function row(QuestionSubmission $submission, bool $review): array
    {
        $question = new Question($submission->payload);
        $type = $submission->questionType ?? new QuestionType;

        return [
            'id' => $submission->id,
            ...QuestionTypeSchemaRegistry::preview($question, QuestionTypeSchemaRegistry::typeForQuestion($question, $type)),
            'chapter' => $submission->chapter?->name,
            'topic' => $submission->topic?->name,
            'scope' => array_values(array_filter([
                $submission->chapter?->pattern?->name,
                $submission->chapter?->schoolClass?->name,
                $submission->chapter?->subject?->name_eng,
            ])),
            'type' => $submission->questionType?->name,
            'customer' => $review ? $submission->user?->name : null,
            'status' => $submission->status,
            'reason' => $submission->review_reason,
            'updated_at' => $submission->updated_at->toDateString(),
            'href' => route($review ? 'superadmin.review-questions.show' : 'customer.my-questions.show', $submission, false),
        ];
    }
}
