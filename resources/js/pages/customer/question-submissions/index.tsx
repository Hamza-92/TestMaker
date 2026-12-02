import { Head, Link, router } from '@inertiajs/react';
import { ClipboardListIcon, PlusIcon } from 'lucide-react';
import { useState } from 'react';
import {
    Badge,
    Button,
    Card,
    EmptyState,
    Input,
    PageHeader,
    Pagination,
} from '@/components/tm';
import type { PageMeta } from '@/components/tm';
import { QuestionFormSelect } from '@/pages/superadmin/questions/question-form-select';
import { QuestionPreview } from '@/pages/superadmin/questions/question-preview';
import type { QuestionPreviewRow } from '@/pages/superadmin/questions/question-preview';

export type SubmissionStatus = 'pending' | 'approved' | 'rejected';

export type SubmissionRow = QuestionPreviewRow & {
    id: number;
    chapter: string | null;
    topic: string | null;
    scope: string[];
    type: string | null;
    customer: string | null;
    status: SubmissionStatus;
    reason: string | null;
    updated_at: string;
    href: string;
};

interface Filters {
    pattern_id?: string | number | null;
    class_id?: string | number | null;
    subject_id?: string | number | null;
    chapter_id?: string | number | null;
    topic_id?: string | number | null;
    status: SubmissionStatus | 'all';
    customer?: string | null;
}

interface ScopeRow {
    pattern_id: number;
    class_id: number;
    subject_id: number;
    pattern: string;
    class_name: string;
    subject: string;
    subject_ur: string | null;
}

type Location = { id: number; name: string; name_ur: string | null };

function locationOptions(items: Location[], emptyLabel: string) {
    return new Map([
        ['', emptyLabel],
        ...items.map(
            ({ id, name, name_ur }) =>
                [
                    String(id),
                    [name, name_ur].filter(Boolean).join(' · '),
                ] as const,
        ),
    ]);
}

const statuses = {
    pending: 'Pending',
    approved: 'Approved',
    rejected: 'Rejected',
};

export function SubmissionStatusBadge({
    status,
}: {
    status: SubmissionStatus;
}) {
    return (
        <Badge
            tone={
                status === 'approved'
                    ? 'saved'
                    : status === 'rejected'
                      ? 'danger'
                      : 'draft'
            }
        >
            {statuses[status]}
        </Badge>
    );
}

function FilterSelect({
    label,
    items,
    value,
    onChange,
    disabled,
}: {
    label: string;
    items: Map<string, string>;
    value?: string | number | null;
    onChange: (value: string) => void;
    disabled?: boolean;
}) {
    return (
        <div className="grid gap-1.5 text-sm">
            <span className="font-medium">{label}</span>
            <QuestionFormSelect
                searchable
                searchPlaceholder={`Search ${label.toLowerCase()} options`}
                placeholder={`Select ${label.toLowerCase()}`}
                options={Array.from(items, ([id, name]) => ({
                    value: id,
                    label: name,
                }))}
                value={String(value ?? '')}
                onValueChange={onChange}
                disabled={disabled}
            />
        </div>
    );
}

export default function QuestionSubmissions({
    review,
    filters,
    scopes,
    chapters,
    topics,
    items,
}: {
    review: boolean;
    filters: Filters;
    scopes: ScopeRow[];
    chapters: Location[];
    topics: Location[];
    items: PageMeta & { data: SubmissionRow[] };
}) {
    const title = review ? 'Review Questions' : 'My Questions';
    const base = review ? '/superadmin/review-questions' : '/my-questions';
    const [customer, setCustomer] = useState(filters.customer ?? '');
    const [loading, setLoading] = useState(false);
    const classes = scopes.filter(
        (scope) => scope.pattern_id === Number(filters.pattern_id),
    );
    const subjects = classes.filter(
        (scope) => scope.class_id === Number(filters.class_id),
    );
    const patterns = new Map([
        ['', 'All patterns'],
        ...scopes.map(
            ({ pattern_id, pattern }) => [String(pattern_id), pattern] as const,
        ),
    ]);
    const classOptions = new Map([
        ['', 'All classes'],
        ...classes.map(
            ({ class_id, class_name }) =>
                [String(class_id), class_name] as const,
        ),
    ]);
    const subjectOptions = new Map([
        ['', 'All subjects'],
        ...subjects.map(
            ({ subject_id, subject, subject_ur }) =>
                [
                    String(subject_id),
                    [subject, subject_ur].filter(Boolean).join(' · '),
                ] as const,
        ),
    ]);
    const selected = scopes.find(
        (scope) =>
            scope.pattern_id === Number(filters.pattern_id) &&
            scope.class_id === Number(filters.class_id) &&
            scope.subject_id === Number(filters.subject_id),
    );
    const addHref = selected
        ? base +
          '/add?' +
          new URLSearchParams({
              pattern_id: String(selected.pattern_id),
              class_id: String(selected.class_id),
              subject_id: String(selected.subject_id),
              ...(filters.chapter_id
                  ? { chapter_id: String(filters.chapter_id) }
                  : {}),
              ...(filters.topic_id
                  ? { topic_id: String(filters.topic_id) }
                  : {}),
          }).toString()
        : null;

    function load(changes: Partial<Filters>, page?: number) {
        const next = { ...filters, ...changes };
        router.get(
            base,
            {
                pattern_id: next.pattern_id || undefined,
                class_id: next.class_id || undefined,
                subject_id: next.subject_id || undefined,
                chapter_id: next.chapter_id || undefined,
                topic_id: next.topic_id || undefined,
                status: next.status,
                customer: next.customer || undefined,
                page,
            },
            {
                preserveState: true,
                preserveScroll: true,
                onStart: () => setLoading(true),
                onFinish: () => setLoading(false),
            },
        );
    }

    return (
        <div className="space-y-5 p-4 md:p-6">
            <Head title={title} />
            <PageHeader
                title={title}
                meta={
                    review
                        ? 'Customer submissions'
                        : 'Your contributions to the question bank'
                }
                actions={
                    !review &&
                    (addHref ? (
                        <Button asChild variant="primary">
                            <Link href={addHref}>
                                <PlusIcon /> Add Question
                            </Link>
                        </Button>
                    ) : (
                        <Button disabled>
                            <PlusIcon /> Add Question
                        </Button>
                    ))
                }
            />
            <Card className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <FilterSelect
                        label="Pattern"
                        items={patterns}
                        value={filters.pattern_id}
                        disabled={loading}
                        onChange={(pattern_id) =>
                            load({
                                pattern_id,
                                class_id: '',
                                subject_id: '',
                                chapter_id: '',
                                topic_id: '',
                            })
                        }
                    />
                    <FilterSelect
                        label="Class"
                        items={classOptions}
                        value={filters.class_id}
                        disabled={!filters.pattern_id || loading}
                        onChange={(class_id) =>
                            load({
                                class_id,
                                subject_id: '',
                                chapter_id: '',
                                topic_id: '',
                            })
                        }
                    />
                    <FilterSelect
                        label="Subject"
                        items={subjectOptions}
                        value={filters.subject_id}
                        disabled={!filters.class_id || loading}
                        onChange={(subject_id) =>
                            load({ subject_id, chapter_id: '', topic_id: '' })
                        }
                    />
                    <FilterSelect
                        label="Status"
                        items={
                            new Map([
                                ['all', 'All statuses'],
                                ...Object.entries(statuses),
                            ])
                        }
                        value={filters.status}
                        disabled={loading}
                        onChange={(status) =>
                            load({ status: status as Filters['status'] })
                        }
                    />
                </div>
                {chapters.length > 0 && (
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <FilterSelect
                            label="Chapter"
                            items={locationOptions(chapters, 'All chapters')}
                            value={filters.chapter_id}
                            disabled={loading}
                            onChange={(chapter_id) =>
                                load({ chapter_id, topic_id: '' })
                            }
                        />
                        {topics.length > 0 && (
                            <FilterSelect
                                label="Topic"
                                items={locationOptions(topics, 'All topics')}
                                value={filters.topic_id}
                                disabled={loading}
                                onChange={(topic_id) => load({ topic_id })}
                            />
                        )}
                    </div>
                )}
                {review && (
                    <form
                        className="flex items-end gap-2"
                        onSubmit={(event) => {
                            event.preventDefault();
                            load({ customer: customer.trim() });
                        }}
                    >
                        <label className="grid gap-1.5 text-sm font-medium">
                            Customer name
                            <Input
                                value={customer}
                                onChange={(event) =>
                                    setCustomer(event.target.value)
                                }
                            />
                        </label>
                        <Button type="submit" disabled={loading}>
                            Search
                        </Button>
                    </form>
                )}
            </Card>
            {items.data.length ? (
                <Card padding="none" className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-sm">
                        <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                            <tr>
                                <th scope="col" className="px-4 py-3">
                                    Question
                                </th>
                                <th scope="col" className="px-4 py-3">
                                    Syllabus
                                </th>
                                {review && (
                                    <th scope="col" className="px-4 py-3">
                                        Customer
                                    </th>
                                )}
                                <th scope="col" className="px-4 py-3">
                                    Status
                                </th>
                                <th scope="col" className="px-4 py-3">
                                    Updated
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {items.data.map((row) => (
                                <tr key={row.id} className="align-top">
                                    <td className="min-w-72 px-4 py-3">
                                        <QuestionPreview
                                            row={row}
                                            href={row.href}
                                        />
                                        <p className="mt-1 text-xs text-muted-foreground">
                                            {row.type}
                                        </p>
                                    </td>
                                    <td className="px-4 py-3">
                                        <p>{row.scope.join(' · ')}</p>
                                        <p className="text-muted-foreground">
                                            {[row.chapter, row.topic]
                                                .filter(Boolean)
                                                .join(' / ')}
                                        </p>
                                    </td>
                                    {review && (
                                        <td className="px-4 py-3">
                                            {row.customer ?? '—'}
                                        </td>
                                    )}
                                    <td className="px-4 py-3">
                                        <SubmissionStatusBadge
                                            status={row.status}
                                        />
                                    </td>
                                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                                        {row.updated_at}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Card>
            ) : (
                <EmptyState
                    icon={ClipboardListIcon}
                    title="No submissions found"
                />
            )}
            <Pagination
                meta={items}
                label="submissions"
                onPageChange={(page) => load({}, page)}
            />
        </div>
    );
}
