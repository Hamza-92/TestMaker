import { Head, Link, router, useForm } from '@inertiajs/react';
import { ArrowLeftIcon, ClipboardListIcon } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, EmptyState, PageHeader } from '@/components/tm';
import { QuestionContent } from '@/pages/customer/papers/paper-layouts/questions/question-content';
import {
    createEmptyQuestionContent,
    QuestionForm,
} from '@/pages/superadmin/questions/form';
import type {
    ChapterOption,
    MediumOption,
    QuestionContentFormData,
    QuestionFormData,
    QuestionOptionFormData,
    QuestionTypeOption,
    SourceOption,
} from '@/pages/superadmin/questions/form';
import { SubmissionStatusBadge } from './index';
import type { SubmissionRow } from './index';

interface Submission extends SubmissionRow {
    pattern: string | null;
    class_name: string | null;
    subject: string | null;
    revision: number;
    chapter_id: number | null;
    topic_id: number | null;
    question_type_id: number | null;
    payload: {
        medium_id: number | null;
        source: string | null;
        status: boolean;
        content: Partial<QuestionContentFormData>;
    };
    canWithdraw: boolean;
    canReject: boolean;
    publishedHref: string | null;
}

interface FormOptions {
    chapters: ChapterOption[];
    questionTypes: QuestionTypeOption[];
    sourceOptions: SourceOption[];
    mediumOptions: MediumOption[];
}

function SubmissionDetails({ submission }: { submission: Submission }) {
    const fields = [
        ['Pattern', submission.pattern],
        ['Class', submission.class_name],
        ['Subject', submission.subject],
        ['Question Type', submission.type],
        ['Chapter', submission.chapter],
        ['Topic', submission.topic],
        ['Customer', submission.customer],
        ['Status', <SubmissionStatusBadge status={submission.status} />],
    ] as const;

    return (
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
            {fields
                .filter(([, value]) => value)
                .map(([label, value]) => (
                    <div key={label} className="min-w-0 space-y-1">
                        <dt className="text-xs font-medium text-muted-foreground">
                            {label}
                        </dt>
                        <dd
                            dir="auto"
                            className="break-words text-sm font-semibold"
                        >
                            {value}
                        </dd>
                    </div>
                ))}
        </dl>
    );
}

function Text({ english, urdu }: { english?: string; urdu?: string }) {
    const className =
        'min-w-0 break-words [&_img]:max-h-64 [&_img]:max-w-full [&_img]:object-contain';

    return (
        <div
            className={
                english && urdu ? 'grid gap-3 md:grid-cols-2' : 'space-y-2'
            }
        >
            {english && (
                <QuestionContent value={english} className={className} />
            )}
            {urdu && (
                <div dir="rtl">
                    <QuestionContent value={urdu} className={className} />
                </div>
            )}
        </div>
    );
}

function Choices({ options }: { options: QuestionOptionFormData[] }) {
    return (
        options.some((option) => option.text_en || option.text_ur) && (
            <ol className="list-decimal space-y-2 pl-5">
                {options
                    .filter((option) => option.text_en || option.text_ur)
                    .map((option, index) => (
                        <li key={index}>
                            <Text
                                english={option.text_en}
                                urdu={option.text_ur}
                            />
                            {option.is_correct && (
                                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                                    Correct
                                </p>
                            )}
                        </li>
                    ))}
            </ol>
        )
    );
}

function SubmissionContent({
    content,
}: {
    content: Partial<QuestionContentFormData>;
}) {
    const fields = [
        ['Passage', content.passage_en, content.passage_ur],
        ['Instructions', content.intro_en, content.intro_ur],
        ['Statement', content.prompt_en, content.prompt_ur],
        ['Shared statement', content.shared_en, content.shared_ur],
        ['Description', content.guidance_en, content.guidance_ur],
        ['Answer', content.answer_en, content.answer_ur],
    ] as const;

    return (
        <Card className="space-y-4 text-sm">
            {fields
                .filter(([, english, urdu]) => english || urdu)
                .map(([label, english, urdu]) => (
                    <div key={label} className="space-y-1">
                        <p className="font-semibold">{label}</p>
                        <Text english={english} urdu={urdu} />
                    </div>
                ))}
            <Choices options={content.options ?? []} />
            {content.correct_boolean && (
                <p>
                    Correct answer:{' '}
                    {content.correct_boolean === 'true' ? 'True' : 'False'}
                </p>
            )}
            {content.items?.map((item, index) => (
                <div key={index} className="space-y-2 border-t pt-3">
                    <p className="font-semibold">Part {index + 1}</p>
                    <Text english={item.prompt_en} urdu={item.prompt_ur} />
                    <Choices options={item.options ?? []} />
                    {(item.answer_en || item.answer_ur) && (
                        <>
                            <p className="font-medium">Answer</p>
                            <Text
                                english={item.answer_en}
                                urdu={item.answer_ur}
                            />
                        </>
                    )}
                </div>
            ))}
            {content.pairs?.map((pair, index) => (
                <div
                    key={index}
                    className="grid gap-3 border-t pt-3 sm:grid-cols-2"
                >
                    <Text english={pair.left_en} urdu={pair.left_ur} />
                    <Text english={pair.right_en} urdu={pair.right_ur} />
                </div>
            ))}
        </Card>
    );
}

function SubmissionEditor({
    review,
    submission,
    options,
    onClose,
    initialChapterId,
    initialTopicId,
}: {
    review: boolean;
    submission: Submission | null;
    options: FormOptions;
    onClose: () => void;
    initialChapterId?: number | null;
    initialTopicId?: number | null;
}) {
    const base = review ? '/superadmin/review-questions' : '/my-questions';
    const href = submission?.href ?? base;
    const data = submission?.payload;
    const form = useForm<QuestionFormData>({
        question_type_id: String(submission?.question_type_id ?? ''),
        chapter_id: String(submission?.chapter_id ?? initialChapterId ?? ''),
        topic_id: String(submission?.topic_id ?? initialTopicId ?? ''),
        medium_id: String(
            data?.medium_id ??
                options.mediumOptions.find((medium) => medium.name === 'Both')
                    ?.id ??
                '',
        ),
        source: data?.source ?? '',
        status: data?.status === false ? '0' : '1',
        revision: submission ? String(submission.revision) : undefined,
        content: { ...createEmptyQuestionContent(), ...data?.content },
    });

    function submit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const visit = { preserveScroll: true, onSuccess: onClose };

        if (review) {
            form.post(href + '/approve', visit);
        } else if (submission) {
            form.put(href, visit);
        } else {
            form.post(href, visit);
        }
    }

    return (
        <Card className="space-y-3">
            {(form.errors.revision || form.errors.content) && (
                <p role="alert" className="text-sm text-destructive">
                    {String(form.errors.revision ?? form.errors.content)}
                </p>
            )}
            <QuestionForm
                embedded
                title={review ? 'Finalize question' : 'Question details'}
                submitLabel={
                    review
                        ? 'Approve and Add to Bank'
                        : submission?.status === 'pending'
                          ? 'Save Changes'
                          : 'Submit for Review'
                }
                backHref={href}
                form={form}
                {...options}
                onSubmit={submit}
                onCancel={submission ? onClose : () => router.visit(base)}
                imageUploadUrl={
                    review ? href + '/images' : '/my-questions/images'
                }
                submissionMode={review ? 'review' : 'customer'}
            />
        </Card>
    );
}

export default function ShowSubmission({
    review,
    submission,
    formOptions,
    matches,
    initialChapterId,
    initialTopicId,
}: {
    review: boolean;
    submission: Submission | null;
    formOptions: FormOptions | null;
    matches: Array<{ id: number; href: string }>;
    initialChapterId?: number | null;
    initialTopicId?: number | null;
}) {
    const base = review ? '/superadmin/review-questions' : '/my-questions';
    const [editing, setEditing] = useState(submission === null || review);
    const [rejecting, setRejecting] = useState(false);
    const decision = useForm({
        reason: '',
        revision: submission?.revision ?? 0,
    });
    const title =
        submission === null
            ? 'Add Question'
            : review
              ? 'Review Submission'
              : 'Question Submission';

    return (
        <div className="space-y-5 p-4 md:p-6">
            <Head title={title} />
            <div className="flex items-center gap-3">
                <Button asChild size="icon">
                    <Link
                        href={base}
                        aria-label={
                            review
                                ? 'Back to Review Questions'
                                : 'Back to My Questions'
                        }
                        title="Back"
                    >
                        <ArrowLeftIcon aria-hidden="true" />
                    </Link>
                </Button>
                <PageHeader title={title} />
            </div>
            {submission && (
                <Card className="flex flex-col gap-4">
                    <SubmissionDetails submission={submission} />
                    {submission.reason && (
                        <p className="whitespace-pre-wrap text-sm">
                            Reason: {submission.reason}
                        </p>
                    )}
                    <div className="flex flex-wrap gap-2 empty:hidden">
                        {!editing && !!formOptions?.chapters.length && (
                            <Button
                                variant="primary"
                                onClick={() => setEditing(true)}
                            >
                                {review
                                    ? 'Edit and Approve'
                                    : submission.status === 'rejected'
                                      ? 'Revise and Resubmit'
                                      : 'Edit Question'}
                            </Button>
                        )}
                        {submission.canReject && (
                            <Button onClick={() => setRejecting(!rejecting)}>
                                Reject
                            </Button>
                        )}
                        {submission.canWithdraw && (
                            <Button
                                disabled={decision.processing}
                                onClick={() => {
                                    if (
                                        window.confirm(
                                            'Withdraw this submission?',
                                        )
                                    ) {
                                        decision.delete(submission.href);
                                    }
                                }}
                            >
                                Withdraw
                            </Button>
                        )}
                        {submission.publishedHref && (
                            <Button asChild>
                                <Link href={submission.publishedHref}>
                                    Open in Question Bank
                                </Link>
                            </Button>
                        )}
                    </div>
                    {decision.errors.revision && (
                        <p role="alert" className="text-sm text-destructive">
                            {decision.errors.revision}
                        </p>
                    )}
                    {rejecting && submission.canReject && (
                        <form
                            className="space-y-2"
                            onSubmit={(event) => {
                                event.preventDefault();
                                decision.post(submission.href + '/reject', {
                                    onSuccess: () => setRejecting(false),
                                });
                            }}
                        >
                            <label className="grid gap-1 text-sm font-medium">
                                Reason shown to the customer
                                <textarea
                                    required
                                    maxLength={2000}
                                    rows={3}
                                    className="rounded-lg border border-input bg-background p-2"
                                    value={decision.data.reason}
                                    onChange={(event) =>
                                        decision.setData(
                                            'reason',
                                            event.target.value,
                                        )
                                    }
                                />
                            </label>
                            {decision.errors.reason && (
                                <p
                                    role="alert"
                                    className="text-sm text-destructive"
                                >
                                    {decision.errors.reason}
                                </p>
                            )}
                            <Button
                                type="submit"
                                variant="danger"
                                disabled={decision.processing}
                            >
                                Reject Submission
                            </Button>
                        </form>
                    )}
                </Card>
            )}
            {matches.length > 0 && (
                <Card className="space-y-2 text-sm">
                    <h2 className="font-semibold">
                        Matching questions in the bank
                    </h2>
                    <ul className="flex flex-wrap gap-3">
                        {matches.map((match) => (
                            <li key={match.id}>
                                <a
                                    href={match.href}
                                    target="_blank"
                                    rel="noopener"
                                    className="font-medium text-brand-600 hover:underline"
                                >
                                    Question #{match.id}
                                </a>
                            </li>
                        ))}
                    </ul>
                </Card>
            )}
            {formOptions?.chapters.length &&
            formOptions.questionTypes.length &&
            editing &&
            !rejecting ? (
                <SubmissionEditor
                    key={submission?.revision ?? 'new'}
                    review={review}
                    submission={submission}
                    options={formOptions}
                    initialChapterId={initialChapterId}
                    initialTopicId={initialTopicId}
                    onClose={() => setEditing(false)}
                />
            ) : submission ? (
                <SubmissionContent content={submission.payload.content} />
            ) : (
                <EmptyState
                    icon={ClipboardListIcon}
                    title={
                        formOptions?.chapters.length
                            ? 'No question types have been added to this subject yet'
                            : 'No chapters available for this subject'
                    }
                />
            )}
        </div>
    );
}
