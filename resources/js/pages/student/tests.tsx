import { Head, Link, router } from '@inertiajs/react';
import {
    ArrowLeftIcon,
    ArrowRightIcon,
    BookOpenIcon,
    CheckCircle2Icon,
    ClipboardListIcon,
    Clock3Icon,
    GraduationCapIcon,
    LogOutIcon,
    SquareCheckBigIcon,
    StarIcon,
} from 'lucide-react';
import { useState } from 'react';
import { Modal } from '@/components/tm/modal';
import { Button } from '@/components/ui/button';
import { timeLeftLabel } from '@/lib/mock-test-time';
import { cn } from '@/lib/utils';
import { urduFont } from '@/pages/customer/mock-tests/mock-test-content';

interface Test {
    url: string;
    subject: string;
    chapter: string;
    number: string | number | null;
    questions: number;
    marks: number;
    duration_minutes: number | null;
    resume_seconds: number | null;
    can_resume: boolean;
    in_scope: boolean;
    assigned_at: string;
    submitted: boolean;
    submitted_at: string | null;
}

const tabs = [
    { key: 'all', label: 'All' },
    { key: 'pending', label: 'Pending' },
    { key: 'submitted', label: 'Submitted' },
] as const;
type Status = (typeof tabs)[number]['key'];

interface StudentProps {
    student_name: string;
    class_name: string | null;
    section: string | null;
    can_attempt: boolean;
    submitted_test: string | null;
    status: Status;
    counts: Record<Status, number>;
    tests: {
        data: Test[];
        prev_page_url: string | null;
        next_page_url: string | null;
    };
}

const date = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Karachi',
});
const accents = [
    'bg-blue-100 text-blue-700',
    'bg-violet-100 text-violet-700',
    'bg-amber-100 text-amber-800',
    'bg-rose-100 text-rose-700',
    'bg-teal-100 text-teal-800',
];

function LocalName({ value }: { value: string }) {
    const urdu = /\p{Script=Arabic}/u.test(value);

    return (
        <bdi
            className={cn(urdu && [urduFont, 'text-[1.25em] leading-loose'])}
            lang={urdu ? 'ur' : undefined}
        >
            {value}
        </bdi>
    );
}

function TestCard({
    test,
    canAttempt,
    accent,
}: {
    test: Test;
    canAttempt: boolean;
    accent: string;
}) {
    const [confirming, setConfirming] = useState(false);
    const [opening, setOpening] = useState(false);
    const action = test.can_resume ? 'Resume test' : 'Start test';
    const timing =
        test.can_resume && test.resume_seconds != null
            ? timeLeftLabel(test.resume_seconds) + ' left'
            : test.duration_minutes
              ? test.duration_minutes + ' min'
              : 'Untimed';

    function start() {
        if (opening) {
            return;
        }

        setOpening(true);
        router.post(
            test.url,
            {},
            {
                replace: true,
                preserveState: false,
                onFinish: () => setOpening(false),
            },
        );
    }

    return (
        <li className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3">
                <span
                    className={cn(
                        'grid size-11 place-items-center rounded-xl',
                        accent,
                    )}
                >
                    <BookOpenIcon aria-hidden="true" className="size-5" />
                </span>
                <span
                    className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold',
                        test.submitted
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-900',
                    )}
                >
                    {test.submitted && <CheckCircle2Icon className="size-4" />}
                    {test.submitted
                        ? 'Submitted'
                        : test.can_resume
                          ? 'Resume approved'
                          : 'Pending'}
                </span>
            </div>
            <h3 className="mt-4 break-words text-lg font-bold">
                <LocalName value={test.subject} />
                {test.number != null && (
                    <span className="text-sm font-medium text-slate-500 dark:text-slate-300">
                        {' '}
                        · Chapter {test.number}
                    </span>
                )}
            </h3>
            <p className="mt-1 grow break-words text-sm text-slate-600 dark:text-slate-300">
                <LocalName value={test.chapter} />
            </p>
            <div className="my-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                    <ClipboardListIcon className="size-4 text-violet-500" />
                    {test.questions}{' '}
                    {test.questions === 1 ? 'question' : 'questions'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <StarIcon className="size-4 text-amber-500" />
                    {test.marks} {test.marks === 1 ? 'mark' : 'marks'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <Clock3Icon className="size-4 text-sky-600" />
                    {timing}
                </span>
            </div>
            <div className="border-t pt-4">
                {test.submitted_at ? (
                    <p className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-50 text-sm font-semibold text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-300">
                        <CheckCircle2Icon className="size-4" />
                        Submitted {date.format(new Date(test.submitted_at))}
                    </p>
                ) : (
                    <>
                        <div className="mb-3 flex items-center justify-between gap-3 text-xs font-medium text-slate-500 dark:text-slate-300">
                            Assigned {date.format(new Date(test.assigned_at))}
                        </div>
                        {canAttempt ? (
                            <>
                                <Button
                                    type="button"
                                    className="h-11 w-full rounded-xl bg-brand-600 font-semibold text-white hover:bg-brand-700"
                                    aria-label={
                                        action +
                                        ' · ' +
                                        test.subject +
                                        ' · ' +
                                        test.chapter
                                    }
                                    onClick={() => setConfirming(true)}
                                >
                                    {action} <ArrowRightIcon />
                                </Button>
                                <Modal
                                    open={confirming}
                                    onOpenChange={setConfirming}
                                    title={
                                        test.can_resume
                                            ? 'Resume this test?'
                                            : 'Start this test?'
                                    }
                                    className="max-w-md"
                                    footer={
                                        <>
                                            <Button
                                                variant="outline"
                                                disabled={opening}
                                                onClick={() =>
                                                    setConfirming(false)
                                                }
                                            >
                                                Cancel
                                            </Button>
                                            <Button
                                                disabled={opening}
                                                onClick={start}
                                                className="bg-brand-600 text-white hover:bg-brand-700"
                                            >
                                                {opening ? 'Starting…' : action}{' '}
                                                <ArrowRightIcon />
                                            </Button>
                                        </>
                                    }
                                >
                                    <p className="font-bold">
                                        <LocalName value={test.subject} />
                                        {test.number != null &&
                                            ' · Chapter ' + test.number}
                                    </p>
                                    <p className="mt-1 text-sm text-muted-foreground">
                                        {test.questions}{' '}
                                        {test.questions === 1
                                            ? 'question'
                                            : 'questions'}{' '}
                                        · {test.marks}{' '}
                                        {test.marks === 1 ? 'mark' : 'marks'} ·{' '}
                                        {timing}
                                    </p>
                                    <div className="mt-4 space-y-2 rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-950 dark:bg-amber-400/10 dark:text-amber-100">
                                        <p className="font-bold">
                                            {test.can_resume
                                                ? 'You can resume once with your saved answers.'
                                                : 'You can open this test only once.'}
                                        </p>
                                        <p>
                                            Leaving, refreshing or closing the
                                            page submits your saved answers.
                                        </p>
                                        {test.duration_minutes && (
                                            <p>
                                                The timer starts when you select{' '}
                                                {action}. Your answers submit
                                                automatically when time runs
                                                out.
                                            </p>
                                        )}
                                    </div>
                                </Modal>
                            </>
                        ) : (
                            <Button
                                disabled
                                className="h-11 w-full rounded-xl"
                                variant="outline"
                            >
                                Unavailable
                            </Button>
                        )}
                    </>
                )}
            </div>
        </li>
    );
}

export default function StudentTests({
    student_name,
    class_name,
    section,
    can_attempt,
    submitted_test,
    status,
    counts,
    tests,
}: StudentProps) {
    const empty = {
        all: 'No assigned tests yet',
        pending: counts.all ? 'All tests submitted' : 'No pending tests',
        submitted: 'No submitted tests yet',
    };

    return (
        <main className="min-h-dvh bg-slate-50 text-brand-950 dark:bg-slate-950 dark:text-slate-50">
            <Head title="My tests" />
            <header className="border-b bg-white dark:bg-slate-900">
                <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
                    <div className="flex items-center gap-2.5 font-bold">
                        <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-sky-500 via-brand-600 to-indigo-600 text-white shadow-md shadow-brand-600/25">
                            <SquareCheckBigIcon className="size-5" />
                        </span>
                        TestMaker
                        <span className="ml-2 hidden border-l pl-4 text-sm font-medium text-slate-500 dark:text-slate-300 sm:block">
                            Student Portal
                        </span>
                    </div>
                    <Button variant="ghost" className="rounded-xl" asChild>
                        <Link href="/student/logout" method="post" as="button">
                            <LogOutIcon /> Sign out
                        </Link>
                    </Button>
                </div>
            </header>
            <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
                <section className="relative isolate flex items-center justify-between overflow-hidden rounded-3xl bg-gradient-to-r from-indigo-800 via-brand-600 to-sky-500 p-6 text-white sm:px-10 sm:py-8">
                    <div
                        aria-hidden="true"
                        className="absolute -bottom-80 -right-10 -z-10 size-[34rem] rounded-full border-[50px] border-white/10 bg-white/15 ring-[56px] ring-white/5"
                    />
                    <div className="min-w-0 grow">
                        {class_name && (
                            <p className="mb-2 flex items-center gap-2 text-sm font-medium text-sky-100">
                                <GraduationCapIcon className="size-5" />
                                {class_name}
                                {section && ' · Section ' + section}
                            </p>
                        )}
                        <h1 className="break-words text-2xl font-extrabold tracking-tight sm:text-4xl">
                            Welcome, <LocalName value={student_name} />
                        </h1>
                        {counts.all > 0 && (
                            <div className="mt-5 max-w-sm">
                                <p className="text-sm font-semibold">
                                    {counts.submitted} of {counts.all}{' '}
                                    {counts.all === 1 ? 'test' : 'tests'}{' '}
                                    submitted
                                </p>
                                <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/25">
                                    <div
                                        className="h-full rounded-full bg-amber-300"
                                        style={{
                                            width:
                                                (counts.submitted /
                                                    counts.all) *
                                                    100 +
                                                '%',
                                        }}
                                    />
                                </div>
                            </div>
                        )}
                    </div>
                    <img
                        alt=""
                        className="ml-6 hidden w-[32%] max-w-72 drop-shadow-lg sm:block"
                        src="/images/mock-tests/banner.webp"
                    />
                </section>
                {submitted_test && (
                    <p
                        role="status"
                        className="flex items-center gap-2 rounded-xl bg-emerald-100 px-4 py-3 text-sm font-semibold text-emerald-900"
                    >
                        <CheckCircle2Icon className="size-5 shrink-0" />
                        <span>
                            <LocalName value={submitted_test} /> test submitted
                            successfully.
                        </span>
                    </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-2xl font-bold tracking-tight">
                        My tests
                    </h2>
                    <nav
                        aria-label="Test status"
                        className="flex w-full gap-1 rounded-xl border bg-white p-1 shadow-sm dark:bg-slate-900 sm:w-auto"
                    >
                        {tabs.map(({ key, label }) => (
                            <Link
                                key={key}
                                href={
                                    key === 'all'
                                        ? '/student/tests'
                                        : '/student/tests?status=' + key
                                }
                                preserveScroll
                                aria-current={
                                    key === status ? 'page' : undefined
                                }
                                className={cn(
                                    'inline-flex min-h-10 grow items-center justify-center gap-1.5 rounded-lg px-1 text-xs font-semibold sm:px-4 sm:text-sm',
                                    key === status
                                        ? 'bg-brand-600 text-white'
                                        : 'hover:bg-slate-100 dark:hover:bg-slate-800',
                                )}
                            >
                                {label}
                                <span
                                    className={cn(
                                        'rounded-full px-1.5 py-0.5 text-[11px]',
                                        status === key
                                            ? 'bg-white/20'
                                            : 'bg-slate-100 dark:bg-slate-800',
                                    )}
                                >
                                    {counts[key]}
                                </span>
                            </Link>
                        ))}
                    </nav>
                </div>
                {!tests.data.length && (
                    <div className="rounded-2xl border bg-card p-10 text-center shadow-sm">
                        <ClipboardListIcon className="mx-auto mb-3 size-9 text-brand-500" />
                        <p className="font-semibold">{empty[status]}</p>
                    </div>
                )}
                <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {tests.data.map((test, i) => (
                        <TestCard
                            key={test.url}
                            test={test}
                            canAttempt={can_attempt && test.in_scope}
                            accent={accents[i % accents.length]}
                        />
                    ))}
                </ul>
                <div className="flex justify-end gap-2">
                    {tests.prev_page_url && (
                        <Button asChild variant="outline">
                            <Link href={tests.prev_page_url}>
                                <ArrowLeftIcon />
                                Previous
                            </Link>
                        </Button>
                    )}
                    {tests.next_page_url && (
                        <Button asChild variant="outline">
                            <Link href={tests.next_page_url}>
                                Next
                                <ArrowRightIcon />
                            </Link>
                        </Button>
                    )}
                </div>
            </div>
        </main>
    );
}
