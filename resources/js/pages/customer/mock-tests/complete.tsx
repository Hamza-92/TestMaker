import { Head, Link } from '@inertiajs/react';
import { ArrowLeftIcon, CheckCircle2Icon } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface CompletedAttempt {
    student_name: string;
    context: { subject: string; chapter: string };
    question_count: number;
    answered_count: number;
    score: number;
    timed_out: boolean;
}

export default function MockTestComplete({
    attempt,
}: {
    attempt: CompletedAttempt;
}) {
    return (
        <div className="mx-auto max-w-2xl pt-3">
            <Head title="Mock Tests · Submitted" />
            <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
                <header className="bg-brand-700 p-5 text-white sm:p-7">
                    <CheckCircle2Icon
                        aria-hidden="true"
                        className="mb-3 size-7"
                    />
                    <h1 className="text-2xl font-semibold">Test submitted</h1>
                    <p className="mt-1 break-words text-sm text-blue-100">
                        <bdi>{attempt.student_name}</bdi> ·{' '}
                        <bdi>{attempt.context.subject}</bdi> ·{' '}
                        <bdi>{attempt.context.chapter}</bdi>
                    </p>
                </header>
                <div className="space-y-5 p-5 sm:p-7">
                    {attempt.timed_out && (
                        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
                            Time expired. Your saved answers were submitted.
                        </p>
                    )}
                    <dl className="grid grid-cols-2 gap-3">
                        <div className="rounded-xl border bg-muted/30 p-4">
                            <dt className="text-sm text-muted-foreground">
                                Score
                            </dt>
                            <dd className="mt-1 text-xl font-semibold tabular-nums">
                                {attempt.score} / {attempt.question_count}
                            </dd>
                        </div>
                        <div className="rounded-xl border bg-muted/30 p-4">
                            <dt className="text-sm text-muted-foreground">
                                Answered
                            </dt>
                            <dd className="mt-1 text-xl font-semibold tabular-nums">
                                {attempt.answered_count} /{' '}
                                {attempt.question_count}
                            </dd>
                        </div>
                    </dl>
                    <Button asChild variant="outline" className="min-h-11">
                        <Link href="/mock-tests">
                            <ArrowLeftIcon aria-hidden="true" /> Back to Mock
                            Tests
                        </Link>
                    </Button>
                </div>
            </section>
        </div>
    );
}
