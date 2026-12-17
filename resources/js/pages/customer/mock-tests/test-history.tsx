import { Head, Link, router } from '@inertiajs/react';
import {
    ArrowLeftIcon,
    ArrowRightIcon,
    ChartColumnIcon,
    CheckCircle2Icon,
    ClipboardListIcon,
    Clock3Icon,
    RotateCcwIcon,
    SearchIcon,
    UsersRoundIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MockTestSelect } from '@/components/mock-test-select';
import { Modal } from '@/components/tm/modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { timeLeftLabel } from '@/lib/mock-test-time';
import { cn } from '@/lib/utils';
import { urduFont } from './mock-test-content';
import { ResultBreakdown } from './result-answer-key';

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
    duration_minutes: number | null;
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
    attempt_number: number;
    reattempt_url: string | null;
    previous_result_url: string | null;
    resume_seconds: number | null;
    student: string;
    section: string | null;
    roll_number: string | null;
    correct: number | null;
    answered: number | null;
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
    filters: { search?: string; section?: string; status?: string };
    sections: string[];
    can_search_roll: boolean;
    average: number | null;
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
                {test.assigned &&
                    (test.duration_minutes
                        ? test.duration_minutes + ' min · '
                        : 'Untimed · ')}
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

function ResumePermission({ result }: { result: TestResult }) {
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const url = result.reattempt_url;

    if (!url) {
        return null;
    }

    function approve() {
        if (saving || !url) {
            return;
        }

        setSaving(true);
        router.post(
            url,
            {},
            {
                preserveScroll: true,
                onSuccess: () => setOpen(false),
                onFinish: () => setSaving(false),
            },
        );
    }

    return (
        <>
            <button
                type="button"
                aria-label={'Allow resume for ' + result.student}
                onClick={() => setOpen(true)}
                className="inline-flex min-h-9 items-center justify-end gap-1.5 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
            >
                <RotateCcwIcon className="size-3.5" />
                Allow resume
            </button>
            <Modal
                open={open}
                onOpenChange={setOpen}
                title="Allow this student to resume?"
                className="max-w-md"
                footer={
                    <>
                        <Button
                            variant="outline"
                            disabled={saving}
                            onClick={() => setOpen(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            disabled={saving}
                            onClick={approve}
                            className="bg-emerald-700 text-white hover:bg-emerald-800"
                        >
                            <RotateCcwIcon />
                            {saving ? 'Approving…' : 'Allow resume'}
                        </Button>
                    </>
                }
            >
                <div className="space-y-3 text-sm leading-6">
                    <p>
                        <strong>
                            <StudentName name={result.student} />
                        </strong>{' '}
                        can reopen this test once with their saved answers.
                    </p>
                    <p className="flex items-center gap-2 rounded-xl bg-indigo-50 px-4 py-3 font-semibold text-indigo-900 dark:bg-indigo-400/10 dark:text-indigo-200">
                        <Clock3Icon className="size-4 shrink-0" />
                        {result.resume_seconds == null
                            ? 'Untimed test'
                            : timeLeftLabel(result.resume_seconds) +
                              ' left when the student resumes'}
                    </p>
                    <p className="text-muted-foreground">
                        The test will return to Pending. The previous result
                        will stay available.
                    </p>
                </div>
            </Modal>
        </>
    );
}

function PreviousResult({ result }: { result: TestResult }) {
    if (!result.previous_result_url) {
        return null;
    }

    return (
        <div className="mt-1 flex flex-wrap items-center gap-1 text-xs">
            <span className="text-muted-foreground">
                Attempt {result.attempt_number} ·
            </span>
            <Link
                href={result.previous_result_url}
                className="font-medium text-brand-700 hover:underline dark:text-sky-300"
            >
                Previous result
            </Link>
        </div>
    );
}

function ClassResults({
    test,
    results,
    filters,
    sections,
    average,
    can_search_roll,
    portal_url,
}: TestDetailsProps) {
    const { students, completed } = test.group;
    const [values, setValues] = useState({
        search: filters.search ?? '',
        section: filters.section ?? '',
        status: filters.status ?? '',
    });
    const timer = useRef<number | undefined>(undefined);

    useEffect(() => {
        const cancel = () => window.clearTimeout(timer.current);
        const unsubscribe = router.on('start', cancel);

        return () => {
            cancel();
            unsubscribe();
        };
    }, []);

    function apply(next: typeof values, delay = false) {
        window.clearTimeout(timer.current);
        setValues(next);

        function visit() {
            router.get(
                portal_url,
                {
                    test: test.id,
                    ...(next.search.trim() && { search: next.search.trim() }),
                    ...(next.section && { section: next.section }),
                    ...(next.status && { status: next.status }),
                },
                {
                    preserveScroll: true,
                    preserveState: true,
                    replace: true,
                    showProgress: false,
                },
            );
        }

        if (delay) {
            timer.current = window.setTimeout(visit, 250);
        } else {
            visit();
        }
    }

    const statuses = [
        {
            key: '',
            label: 'All students',
            count: students,
            icon: UsersRoundIcon,
            color: 'bg-brand-600',
        },
        {
            key: 'submitted',
            label: 'Submitted',
            count: completed,
            icon: CheckCircle2Icon,
            color: 'bg-emerald-600',
        },
        {
            key: 'pending',
            label: 'Pending',
            count: students - completed,
            icon: Clock3Icon,
            color: 'bg-orange-500',
        },
    ];

    return (
        <>
            <div
                role="group"
                aria-label="Filter results by submission"
                className="grid grid-cols-2 gap-3 lg:grid-cols-4"
            >
                {statuses.map(({ key, label, count, icon: Icon, color }) => (
                    <button
                        key={key}
                        type="button"
                        aria-pressed={values.status === key}
                        onClick={() => apply({ ...values, status: key })}
                        className={cn(
                            'flex items-center justify-between gap-1 rounded-2xl border bg-card p-3 text-left shadow-sm transition-shadow hover:shadow-md sm:p-5',
                            values.status === key &&
                                'border-brand-500 ring-2 ring-brand-500/15',
                        )}
                    >
                        <span>
                            <span className="block text-xs font-medium text-muted-foreground sm:text-sm">
                                {label}
                            </span>
                            <strong className="text-2xl tabular-nums">
                                {count}
                            </strong>
                        </span>
                        <span
                            className={cn(
                                'grid size-8 shrink-0 place-items-center rounded-xl text-white sm:size-11',
                                color,
                            )}
                        >
                            <Icon className="size-5" />
                        </span>
                    </button>
                ))}
                <div className="flex items-center justify-between gap-1 rounded-2xl border bg-card p-3 shadow-sm sm:p-5">
                    <span>
                        <span className="block text-xs font-medium text-muted-foreground sm:text-sm">
                            Class average
                        </span>
                        <strong className="text-2xl tabular-nums">
                            {average === null ? '—' : average + '%'}
                        </strong>
                    </span>
                    <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-violet-600 text-white sm:size-11">
                        <ChartColumnIcon className="size-5" />
                    </span>
                </div>
            </div>
            <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
                <div className="flex flex-wrap items-center gap-3 p-4 sm:p-6">
                    <h2 className="mr-auto basis-full text-lg font-bold lg:basis-auto">
                        Test results{' '}
                        <span
                            aria-live="polite"
                            className="ml-1 text-sm font-medium text-muted-foreground"
                        >
                            ({results.total})
                        </span>
                    </h2>
                    <div className="relative w-full sm:max-w-xs">
                        <SearchIcon className="absolute left-3 top-3 size-4 text-muted-foreground" />
                        <Input
                            type="search"
                            aria-label="Search students"
                            maxLength={100}
                            placeholder={
                                can_search_roll
                                    ? 'Name or roll number'
                                    : 'Search student name'
                            }
                            className="h-10 rounded-xl pl-9"
                            value={values.search}
                            onChange={(e) =>
                                apply(
                                    { ...values, search: e.target.value },
                                    !!e.target.value,
                                )
                            }
                        />
                    </div>
                    {(sections.length > 1 || values.section) && (
                        <MockTestSelect
                            label="Section"
                            className="w-full sm:w-40"
                            value={values.section}
                            options={[
                                { value: '', label: 'All sections' },
                                ...sections.map((section) => ({
                                    value: section,
                                    label: 'Section ' + section,
                                })),
                            ]}
                            onChange={(section) =>
                                apply({ ...values, section })
                            }
                        />
                    )}
                </div>
                <div className="hidden grid-cols-[1.5fr_1fr_1fr_8rem] gap-5 border-y bg-muted/50 px-6 py-3 text-xs font-semibold text-muted-foreground md:grid">
                    <span>Student</span>
                    <span>Status</span>
                    <span>Marks</span>
                    <span className="text-right">Result</span>
                </div>
                <ul className="divide-y">
                    {results.data.map((result) => (
                        <li
                            key={result.id}
                            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-4 text-sm hover:bg-muted/30 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr_8rem] md:gap-5"
                        >
                            <div className="min-w-0 break-words">
                                <p className="font-semibold">
                                    <StudentName name={result.student} />
                                </p>
                                <PreviousResult result={result} />
                                <p className="text-xs text-muted-foreground">
                                    {[
                                        result.section &&
                                            'Section ' + result.section,
                                        result.roll_number &&
                                            'Roll ' + result.roll_number,
                                    ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                </p>
                            </div>
                            <div className="text-right md:text-left">
                                <span
                                    className={cn(
                                        'inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold',
                                        result.submitted_at
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : 'bg-amber-100 text-amber-900',
                                    )}
                                >
                                    {result.submitted_at ? (
                                        <CheckCircle2Icon className="size-3.5" />
                                    ) : (
                                        <Clock3Icon className="size-3.5" />
                                    )}
                                    {result.submitted_at
                                        ? 'Submitted'
                                        : 'Pending'}
                                </span>
                                {result.submitted_at && (
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        {formatDate.format(
                                            new Date(result.submitted_at),
                                        )}
                                    </p>
                                )}
                            </div>
                            {result.score !== null ? (
                                <div className="flex flex-wrap items-center gap-2 font-semibold tabular-nums">
                                    <span>
                                        {result.score} / {test.total}
                                    </span>
                                    <span className="rounded-lg bg-violet-100 px-2 py-1 text-xs text-violet-800">
                                        {result.percentage}%
                                    </span>
                                </div>
                            ) : (
                                <span className="hidden text-muted-foreground md:block">
                                    —
                                </span>
                            )}
                            {result.url && (
                                <div className="flex flex-col items-end">
                                    <Link
                                        className="inline-flex min-h-10 items-center justify-end gap-1.5 text-sm font-semibold text-brand-700 hover:underline dark:text-sky-300"
                                        href={result.url}
                                        aria-label={
                                            'View result for ' + result.student
                                        }
                                    >
                                        View result{' '}
                                        <ArrowRightIcon className="size-4" />
                                    </Link>
                                    <ResumePermission result={result} />
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
                {!results.data.length && (
                    <div className="space-y-3 p-8 text-center">
                        <p className="text-sm text-muted-foreground">
                            No students match these filters.
                        </p>
                        <Button
                            variant="outline"
                            onClick={() =>
                                apply({ search: '', section: '', status: '' })
                            }
                        >
                            Clear filters
                        </Button>
                    </div>
                )}
                <div className="px-4 sm:px-6">
                    <PageLinks page={results} />
                </div>
            </section>
        </>
    );
}

function StudentName({ name }: { name: string }) {
    return (
        <bdi
            className={
                /\p{Script=Arabic}/u.test(name)
                    ? cn(urduFont, 'text-xl leading-loose')
                    : undefined
            }
        >
            {name}
        </bdi>
    );
}

function IndividualResult({
    result,
    test,
    parent,
}: {
    result: TestResult;
    test: TestSummary;
    parent: boolean;
}) {
    const completed = !!result.submitted_at;

    return (
        <section className="space-y-5 rounded-2xl border bg-card p-5 shadow-sm sm:p-7">
            <h2 className="text-lg font-bold">Test result</h2>
            <div className="flex flex-wrap items-center gap-4">
                <div className="min-w-0 grow basis-48 break-words">
                    <h3 className="text-xl font-bold">
                        <StudentName name={result.student} />
                    </h3>
                    <PreviousResult result={result} />
                    <p className="mt-1 text-sm text-muted-foreground">
                        {result.submitted_at
                            ? 'Submitted · ' +
                              formatDate.format(new Date(result.submitted_at))
                            : test.assigned
                              ? 'Waiting for submission'
                              : result.expired
                                ? 'Time up'
                                : 'In progress'}
                    </p>
                </div>
                {result.score !== null && (
                    <div className="flex items-center gap-4 tabular-nums">
                        <div>
                            <p className="text-xs text-muted-foreground">
                                Marks obtained
                            </p>
                            <span className="text-2xl font-bold">
                                {result.score}{' '}
                                <span className="text-lg font-medium text-muted-foreground">
                                    / {test.total}
                                </span>
                            </span>
                        </div>
                        <strong className="rounded-2xl bg-violet-100 px-4 py-3 text-xl text-violet-800">
                            {result.percentage}%
                        </strong>
                    </div>
                )}
            </div>
            {result.correct !== null && result.answered !== null && (
                <ResultBreakdown
                    correct={result.correct}
                    answered={result.answered}
                    total={test.question_count}
                />
            )}
            {result.url && (
                <div className="flex flex-wrap items-center justify-end gap-x-5 gap-y-2">
                    <ResumePermission result={result} />
                    <Button
                        className={cn(
                            'h-11 w-full rounded-xl font-semibold text-white sm:w-auto',
                            parent
                                ? 'bg-emerald-700 hover:bg-emerald-800'
                                : 'bg-brand-700 hover:bg-brand-800',
                        )}
                        asChild
                    >
                        <Link href={result.url}>
                            {completed || result.expired
                                ? 'View result'
                                : 'Resume'}
                            <ArrowRightIcon />
                        </Link>
                    </Button>
                </div>
            )}
        </section>
    );
}

export function TestDetails(props: TestDetailsProps) {
    const { portal, portal_url, test, results } = props;
    const classTest = portal === 'school' && test.group.students > 1;

    return (
        <div
            className={cn(
                'mx-auto space-y-5 pb-8 text-brand-950 dark:text-slate-50',
                classTest ? 'max-w-6xl' : 'max-w-4xl',
            )}
        >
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
            {classTest ? (
                <ClassResults {...props} />
            ) : (
                results.data[0] && (
                    <IndividualResult
                        test={test}
                        result={results.data[0]}
                        parent={portal === 'parent'}
                    />
                )
            )}
        </div>
    );
}
