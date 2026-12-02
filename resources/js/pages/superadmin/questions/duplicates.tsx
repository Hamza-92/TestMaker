import { Head, Link, router } from '@inertiajs/react';
import {
    CheckCircle2Icon,
    CopyCheckIcon,
    LoaderCircleIcon,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import {
    Badge,
    Button,
    Card,
    EmptyState,
    PageHeader,
    Pagination,
} from '@/components/tm';
import type { PageMeta } from '@/components/tm';
import { FloatingCombobox } from '@/components/ui/floating-combobox';
import type { ComboboxOptionItem } from '@/components/ui/floating-combobox';
import { usePermission } from '@/hooks/use-permission';
import { QuestionPreview } from './question-preview';
import type { QuestionPreviewRow } from './question-preview';

const path = '/superadmin/questions/duplicates';

type NamedOption = { id: number; name: string };
type Subject = { id: number; name_eng: string; name_ur: string | null };
type Scope = {
    pattern_id: number | null;
    class_id: number | null;
    subject_id: number | null;
};

interface DuplicateGroup {
    questions: Array<
        QuestionPreviewRow & {
            id: number;
            chapter: string;
            topic: string | null;
            type: string;
            source: string | null;
            active: boolean;
            href: string;
        }
    >;
}

interface DuplicateResults {
    scanned: number;
    matchingQuestions: number;
    groups: PageMeta & { data: DuplicateGroup[] };
}

function selectedOption(options: ComboboxOptionItem[], id: number | null) {
    return options.find((option) => option.id === id) ?? null;
}

export default function DuplicateQuestions({
    patterns,
    classes,
    subjects,
    scope,
    results,
}: {
    patterns: NamedOption[];
    classes: NamedOption[];
    subjects: Subject[];
    scope: Scope;
    results: DuplicateResults | null;
}) {
    const { can } = usePermission();
    const canEdit = can('questions.edit');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(false);
    const [savingQuestionId, setSavingQuestionId] = useState<number | null>(
        null,
    );
    const patternOptions = patterns.map(({ id, name }) => ({
        id,
        label: name,
    }));
    const classOptions = classes.map(({ id, name }) => ({ id, label: name }));
    const subjectOptions = subjects.map(({ id, name_eng, name_ur }) => ({
        id,
        label: [name_eng, name_ur].filter(Boolean).join(' · '),
    }));

    function load(next: Partial<Scope>, page?: number) {
        if (savingQuestionId !== null) {
            return;
        }

        setError(false);
        const filters = {
            pattern_id: next.pattern_id ?? undefined,
            class_id: next.class_id ?? undefined,
            subject_id: next.subject_id ?? undefined,
            page,
        };
        router.get(path, filters, {
            preserveState: true,
            preserveScroll: true,
            onStart: () => setLoading(true),
            onError: () => setError(true),
            onHttpException: () => {
                setError(true);

                return false;
            },
            onNetworkError: () => {
                setError(true);

                return false;
            },
            onFinish: () => setLoading(false),
        });
    }

    function changeStatus(question: DuplicateGroup['questions'][number]) {
        const status = !question.active;
        const showError = () => {
            toast.error('Could not change the question status.');
        };
        router.patch(
            question.href + '/status',
            { status },
            {
                preserveScroll: true,
                preserveState: true,
                onStart: () => setSavingQuestionId(question.id),
                onSuccess: () => {
                    toast.success(
                        status
                            ? 'Question activated.'
                            : 'Question deactivated.',
                    );
                },
                onError: showError,
                onHttpException: () => {
                    showError();

                    return false;
                },
                onNetworkError: () => {
                    showError();

                    return false;
                },
                onFinish: () => setSavingQuestionId(null),
            },
        );
    }

    return (
        <>
            <Head title="Duplicate Questions" />
            <div className="space-y-5 p-4 md:p-6">
                <PageHeader
                    title="Duplicate Questions"
                    actions={
                        <Button asChild variant="secondary">
                            <Link href="/superadmin/questions">
                                Question Bank
                            </Link>
                        </Button>
                    }
                />
                <Card className="grid gap-4 sm:grid-cols-3">
                    <FloatingCombobox
                        label="Pattern"
                        options={patternOptions}
                        value={selectedOption(patternOptions, scope.pattern_id)}
                        disabled={loading || savingQuestionId !== null}
                        onChange={(option) =>
                            load({
                                pattern_id: option ? Number(option.id) : null,
                            })
                        }
                    />
                    <FloatingCombobox
                        label="Class"
                        options={classOptions}
                        value={selectedOption(classOptions, scope.class_id)}
                        disabled={
                            loading ||
                            savingQuestionId !== null ||
                            !scope.pattern_id
                        }
                        onChange={(option) =>
                            load({
                                pattern_id: scope.pattern_id,
                                class_id: option ? Number(option.id) : null,
                            })
                        }
                    />
                    <FloatingCombobox
                        label="Subject"
                        options={subjectOptions}
                        value={selectedOption(subjectOptions, scope.subject_id)}
                        disabled={
                            loading ||
                            savingQuestionId !== null ||
                            !scope.class_id
                        }
                        onChange={(option) =>
                            load({
                                ...scope,
                                subject_id: option ? Number(option.id) : null,
                            })
                        }
                    />
                </Card>
                <section className="space-y-4" aria-busy={loading}>
                    {loading ? (
                        <p
                            role="status"
                            className="flex items-center gap-2 text-sm text-muted-foreground"
                        >
                            <LoaderCircleIcon className="size-4 animate-spin" />
                            {scope.class_id
                                ? 'Checking questions…'
                                : 'Loading options…'}
                        </p>
                    ) : error ? (
                        <p role="alert" className="text-sm text-destructive">
                            Could not load results. Try selecting the scope
                            again.
                        </p>
                    ) : results ? (
                        <>
                            <div aria-live="polite">
                                <h2 className="font-semibold">Scan results</h2>
                                <p className="mt-1 text-sm text-muted-foreground">
                                    {results.scanned.toLocaleString()} checked ·{' '}
                                    {results.matchingQuestions.toLocaleString()}{' '}
                                    matching questions ·{' '}
                                    {results.groups.total.toLocaleString()}{' '}
                                    {results.groups.total === 1
                                        ? 'group'
                                        : 'groups'}
                                </p>
                            </div>
                            {results.groups.data.length === 0 ? (
                                <EmptyState
                                    icon={CheckCircle2Icon}
                                    title={
                                        results.scanned
                                            ? 'No duplicate questions found'
                                            : 'No questions in this subject'
                                    }
                                />
                            ) : (
                                results.groups.data.map((group) => (
                                    <Card
                                        key={group.questions[0].id}
                                        padding="none"
                                    >
                                        <h3 className="border-b px-5 py-3 text-sm font-semibold">
                                            {group.questions.length} matching
                                            questions
                                        </h3>
                                        <div className="overflow-x-auto">
                                            <table className="w-full min-w-[680px] text-left text-sm">
                                                <thead className="border-b bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/50">
                                                    <tr>
                                                        {[
                                                            'Question',
                                                            'Chapter / Topic',
                                                            'Type',
                                                            'Source',
                                                            'Status',
                                                        ].map((heading) => (
                                                            <th
                                                                key={heading}
                                                                scope="col"
                                                                className="px-5 py-3"
                                                            >
                                                                {heading}
                                                            </th>
                                                        ))}
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                                    {group.questions.map(
                                                        (question) => (
                                                            <tr
                                                                key={
                                                                    question.id
                                                                }
                                                                className="align-top hover:bg-slate-50 dark:hover:bg-slate-800/40"
                                                            >
                                                                <td className="min-w-80 px-5 py-3">
                                                                    <QuestionPreview
                                                                        row={
                                                                            question
                                                                        }
                                                                        href={
                                                                            question.href
                                                                        }
                                                                    />
                                                                    <p className="mt-1 text-xs text-muted-foreground">
                                                                        #
                                                                        {
                                                                            question.id
                                                                        }
                                                                    </p>
                                                                </td>
                                                                <td className="px-5 py-3">
                                                                    <div dir="auto">
                                                                        {
                                                                            question.chapter
                                                                        }
                                                                    </div>
                                                                    {question.topic && (
                                                                        <div
                                                                            dir="auto"
                                                                            className="text-muted-foreground"
                                                                        >
                                                                            {
                                                                                question.topic
                                                                            }
                                                                        </div>
                                                                    )}
                                                                </td>
                                                                <td className="px-5 py-3">
                                                                    {
                                                                        question.type
                                                                    }
                                                                </td>
                                                                <td className="px-5 py-3">
                                                                    {question.source ??
                                                                        '—'}
                                                                </td>
                                                                <td className="px-5 py-3">
                                                                    <div className="flex items-center gap-2">
                                                                        <Badge
                                                                            tone={
                                                                                question.active
                                                                                    ? 'saved'
                                                                                    : 'neutral'
                                                                            }
                                                                        >
                                                                            {question.active
                                                                                ? 'Active'
                                                                                : 'Inactive'}
                                                                        </Badge>
                                                                        {canEdit && (
                                                                            <Button
                                                                                type="button"
                                                                                size="sm"
                                                                                disabled={
                                                                                    savingQuestionId !==
                                                                                    null
                                                                                }
                                                                                aria-label={`${question.active ? 'Deactivate' : 'Activate'} question #${question.id}`}
                                                                                onClick={() =>
                                                                                    changeStatus(
                                                                                        question,
                                                                                    )
                                                                                }
                                                                            >
                                                                                {savingQuestionId ===
                                                                                question.id
                                                                                    ? 'Saving…'
                                                                                    : question.active
                                                                                      ? 'Deactivate'
                                                                                      : 'Activate'}
                                                                            </Button>
                                                                        )}
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        ),
                                                    )}
                                                </tbody>
                                            </table>
                                        </div>
                                    </Card>
                                ))
                            )}
                            <Pagination
                                meta={results.groups}
                                label="duplicate groups"
                                onPageChange={(page) => load(scope, page)}
                            />
                        </>
                    ) : (
                        <EmptyState
                            icon={CopyCheckIcon}
                            title="Select a pattern, class, and subject"
                            hint="The scan compares question content across all chapters and topics in the selected subject."
                        />
                    )}
                </section>
            </div>
        </>
    );
}
