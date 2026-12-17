import { Head, Link } from '@inertiajs/react';
import {
    ArrowLeftIcon,
    DownloadIcon,
    MessageCircleIcon,
    PrinterIcon,
    Share2Icon,
} from 'lucide-react';
import { useRef, useState } from 'react';
import type { RefObject } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { urduFont } from './mock-test-content';
import { ResultAnswerKey, resultStatuses } from './result-answer-key';
import type { ResultAnswer } from './result-answer-key';
import './result-print.css';

interface CompletedAttempt {
    student_name: string;
    school_name: string | null;
    parent_whatsapp: string | null;
    submitted_at: string;
    context: {
        curriculum: string;
        class: string;
        subject: string;
        chapter: string;
        chapter_number: number | null;
    };
    mode: 'timed' | 'practice' | 'assigned';
    question_count: number;
    answered_count: number;
    score: number;
    marks: number;
    total_marks: number;
    timed_out: boolean;
}

const dateTime = new Intl.DateTimeFormat('en-PK', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Karachi',
});

const imageFilename = 'TestMaker-Result.png';

function resultRemark(percentage: number): string {
    if (percentage >= 90) {
        return 'Outstanding';
    }

    if (percentage >= 80) {
        return 'Excellent';
    }

    if (percentage >= 70) {
        return 'Very good';
    }

    return percentage >= 50 ? 'Good effort' : 'Keep practising';
}

function whatsappNumber(value: string): string {
    const digits = value.replace(/\D/g, '');

    if (digits.startsWith('00')) {
        return digits.slice(2);
    }

    return /^03\d{9}$/.test(digits) ? '92' + digits.slice(1) : digits;
}

function ResultActions({
    initialPhone,
    message,
    card,
}: {
    initialPhone: string | null;
    message: string;
    card: RefObject<HTMLElement | null>;
}) {
    const [phone, setPhone] = useState(initialPhone ?? '');
    const [exporting, setExporting] = useState<'download' | 'share' | null>(
        null,
    );
    const [notice, setNotice] = useState('');
    const digits = whatsappNumber(phone);
    const validPhone = !phone.trim() || /^[1-9]\d{6,14}$/.test(digits);
    const canShareImage =
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function';

    async function exportImage(action: 'download' | 'share') {
        const resultCard = card.current;

        if (!resultCard || exporting) {
            return;
        }

        setExporting(action);
        setNotice('');

        try {
            const { toBlob } = await import('html-to-image');
            await document.fonts.ready;
            const blob = await toBlob(resultCard, {
                pixelRatio: 2,
                preferredFontFormat: 'woff2',
            });

            if (!blob) {
                throw new Error('Result image was empty');
            }

            if (action === 'share') {
                const file = new File([blob], imageFilename, {
                    type: 'image/png',
                });

                if (navigator.canShare?.({ files: [file] })) {
                    try {
                        await navigator.share({
                            files: [file],
                            title: 'TestMaker result card',
                        });

                        return;
                    } catch (error) {
                        if (
                            error instanceof Error &&
                            error.name === 'AbortError'
                        ) {
                            return;
                        }
                    }
                }
            }

            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = imageFilename;
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);

            if (action === 'share') {
                setNotice(
                    'The image was downloaded. You can attach it to a message.',
                );
            }
        } catch {
            setNotice(
                'The result image could not be created. Try again or use Print / PDF.',
            );
        } finally {
            setExporting(null);
        }
    }

    return (
        <aside
            aria-labelledby="result-actions"
            className="space-y-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-5 print:hidden"
        >
            <h2 id="result-actions" className="text-lg font-semibold">
                Share or save
            </h2>
            <label className="block space-y-1.5">
                <span className="block text-sm font-medium">
                    Parent’s WhatsApp{' '}
                    <span className="font-normal text-muted-foreground">
                        (optional)
                    </span>
                </span>
                <Input
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    placeholder="0300 1234567"
                    maxLength={32}
                    aria-invalid={!validPhone}
                    className="h-11"
                />
            </label>
            {!validPhone && (
                <p role="alert" className="text-sm text-destructive">
                    Enter a valid WhatsApp number.
                </p>
            )}
            <div className="grid gap-2">
                <Button
                    type="button"
                    disabled={!validPhone}
                    onClick={() =>
                        window.open(
                            'https://wa.me/' +
                                digits +
                                '?text=' +
                                encodeURIComponent(message),
                            '_blank',
                            'noopener,noreferrer',
                        )
                    }
                    className="min-h-11 justify-start bg-emerald-700 text-white hover:bg-emerald-800"
                >
                    <MessageCircleIcon aria-hidden="true" /> Share on WhatsApp
                </Button>
                <Button
                    type="button"
                    variant="outline"
                    disabled={exporting !== null}
                    className="min-h-11 justify-start"
                    onClick={() => void exportImage('download')}
                >
                    <DownloadIcon aria-hidden="true" />
                    {exporting === 'download'
                        ? 'Preparing image…'
                        : 'Download result card (PNG)'}
                </Button>
                {canShareImage && (
                    <Button
                        type="button"
                        variant="outline"
                        disabled={exporting !== null}
                        className="min-h-11 justify-start"
                        onClick={() => void exportImage('share')}
                    >
                        <Share2Icon aria-hidden="true" />
                        {exporting === 'share'
                            ? 'Preparing image…'
                            : 'Share image card'}
                    </Button>
                )}
                <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 justify-start"
                    onClick={() => window.print()}
                >
                    <PrinterIcon aria-hidden="true" /> Print / PDF
                </Button>
            </div>
            {notice && (
                <p role="status" className="text-sm text-muted-foreground">
                    {notice}
                </p>
            )}
        </aside>
    );
}

export default function MockTestComplete({
    attempt,
    review,
    portal_url: portalUrl,
    can_start_mock_tests,
}: {
    attempt: CompletedAttempt;
    review: ResultAnswer[];
    portal_url: string;
    can_start_mock_tests: boolean;
}) {
    const card = useRef<HTMLElement>(null);
    const total = attempt.question_count;
    const percentage = total ? Math.round((attempt.score / total) * 100) : 0;
    const incorrect = attempt.answered_count - attempt.score;
    const skipped = total - attempt.answered_count;
    const date = dateTime.format(new Date(attempt.submitted_at));
    const mode = {
        timed: 'Timed mock test',
        practice: 'Untimed practice',
        assigned: 'Assigned test',
    }[attempt.mode];
    const chapter = attempt.context.chapter_number ?? attempt.context.chapter;
    const breakdown = [
        { status: resultStatuses.correct, count: attempt.score },
        { status: resultStatuses.incorrect, count: incorrect },
        { status: resultStatuses.skipped, count: skipped },
    ];
    const metadata = [
        ['Class', attempt.context.class],
        ['Curriculum', attempt.context.curriculum],
        ['Subject', attempt.context.subject],
        ['Chapter', chapter],
        ['Test date', date],
    ];
    const message = [
        'TestMaker result card',
        'Student: ' + attempt.student_name,
        attempt.school_name,
        [
            attempt.context.curriculum,
            attempt.context.class,
            attempt.context.subject,
            'Chapter ' + chapter,
        ].join(' · '),
        'Marks: ' +
            attempt.marks +
            '/' +
            attempt.total_marks +
            ' (' +
            percentage +
            '%)',
        'Correct: ' +
            attempt.score +
            ' · Incorrect: ' +
            incorrect +
            ' · Skipped: ' +
            skipped,
        'Test date: ' + date,
    ]
        .filter(Boolean)
        .join('\n');
    const studentNameIsUrdu = /\p{Script=Arabic}/u.test(attempt.student_name);

    return (
        <div data-mock-test-result className="mx-auto max-w-6xl space-y-6 pb-8">
            <Head title="Mock Tests · Result card" />

            <Button
                asChild
                variant="ghost"
                className="min-h-11 px-0 text-blue-800 dark:text-blue-200 print:hidden"
            >
                <Link href={can_start_mock_tests ? portalUrl : '/dashboard'}>
                    <ArrowLeftIcon aria-hidden="true" />
                    {can_start_mock_tests
                        ? 'Back to portal'
                        : 'Back to dashboard'}
                </Link>
            </Button>

            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_20rem] print:block">
                <article
                    ref={card}
                    data-mock-test-result-card
                    aria-labelledby="result-title"
                    className="min-w-0 overflow-hidden rounded-2xl border bg-card shadow-sm"
                >
                    <header className="bg-brand-700 px-5 py-5 text-white sm:px-7">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
                            <h1
                                id="result-title"
                                className="text-xl font-semibold sm:text-2xl"
                            >
                                Student result card
                            </h1>
                            <span className="text-sm font-semibold text-blue-100">
                                TestMaker
                            </span>
                        </div>
                        <p className="mt-1 break-words text-sm text-blue-100">
                            {mode}
                            {attempt.school_name && (
                                <>
                                    {' '}
                                    · <bdi>{attempt.school_name}</bdi>
                                </>
                            )}
                        </p>
                    </header>

                    <div className="space-y-5 p-5 sm:p-7">
                        {attempt.timed_out && (
                            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
                                Time expired. Your saved answers were submitted.
                            </p>
                        )}
                        <div>
                            <p className="text-sm font-medium text-muted-foreground">
                                Student
                            </p>
                            <p
                                dir="auto"
                                lang={studentNameIsUrdu ? 'ur' : undefined}
                                className={cn(
                                    'mt-1 break-words text-left text-2xl font-semibold',
                                    studentNameIsUrdu && urduFont,
                                )}
                            >
                                {attempt.student_name}
                            </p>
                        </div>

                        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border bg-muted/30 p-4 sm:grid-cols-3">
                            {metadata.map(([label, value]) => (
                                <div key={label} className="min-w-0">
                                    <dt className="text-xs text-muted-foreground">
                                        {label}
                                    </dt>
                                    <dd
                                        dir="auto"
                                        className="mt-1 break-words text-left text-sm font-medium"
                                    >
                                        {value}
                                    </dd>
                                </div>
                            ))}
                        </dl>

                        <div className="flex flex-wrap items-center justify-center gap-5 rounded-xl border p-4 sm:justify-start sm:gap-7 sm:p-5">
                            <div
                                className="grid size-28 shrink-0 place-items-center rounded-full text-brand-700 dark:text-blue-400"
                                style={{
                                    backgroundImage:
                                        'conic-gradient(currentColor ' +
                                        percentage +
                                        '%, #dbeafe 0)',
                                }}
                            >
                                <div className="flex size-24 flex-col items-center justify-center rounded-full bg-card">
                                    <strong className="text-2xl font-bold tabular-nums">
                                        {percentage}%
                                    </strong>
                                    <span className="text-xs text-muted-foreground">
                                        Percentage
                                    </span>
                                </div>
                            </div>
                            <div className="min-w-0">
                                <p className="text-sm text-muted-foreground">
                                    Marks obtained
                                </p>
                                <p className="mt-1 text-4xl font-bold tabular-nums tracking-tight">
                                    {attempt.marks}{' '}
                                    <span className="text-2xl font-medium text-muted-foreground">
                                        / {attempt.total_marks}
                                    </span>
                                </p>
                                <p className="mt-1 text-sm font-semibold text-blue-800 dark:text-blue-200">
                                    {resultRemark(percentage)}
                                </p>
                            </div>
                        </div>

                        <dl className="grid grid-cols-3 gap-2 sm:gap-3">
                            {breakdown.map(({ status, count }) => (
                                <div
                                    key={status.label}
                                    className={cn(
                                        'min-w-0 rounded-xl px-2 py-3 sm:px-4',
                                        status.accent,
                                    )}
                                >
                                    <dt className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs font-medium">
                                        <status.icon
                                            aria-hidden="true"
                                            className="size-4 shrink-0"
                                        />
                                        {status.label}
                                    </dt>
                                    <dd className="mt-1 text-2xl font-semibold tabular-nums">
                                        {count}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                </article>

                <ResultActions
                    initialPhone={attempt.parent_whatsapp}
                    message={message}
                    card={card}
                />
            </div>

            <ResultAnswerKey review={review} />
        </div>
    );
}
