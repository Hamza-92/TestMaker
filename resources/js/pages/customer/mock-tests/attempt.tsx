import { Head, router } from '@inertiajs/react';
import {
    ArrowLeftIcon,
    ArrowRightIcon,
    CheckIcon,
    Clock3Icon,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal } from '@/components/tm/modal';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { csrfHeaders } from './csrf';
import { BilingualContent } from './mock-test-content';

type Answers = Record<number, string>;

interface Option {
    key: string;
    label: string;
    text_en: string | null;
    text_ur: string | null;
}

interface Question {
    prompt_en: string | null;
    prompt_ur: string | null;
    options: Option[];
}

interface Attempt {
    student_name: string;
    context: {
        class: string;
        subject: string;
        chapter: string;
        chapter_ur: string | null;
    };
    mode: 'timed' | 'practice' | 'assigned';
    answers: Answers;
    remaining_seconds: number | null;
}

const focusStyle =
    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';

function timerLabel(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    const remainder = seconds % 60;

    return (hours > 0 ? [hours, minutes, remainder] : [minutes, remainder])
        .map((value) => String(value).padStart(2, '0'))
        .join(':');
}

export default function MockTestAttempt({
    attempt,
    questions,
    attempt_url: attemptUrl,
}: {
    attempt: Attempt;
    questions: Question[];
    attempt_url: string;
}) {
    const [answers, setAnswers] = useState(attempt.answers);
    const [number, setNumber] = useState(() => {
        const firstUnanswered = questions.findIndex(
            (_, index) => !attempt.answers[index + 1],
        );

        return firstUnanswered === -1 ? 1 : firstUnanswered + 1;
    });
    const [timeLeft, setTimeLeft] = useState(attempt.remaining_seconds);
    const [saving, setSaving] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const assigned = attempt.mode === 'assigned';
    const [error, setError] = useState('');
    const inFlight = useRef(false);
    const autoSubmitted = useRef(false);
    const question = questions[number - 1];
    const answered = Object.keys(answers).length;

    const update = useCallback(
        async (
            path: string,
            method: 'PUT' | 'POST',
            optionKey?: string | null,
        ) => {
            if (inFlight.current) {
                return;
            }

            inFlight.current = true;
            setSaving(true);
            setError('');

            try {
                const response = await fetch(attemptUrl + path, {
                    method,
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                        ...csrfHeaders(),
                    },
                    body:
                        method === 'PUT'
                            ? JSON.stringify({ option_key: optionKey })
                            : undefined,
                });

                if (!response.ok) {
                    throw new Error('Unable to update attempt');
                }

                const result = (await response.json()) as
                    | { finished: true }
                    | { finished: false; answers: Answers };

                if (result.finished) {
                    router.visit(attemptUrl, { replace: true });

                    return;
                }

                setAnswers(result.answers);
            } catch {
                setError(
                    method === 'PUT'
                        ? 'The answer could not be saved. Select it again to retry.'
                        : 'The test could not be submitted. Try again.',
                );
            } finally {
                inFlight.current = false;
                setSaving(false);
            }
        },
        [attemptUrl],
    );

    useEffect(() => {
        if (attempt.remaining_seconds === null) {
            return;
        }

        const deadline = performance.now() + attempt.remaining_seconds * 1000;
        const interval = window.setInterval(() => {
            const remaining = Math.max(
                0,
                Math.ceil((deadline - performance.now()) / 1000),
            );
            setTimeLeft(remaining);

            if (
                remaining === 0 &&
                !inFlight.current &&
                !autoSubmitted.current
            ) {
                autoSubmitted.current = true;
                void update('/submit', 'POST');
            }
        }, 250);

        return () => window.clearInterval(interval);
    }, [attempt.remaining_seconds, update]);

    function submit() {
        if (assigned) {
            setConfirming(true);

            return;
        }

        const unanswered = questions.length - answered;

        if (
            timeLeft !== 0 &&
            unanswered > 0 &&
            !window.confirm(
                'Submit with ' +
                    unanswered +
                    (unanswered === 1
                        ? ' unanswered question?'
                        : ' unanswered questions?'),
            )
        ) {
            return;
        }

        void update('/submit', 'POST');
    }

    return (
        <div className="mx-auto max-w-6xl space-y-5 pb-8">
            <Head title="Mock Tests · In progress" />

            <header
                className={cn(
                    'flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-brand-700 px-5 py-4 text-white sm:px-6',
                    assigned &&
                        'bg-gradient-to-r from-indigo-800 via-brand-700 to-brand-600 sm:py-6',
                )}
            >
                <div className="min-w-0">
                    <h1 className="text-xl font-semibold">
                        {assigned ? (
                            <bdi>{attempt.context.subject}</bdi>
                        ) : attempt.mode !== 'practice' ? (
                            'Mock test'
                        ) : (
                            'Untimed practice'
                        )}
                    </h1>
                    <p className="mt-1 break-words text-sm text-blue-100">
                        <bdi>{attempt.student_name}</bdi> ·{' '}
                        <bdi>{attempt.context.class}</bdi>
                        {!assigned && (
                            <>
                                {' '}
                                · <bdi>{attempt.context.subject}</bdi>
                            </>
                        )}
                    </p>
                    <p
                        dir="auto"
                        className="mt-1 break-words text-left text-sm font-medium"
                    >
                        {attempt.context.chapter}
                    </p>
                </div>
                {timeLeft !== null && (
                    <div
                        className={cn(
                            'flex items-center gap-2 rounded-xl bg-white/15 px-3 py-2 font-semibold tabular-nums',
                            timeLeft <= 60 && 'bg-amber-100 text-amber-950',
                        )}
                    >
                        <Clock3Icon aria-hidden="true" className="size-4" />
                        <span className="sr-only">Time remaining </span>
                        {timerLabel(timeLeft)}
                    </div>
                )}
            </header>

            {error && (
                <p
                    role="alert"
                    className="rounded-lg border border-destructive/40 bg-card px-4 py-3 text-sm text-destructive"
                >
                    {error}
                </p>
            )}

            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]">
                <section
                    aria-labelledby="current-question"
                    className="min-w-0 rounded-2xl border bg-card p-4 shadow-sm sm:p-6"
                >
                    <h2
                        id="current-question"
                        className="mb-3 text-sm font-semibold text-blue-800 dark:text-blue-200"
                    >
                        Question {number} of {questions.length}
                    </h2>
                    <BilingualContent
                        english={question.prompt_en}
                        urdu={question.prompt_ur}
                        prompt
                    />
                    <div
                        role="group"
                        aria-labelledby="current-question"
                        className="mt-5 grid gap-2"
                    >
                        {question.options.map((option) => {
                            const selected = answers[number] === option.key;

                            return (
                                <button
                                    key={option.key}
                                    type="button"
                                    aria-pressed={selected}
                                    disabled={saving || timeLeft === 0}
                                    onClick={() =>
                                        void update(
                                            '/answers/' + number,
                                            'PUT',
                                            option.key,
                                        )
                                    }
                                    className={cn(
                                        'flex min-h-12 min-w-0 items-start gap-3 rounded-xl border px-3 py-2 text-left transition-colors disabled:cursor-default',
                                        selected
                                            ? 'border-blue-600 bg-blue-50 dark:border-blue-400 dark:bg-blue-400/10'
                                            : 'hover:bg-muted/50',
                                        focusStyle,
                                    )}
                                >
                                    <span
                                        className={cn(
                                            'flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-semibold',
                                            selected &&
                                                'bg-brand-700 text-white',
                                        )}
                                    >
                                        {option.label}
                                    </span>
                                    <span className="min-w-0 flex-1 pt-0.5">
                                        <BilingualContent
                                            english={option.text_en}
                                            urdu={option.text_ur}
                                        />
                                    </span>
                                    {selected && (
                                        <CheckIcon
                                            aria-hidden="true"
                                            className="mt-1 size-4 shrink-0 text-blue-700 dark:text-blue-200"
                                        />
                                    )}
                                </button>
                            );
                        })}
                    </div>
                    <div className="mt-5 flex flex-wrap justify-between gap-2 border-t pt-4">
                        <Button
                            variant="outline"
                            disabled={number === 1 || saving}
                            onClick={() => setNumber(number - 1)}
                        >
                            <ArrowLeftIcon aria-hidden="true" /> Previous
                        </Button>
                        {answers[number] && (
                            <Button
                                variant="ghost"
                                disabled={saving || timeLeft === 0}
                                onClick={() =>
                                    void update(
                                        '/answers/' + number,
                                        'PUT',
                                        null,
                                    )
                                }
                            >
                                Clear answer
                            </Button>
                        )}
                        <Button
                            variant="outline"
                            disabled={number === questions.length || saving}
                            onClick={() => setNumber(number + 1)}
                        >
                            Next <ArrowRightIcon aria-hidden="true" />
                        </Button>
                    </div>
                </section>

                <aside className="space-y-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
                    <div>
                        <h2 className="font-semibold">Question navigator</h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                            {answered} of {questions.length} answered
                        </p>
                        {assigned && (
                            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
                                <div
                                    className="h-full rounded-full bg-emerald-500 motion-safe:transition-all"
                                    style={{
                                        width:
                                            (answered / questions.length) *
                                                100 +
                                            '%',
                                    }}
                                />
                            </div>
                        )}
                    </div>
                    <div className="grid grid-cols-5 gap-2">
                        {questions.map((_, index) => {
                            const item = index + 1;
                            const isAnswered = Boolean(answers[item]);

                            return (
                                <button
                                    key={item}
                                    type="button"
                                    disabled={saving}
                                    aria-current={
                                        number === item ? 'step' : undefined
                                    }
                                    aria-label={
                                        'Question ' +
                                        item +
                                        (isAnswered
                                            ? ', answered'
                                            : ', unanswered')
                                    }
                                    onClick={() => setNumber(item)}
                                    className={cn(
                                        'flex aspect-square items-center justify-center rounded-lg border text-sm font-semibold tabular-nums',
                                        number === item
                                            ? 'border-blue-700 bg-brand-700 text-white'
                                            : isAnswered
                                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-100'
                                              : 'bg-muted/30 hover:bg-muted',
                                        focusStyle,
                                    )}
                                >
                                    {item}
                                </button>
                            );
                        })}
                    </div>
                    <Button
                        onClick={submit}
                        disabled={saving}
                        className="min-h-11 w-full bg-brand-700 text-white hover:bg-brand-800"
                    >
                        Submit test
                    </Button>
                    {saving && (
                        <p
                            role="status"
                            className="text-sm text-muted-foreground"
                        >
                            Saving…
                        </p>
                    )}
                </aside>
            </div>
            {assigned && (
                <Modal
                    open={confirming}
                    onOpenChange={setConfirming}
                    title="Submit your test?"
                    className="max-w-md"
                    footer={
                        <>
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setConfirming(false);
                                    const first = questions.findIndex(
                                        (_, i) => !answers[i + 1],
                                    );
                                    setNumber(first === -1 ? 1 : first + 1);
                                    document
                                        .getElementById('current-question')
                                        ?.scrollIntoView({ block: 'center' });
                                }}
                            >
                                {answered < questions.length
                                    ? 'Review unanswered'
                                    : 'Review answers'}
                            </Button>
                            <Button
                                className="bg-brand-600 text-white hover:bg-brand-700"
                                onClick={() => {
                                    setConfirming(false);
                                    void update('/submit', 'POST');
                                }}
                            >
                                Submit test
                            </Button>
                        </>
                    }
                >
                    <div className="grid grid-cols-2 gap-3 text-sm font-semibold">
                        <p className="rounded-xl bg-emerald-50 p-4 text-emerald-800">
                            Answered{' '}
                            <strong className="mt-1 block text-2xl">
                                {answered}
                            </strong>
                        </p>
                        <p className="rounded-xl bg-amber-50 p-4 text-amber-900">
                            Unanswered{' '}
                            <strong className="mt-1 block text-2xl">
                                {questions.length - answered}
                            </strong>
                        </p>
                    </div>
                    <p className="mt-4 text-sm text-muted-foreground">
                        You can’t change your answers after submitting.
                    </p>
                </Modal>
            )}
        </div>
    );
}
