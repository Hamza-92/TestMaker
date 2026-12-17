import { Head, Link } from '@inertiajs/react';
import {
    ArrowLeftIcon,
    ArrowRightIcon,
    CheckCircle2Icon,
    ClipboardListIcon,
    Clock3Icon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface Page<T> {
    data: T[];
    total: number;
    current_page: number;
    prev_page_url: string | null;
    next_page_url: string | null;
}

export interface TestSummary {
    id: string;
    assigned: boolean;
    question_count: number;
    group: {
        section: string | null;
        students: number;
        completed: number;
    };
    student: string | null;
    subject: string;
    class: string;
    chapter: string | number;
    date: string;
    total: number;
}

interface TestResult {
    id: string;
    student: string;
    score: number | null;
    percentage: number | null;
    submitted_at: string | null;
    expired: boolean;
    url: string | null;
}

export interface TestDetailsProps {
    view: 'test';
    portal: 'school' | 'parent';
    portal_url: string;
    test: TestSummary;
    results: Page<TestResult>;
}

export function PageLinks({ page }: { page: Page<unknown> }) {
    if (!page.prev_page_url && !page.next_page_url) {
        return null;
    }

    return (
        <nav
            aria-label="Pages"
            className="flex items-center justify-end gap-2 py-3"
        >
            {page.prev_page_url && (
                <Button variant="outline" asChild>
                    <Link preserveScroll href={page.prev_page_url}>
                        Previous
                    </Link>
                </Button>
            )}
            {page.next_page_url && (
                <Button variant="outline" asChild>
                    <Link preserveScroll href={page.next_page_url}>
                        Next
                    </Link>
                </Button>
            )}
        </nav>
    );
}

const formatDate = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
});

function TestInfo({ test }: { test: TestSummary }) {
    const audience =
        test.student ??
        (test.group.section ? 'Section ' + test.group.section : 'All sections');

    return (
        <span className="block min-w-0 flex-1 break-words">
            <span className="block font-bold">
                <bdi>{test.subject}</bdi> · Chapter <bdi>{test.chapter}</bdi>
            </span>
            <span className="mt-1 block text-xs font-medium leading-5 opacity-80">
                <bdi>{audience}</bdi> · {test.class} · {test.question_count}{' '}
                {test.question_count === 1 ? 'question' : 'questions'} ·{' '}
                {test.total} {test.total === 1 ? 'mark' : 'marks'} ·{' '}
                {formatDate.format(new Date(test.date))}
            </span>
        </span>
    );
}

function Progress({ group }: { group: TestSummary['group'] }) {
    const { completed, students } = group;
    const done = completed === students;

    return (
        <div className="w-36 max-w-full shrink-0 space-y-1.5 sm:w-44">
            <div
                className={cn(
                    'flex items-center gap-1.5 text-xs font-semibold tabular-nums',
                    done
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-amber-800 dark:text-amber-300',
                )}
            >
                {done ? (
                    <CheckCircle2Icon className="size-4" />
                ) : (
                    <Clock3Icon className="size-4" />
                )}
                {completed} / {students} submitted
            </div>
            <div
                className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
                aria-hidden="true"
            >
                <div
                    className={cn(
                        'h-full rounded-full',
                        done ? 'bg-emerald-500' : 'bg-amber-500',
                    )}
                    style={{ width: (completed / students) * 100 + '%' }}
                />
            </div>
        </div>
    );
}

export function TestHistory({
    page,
    pending,
    baseUrl,
}: {
    page: Page<TestSummary>;
    pending: boolean;
    baseUrl: string;
}) {
    if (!page.total) {
        return (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
                <img
                    src="/images/mock-tests/banner.webp"
                    alt=""
                    className="mb-1 w-32"
                />
                <h3 className="font-semibold">
                    {pending ? 'No pending tests' : 'No tests yet'}
                </h3>
                <p className="text-sm text-muted-foreground">
                    {pending
                        ? 'Unfinished tests will appear here.'
                        : 'Create and assign a test to see it here.'}
                </p>
            </div>
        );
    }

    return (
        <>
            <ul className="divide-y">
                {page.data.map((test) => (
                    <li key={test.id}>
                        <Link
                            href={
                                baseUrl +
                                '&test=' +
                                test.id +
                                (page.current_page > 1
                                    ? '&page=' + page.current_page
                                    : '')
                            }
                            className="group -mx-2 grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-4 rounded-xl px-2 py-5 text-sm transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 sm:grid-cols-[1fr_auto_auto] sm:gap-x-7"
                        >
                            <div className="col-span-2 flex min-w-0 items-center gap-3 sm:col-span-1">
                                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300">
                                    <ClipboardListIcon className="size-5" />
                                </span>
                                <TestInfo test={test} />
                            </div>
                            <Progress group={test.group} />
                            <span className="inline-flex items-center justify-end gap-1.5 font-semibold text-brand-700 dark:text-sky-300">
                                View test{' '}
                                <ArrowRightIcon className="size-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
            <PageLinks page={page} />
        </>
    );
}

export function TestDetails({
    portal,
    portal_url,
    test,
    results,
}: TestDetailsProps) {
    const pending = test.group.students - test.group.completed;

    return (
        <div className="mx-auto max-w-5xl space-y-5 pb-8 text-brand-950 dark:text-slate-50">
            <Head title={test.subject + ' · Test details'} />
            <Link
                href={portal_url}
                className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-brand-700 hover:underline dark:text-sky-300"
            >
                <ArrowLeftIcon className="size-4" /> Back to tests
            </Link>
            <header
                className={cn(
                    'relative isolate flex flex-wrap items-center gap-5 overflow-hidden rounded-3xl p-6 text-white sm:p-8',
                    portal === 'parent' ? 'bg-emerald-700' : 'bg-brand-700',
                )}
            >
                <div
                    aria-hidden="true"
                    className="absolute -right-12 -top-40 -z-10 size-96 rounded-full border-[46px] border-white/10 ring-[40px] ring-white/5"
                />
                <span className="hidden size-14 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25 sm:grid">
                    <ClipboardListIcon className="size-7" />
                </span>
                <h1 className="min-w-0 grow basis-60 text-xl sm:text-2xl">
                    <TestInfo test={test} />
                </h1>
                <div className="rounded-xl bg-white p-4 shadow-sm dark:bg-slate-900">
                    <Progress group={test.group} />
                </div>
            </header>
            <section className="overflow-hidden rounded-2xl border bg-white shadow-sm dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4 sm:px-6">
                    <h2 className="text-lg font-bold">Test results</h2>
                    <span
                        className={cn(
                            'rounded-full px-3 py-1.5 text-xs font-semibold',
                            pending
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-emerald-100 text-emerald-800',
                        )}
                    >
                        {pending ? pending + ' pending' : 'Completed'}
                    </span>
                </div>
                <ul className="divide-y px-5 sm:px-6">
                    {results.data.map((result) => (
                        <li
                            key={result.id}
                            className="flex flex-wrap items-center gap-x-5 gap-y-3 py-5 text-sm"
                        >
                            <div className="min-w-0 grow basis-40 break-words">
                                <p className="font-bold">
                                    <bdi>{result.student}</bdi>
                                </p>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    {result.submitted_at
                                        ? 'Submitted · ' +
                                          formatDate.format(
                                              new Date(result.submitted_at),
                                          )
                                        : test.assigned
                                          ? 'Pending submission'
                                          : result.expired
                                            ? 'Time up'
                                            : 'In progress'}
                                </p>
                            </div>
                            {result.score !== null && (
                                <div className="flex items-center gap-3 font-semibold tabular-nums">
                                    <span>
                                        {result.score} / {test.total}
                                    </span>
                                    <span className="rounded-lg bg-emerald-100 px-2.5 py-1.5 text-emerald-800">
                                        {result.percentage}%
                                    </span>
                                </div>
                            )}
                            {result.url && (
                                <Button
                                    variant="outline"
                                    asChild
                                    className="ml-auto rounded-lg text-brand-700 dark:text-sky-300"
                                >
                                    <Link href={result.url}>
                                        {result.submitted_at || result.expired
                                            ? 'View result'
                                            : 'Resume'}
                                        <ArrowRightIcon />
                                    </Link>
                                </Button>
                            )}
                        </li>
                    ))}
                </ul>
                <div className="px-5 sm:px-6">
                    <PageLinks page={results} />
                </div>
            </section>
        </div>
    );
}
