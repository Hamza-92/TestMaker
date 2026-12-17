import { CheckIcon, ChevronDownIcon, MinusIcon, XIcon } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { BilingualContent } from './mock-test-content';

interface ResultOption {
    label: string;
    text_en: string | null;
    text_ur: string | null;
}

export interface ResultAnswer {
    number: number;
    prompt_en: string | null;
    prompt_ur: string | null;
    status: 'correct' | 'incorrect' | 'skipped';
    correct: ResultOption | null;
    selected: ResultOption | null;
}

export const resultStatuses = {
    correct: {
        label: 'Correct',
        icon: CheckIcon,
        accent: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200 print:!bg-emerald-50 print:!text-emerald-800',
    },
    incorrect: {
        label: 'Incorrect',
        icon: XIcon,
        accent: 'bg-rose-50 text-rose-800 dark:bg-rose-400/15 dark:text-rose-200 print:!bg-rose-50 print:!text-rose-800',
    },
    skipped: {
        label: 'Skipped',
        icon: MinusIcon,
        accent: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-100 print:!bg-slate-100 print:!text-slate-700',
    },
};

export function ResultBreakdown({
    correct,
    answered,
    total,
}: {
    correct: number;
    answered: number;
    total: number;
}) {
    const breakdown = [
        { status: resultStatuses.correct, count: correct },
        { status: resultStatuses.incorrect, count: answered - correct },
        { status: resultStatuses.skipped, count: total - answered },
    ];

    return (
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
                            className="hidden size-4 shrink-0 sm:block"
                        />
                        {status.label}
                    </dt>
                    <dd className="mt-1 text-2xl font-semibold tabular-nums">
                        {count}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

function AnswerRow({
    option,
    correct,
}: {
    option: ResultOption;
    correct: boolean;
}) {
    return (
        <div
            className={cn(
                'grid min-w-0 items-center gap-1 rounded-xl px-3 py-2 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-x-3 print:grid-cols-[9rem_minmax(0,1fr)]',
                correct
                    ? 'bg-emerald-50 text-emerald-950 dark:bg-emerald-400/10 dark:text-emerald-100 print:!bg-emerald-50 print:!text-emerald-950'
                    : 'bg-rose-50 text-rose-950 dark:bg-rose-400/10 dark:text-rose-100 print:!bg-rose-50 print:!text-rose-950',
            )}
        >
            <span className="text-xs font-semibold">
                {correct ? 'Correct answer' : 'Student’s answer'} ·{' '}
                {option.label}
            </span>
            <BilingualContent
                sideBySide
                english={option.text_en}
                urdu={option.text_ur}
            />
        </div>
    );
}

export function ResultAnswerKey({ review }: { review: ResultAnswer[] }) {
    const [filter, setFilter] = useState<'all' | ResultAnswer['status']>('all');
    const choices = ['all', 'incorrect', 'skipped', 'correct'] as const;

    return (
        <section aria-labelledby="answer-key-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <h2 id="answer-key-heading" className="text-xl font-semibold">
                    Answer key
                </h2>
                <div
                    role="group"
                    aria-label="Filter answers"
                    className="flex flex-wrap gap-1.5 print:hidden"
                >
                    {choices.map((key) => {
                        const count =
                            key === 'all'
                                ? review.length
                                : review.filter((item) => item.status === key)
                                      .length;

                        return (
                            <button
                                key={key}
                                type="button"
                                aria-pressed={filter === key}
                                disabled={count === 0}
                                onClick={() => setFilter(key)}
                                className={cn(
                                    'min-h-9 rounded-full px-3 text-xs font-semibold transition-colors disabled:opacity-50',
                                    filter === key
                                        ? 'bg-brand-700 text-white'
                                        : 'border bg-card enabled:hover:bg-muted',
                                )}
                            >
                                {key === 'all'
                                    ? 'All'
                                    : resultStatuses[key].label}{' '}
                                · {count}
                            </button>
                        );
                    })}
                </div>
            </div>
            <ul className="grid grid-cols-1 gap-3 print:block print:space-y-3">
                {review.map((answer) => {
                    const status = resultStatuses[answer.status];

                    return (
                        <li
                            key={answer.number}
                            data-mock-test-answer
                            className={cn(
                                'flex flex-col rounded-2xl border bg-card p-4 shadow-sm',
                                filter !== 'all' &&
                                    filter !== answer.status &&
                                    'hidden print:block',
                            )}
                        >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-sm font-semibold">
                                    Question {answer.number}
                                </h3>
                                <span
                                    className={cn(
                                        'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium',
                                        status.accent,
                                    )}
                                >
                                    <status.icon
                                        aria-hidden="true"
                                        className="size-3.5"
                                    />
                                    {status.label}
                                </span>
                            </div>
                            <div className="mt-2 grid grid-cols-1 gap-2">
                                {answer.status === 'incorrect' &&
                                    answer.selected && (
                                        <AnswerRow
                                            option={answer.selected}
                                            correct={false}
                                        />
                                    )}
                                {answer.correct && (
                                    <AnswerRow
                                        option={answer.correct}
                                        correct
                                    />
                                )}
                            </div>
                            {(answer.prompt_en || answer.prompt_ur) && (
                                <details className="group mt-2 border-t pt-1 print:hidden">
                                    <summary className="flex min-h-8 cursor-pointer list-none items-center justify-between gap-2 rounded text-sm font-medium text-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-blue-200">
                                        Review question
                                        <ChevronDownIcon
                                            aria-hidden="true"
                                            className="size-4 shrink-0 group-open:rotate-180"
                                        />
                                    </summary>
                                    <div className="space-y-3 pt-2">
                                        <BilingualContent
                                            sideBySide
                                            english={answer.prompt_en}
                                            urdu={answer.prompt_ur}
                                        />
                                    </div>
                                </details>
                            )}
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
