import { Head, Link } from '@inertiajs/react';
import { ArrowLeftIcon, HistoryIcon } from 'lucide-react';
import { Button, Card, EmptyState, PageHeader } from '@/components/tm';

type UsageEntry = {
    id: string;
    charged_at: string | null;
    questions: number;
    generated_by: string;
    source:
        | 'paper_generation'
        | 'paper_save'
        | 'qat_generation'
        | 'earlier_paper';
    paper_name: string | null;
    class_name: string | null;
    subject: string | null;
    pattern: string | null;
    earlier_record: boolean;
};

type Props = {
    entries: {
        data: UsageEntry[];
        prev_page_url: string | null;
        next_page_url: string | null;
    };
    questionsUsed: number;
};

const sourceLabels: Record<UsageEntry['source'], string> = {
    paper_generation: 'Paper generation',
    paper_save: 'Paper save',
    qat_generation: 'QAT generation',
    earlier_paper: 'Paper usage',
};

const dateTime = new Intl.DateTimeFormat('en-PK', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Karachi',
});

export default function QuestionUsageHistory({
    entries,
    questionsUsed,
}: Props) {
    const { data, prev_page_url: previous, next_page_url: next } = entries;

    return (
        <div className="space-y-5">
            <Head title="Question Usage History" />
            <PageHeader
                title="Question Usage History"
                meta={`${questionsUsed.toLocaleString()} questions deducted`}
                actions={
                    <Button asChild size="sm" variant="secondary">
                        <Link href="/dashboard">
                            <ArrowLeftIcon className="size-4" />
                            Dashboard
                        </Link>
                    </Button>
                }
            />

            {data.length === 0 ? (
                <EmptyState
                    icon={HistoryIcon}
                    title="No deductions on this page"
                    hint={
                        previous
                            ? undefined
                            : 'Deductions appear here when a paper uses a subscription’s question balance.'
                    }
                />
            ) : (
                <Card padding="none">
                    <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                        {data.map((entry) => {
                            const source = sourceLabels[entry.source];
                            const paperDetails = [
                                entry.class_name,
                                entry.subject,
                                entry.pattern,
                            ]
                                .filter(Boolean)
                                .join(' · ');
                            const activityDetails = [
                                entry.paper_name ? source : null,
                                entry.earlier_record ? 'Earlier record' : null,
                            ]
                                .filter(Boolean)
                                .join(' · ');

                            return (
                                <li
                                    key={entry.id}
                                    className="grid gap-3 px-4 py-4 text-sm sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-5 sm:px-5"
                                >
                                    <div className="min-w-0 space-y-1">
                                        <p
                                            dir="auto"
                                            className="wrap-break-word font-semibold text-slate-900 dark:text-slate-100"
                                        >
                                            {entry.paper_name ?? source}
                                        </p>
                                        {paperDetails && (
                                            <p
                                                dir="auto"
                                                className="wrap-break-word text-slate-600 dark:text-slate-300"
                                            >
                                                {paperDetails}
                                            </p>
                                        )}
                                        {activityDetails && (
                                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                                {activityDetails}
                                            </p>
                                        )}
                                    </div>
                                    <dl className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-3">
                                        <div>
                                            <dt className="text-xs text-slate-500 dark:text-slate-400">
                                                Date and time (PKT)
                                            </dt>
                                            <dd className="mt-1 font-medium text-slate-800 dark:text-slate-200">
                                                {entry.charged_at ? (
                                                    <time
                                                        dateTime={
                                                            entry.charged_at
                                                        }
                                                    >
                                                        {dateTime.format(
                                                            new Date(
                                                                entry.charged_at,
                                                            ),
                                                        )}
                                                    </time>
                                                ) : (
                                                    'Unavailable'
                                                )}
                                            </dd>
                                        </div>
                                        <div className="min-w-0">
                                            <dt className="text-xs text-slate-500 dark:text-slate-400">
                                                Generated by
                                            </dt>
                                            <dd
                                                dir="auto"
                                                className="wrap-break-word mt-1 font-medium text-slate-800 dark:text-slate-200"
                                            >
                                                {entry.generated_by}
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="text-xs text-slate-500 dark:text-slate-400">
                                                Questions deducted
                                            </dt>
                                            <dd className="mt-1 font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                                                {entry.questions.toLocaleString()}
                                            </dd>
                                        </div>
                                    </dl>
                                </li>
                            );
                        })}
                    </ul>
                </Card>
            )}

            {(previous || next) && (
                <nav
                    aria-label="Usage history pages"
                    className="flex justify-end gap-2"
                >
                    {previous && (
                        <Button asChild size="sm" variant="secondary">
                            <Link href={previous}>Previous</Link>
                        </Button>
                    )}
                    {next && (
                        <Button asChild size="sm" variant="secondary">
                            <Link href={next}>Next</Link>
                        </Button>
                    )}
                </nav>
            )}
        </div>
    );
}
