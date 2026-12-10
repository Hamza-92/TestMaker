import { CheckIcon, ChevronDownIcon, MinusIcon, XIcon } from 'lucide-react';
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

export function ResultAnswerKey({ review }: { review: ResultAnswer[] }) {
    return (
        <section aria-labelledby="answer-key-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <h2 id="answer-key-heading" className="text-xl font-semibold">
                    Answer key
                </h2>
                <span className="text-sm text-muted-foreground">
                    {review.length}{' '}
                    {review.length === 1 ? 'question' : 'questions'}
                </span>
            </div>
            <ul
                className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3"
                data-mock-test-answer-grid
            >
                {review.map((answer) => {
                    const status = resultStatuses[answer.status];

                    return (
                        <li
                            key={answer.number}
                            data-mock-test-answer
                            className="rounded-xl border bg-card p-4 shadow-sm"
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
                            {answer.correct && (
                                <div className="mt-3 flex items-start gap-2">
                                    <span className="relative flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold">
                                        <span className="sr-only">
                                            Correct option{' '}
                                        </span>
                                        {answer.correct.label}
                                    </span>
                                    <BilingualContent
                                        english={answer.correct.text_en}
                                        urdu={answer.correct.text_ur}
                                    />
                                </div>
                            )}
                            {(answer.prompt_en ||
                                answer.prompt_ur ||
                                answer.status === 'incorrect') && (
                                <details className="group mt-3 border-t pt-2 print:hidden">
                                    <summary className="flex min-h-8 cursor-pointer list-none items-center justify-between gap-2 rounded text-sm font-medium text-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-blue-200">
                                        Review question
                                        <ChevronDownIcon
                                            aria-hidden="true"
                                            className="size-4 shrink-0 group-open:rotate-180"
                                        />
                                    </summary>
                                    <div className="space-y-3 pt-2">
                                        <BilingualContent
                                            english={answer.prompt_en}
                                            urdu={answer.prompt_ur}
                                        />
                                        {answer.status === 'incorrect' &&
                                            answer.selected && (
                                                <div className="rounded-lg bg-muted/50 p-3">
                                                    <p className="mb-1 text-xs font-medium text-muted-foreground">
                                                        Your answer ·{' '}
                                                        {answer.selected.label}
                                                    </p>
                                                    <BilingualContent
                                                        english={
                                                            answer.selected
                                                                .text_en
                                                        }
                                                        urdu={
                                                            answer.selected
                                                                .text_ur
                                                        }
                                                    />
                                                </div>
                                            )}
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
