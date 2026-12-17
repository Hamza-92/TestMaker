import { Head, Link } from '@inertiajs/react';
import {
    ArrowRightIcon,
    CheckCircle2Icon,
    ClipboardListIcon,
    LogOutIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function StudentTests({
    student_name,
    can_attempt,
    tests,
}: {
    student_name: string;
    can_attempt: boolean;
    tests: {
        data: {
            url: string;
            subject: string;
            chapter: string;
            number: string | number | null;
            questions: number;
            marks: number;
            submitted: boolean;
        }[];
        prev_page_url: string | null;
        next_page_url: string | null;
    };
}) {
    return (
        <main className="min-h-dvh bg-muted/40 px-4 py-8 sm:py-12">
            <Head title="My Tests" />
            <div className="mx-auto max-w-3xl space-y-6">
                <header className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <p className="text-sm text-muted-foreground">
                            {student_name}
                        </p>
                        <h1 className="text-2xl font-semibold">My Tests</h1>
                    </div>
                    <Button variant="outline" asChild>
                        <Link href="/student/logout" method="post" as="button">
                            <LogOutIcon aria-hidden="true" /> Sign out
                        </Link>
                    </Button>
                </header>
                {!tests.data.length && (
                    <div className="rounded-2xl border bg-card p-8 text-center shadow-sm">
                        <ClipboardListIcon
                            aria-hidden="true"
                            className="mx-auto mb-3 size-8 text-muted-foreground"
                        />
                        <p className="font-medium">No assigned tests yet</p>
                    </div>
                )}
                <ul className="space-y-3">
                    {tests.data.map((test) => (
                        <li
                            key={test.url}
                            className="flex flex-wrap items-center gap-4 rounded-2xl border bg-card p-5 shadow-sm"
                        >
                            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                                <ClipboardListIcon />
                            </span>
                            <div className="min-w-0 grow basis-52 break-words">
                                <h2 className="font-bold">
                                    {test.subject}
                                    {test.number != null &&
                                        ' · Chapter ' + test.number}
                                </h2>
                                <p className="my-1 text-sm">
                                    <bdi>{test.chapter}</bdi>
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    {test.questions} questions · {test.marks}{' '}
                                    marks
                                </p>
                            </div>
                            {test.submitted ? (
                                <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">
                                    <CheckCircle2Icon className="size-4" />{' '}
                                    Submitted
                                </span>
                            ) : can_attempt ? (
                                <Button
                                    asChild
                                    className="rounded-xl bg-brand-600 text-white hover:bg-brand-700"
                                >
                                    <Link href={test.url}>
                                        Open test <ArrowRightIcon />
                                    </Link>
                                </Button>
                            ) : (
                                <span className="text-sm text-muted-foreground">
                                    Unavailable
                                </span>
                            )}
                        </li>
                    ))}
                </ul>
                <div className="flex justify-end gap-2">
                    {tests.prev_page_url && (
                        <Button asChild variant="outline">
                            <Link href={tests.prev_page_url}>Previous</Link>
                        </Button>
                    )}
                    {tests.next_page_url && (
                        <Button asChild variant="outline">
                            <Link href={tests.next_page_url}>Next</Link>
                        </Button>
                    )}
                </div>
            </div>
        </main>
    );
}
