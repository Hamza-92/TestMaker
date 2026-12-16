import { Form, Head, Link, useFormContext } from '@inertiajs/react';
import {
    ArrowLeftIcon,
    ArrowRightIcon,
    BookOpenIcon,
    LayersIcon,
    TimerIcon,
    UserRoundIcon,
} from 'lucide-react';
import { useState } from 'react';
import { MockTestSelect } from '@/components/mock-test-select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const modes = [
    {
        value: 'timed',
        label: 'Timed mock test',
        icon: TimerIcon,
        accent: 'text-violet-700 dark:text-violet-300',
    },
    {
        value: 'practice',
        label: 'Untimed practice',
        icon: BookOpenIcon,
        accent: 'text-emerald-700 dark:text-emerald-300',
    },
] as const;

const selectionStyle =
    'border-blue-600 bg-blue-50/80 dark:border-blue-400 dark:bg-blue-400/10';
const focusStyle =
    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';

interface QuestionSource {
    value: string;
    label: string;
    question_count: number;
}

interface SetupProps {
    child_name: string | null;
    selection: Record<'curriculum' | 'class' | 'subject', { name: string }>;
    chapter: {
        number: number | null;
        question_count: number;
    };
    source_options: QuestionSource[];
    chapters_url: string;
    start_url: string;
    start_token: string;
    max_duration_minutes: number;
}

export default function MockTestSetup({
    selection,
    chapter,
    source_options: sources,
    chapters_url: chaptersUrl,
    child_name: childName,
    start_url: startUrl,
    start_token: startToken,
    max_duration_minutes: maxDuration,
}: SetupProps) {
    const [studentName, setStudentName] = useState(childName ?? '');
    const [source, setSource] = useState('');
    const [mode, setMode] = useState<(typeof modes)[number]['value']>('timed');
    const [countChoice, setCountChoice] = useState<number | 'all'>(
        chapter.question_count <= 10 ? 'all' : 10,
    );
    const [customDuration, setCustomDuration] = useState<string | null>(null);

    const selectedSource = sources.find((option) => option.value === source);
    const available = selectedSource?.question_count ?? chapter.question_count;
    const counts = [
        ...[10, 15, 20].filter((count) => count < available),
        available,
    ];
    const questionCount =
        countChoice === 'all' ? available : Math.min(countChoice, available);
    const isTimed = mode === 'timed';
    const duration =
        customDuration ?? String(Math.min(questionCount, maxDuration));
    const minutes = Number(duration);
    const hasValidTime = Number.isSafeInteger(minutes) && minutes >= 1;

    const summary = [
        ['Chapter', chapter.number ?? '—'],
        ['Question source', selectedSource?.label ?? 'All questions'],
        ['Questions', questionCount],
        ['Total marks', questionCount],
        [
            'Time limit',
            !isTimed ? 'No time limit' : hasValidTime ? minutes + ' min' : '—',
        ],
    ];

    return (
        <div className="mx-auto max-w-6xl space-y-6 pb-8">
            <Head title="Mock Tests · Test setup" />

            <header>
                <Link
                    href={chaptersUrl}
                    className={cn(
                        'mb-1 flex min-h-11 w-fit items-center gap-2 rounded-md text-sm font-medium text-blue-800 hover:underline dark:text-blue-200',
                        focusStyle,
                    )}
                >
                    <ArrowLeftIcon aria-hidden="true" className="size-4" />
                    Change chapter
                </Link>
                <h1 className="text-2xl font-semibold tracking-tight">
                    Set up your test
                </h1>
            </header>

            <Form
                action={startUrl}
                method="post"
                disableWhileProcessing
                className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,0.46fr)] lg:gap-6"
            >
                <input type="hidden" name="start_token" value={startToken} />
                <div className="min-w-0 space-y-5">
                    <section
                        aria-labelledby="student-details"
                        className="rounded-2xl border bg-card p-4 shadow-sm sm:p-6"
                    >
                        <h2
                            id="student-details"
                            className="mb-4 flex items-center gap-2 text-lg font-semibold"
                        >
                            <UserRoundIcon
                                aria-hidden="true"
                                className="size-5 text-blue-700 dark:text-blue-300"
                            />
                            Student details
                        </h2>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <label className="block space-y-1.5 sm:col-span-2">
                                <span className="block text-sm font-medium">
                                    Student name
                                </span>
                                <Input
                                    name="student_name"
                                    readOnly={!!childName}
                                    autoComplete="section-student name"
                                    placeholder="Full name"
                                    dir="auto"
                                    value={studentName}
                                    onChange={(event) =>
                                        setStudentName(event.target.value)
                                    }
                                    maxLength={255}
                                    required
                                    className="h-11"
                                />
                            </label>
                            <label className="block space-y-1.5">
                                <span className="block text-sm font-medium">
                                    School name{' '}
                                    <span className="font-normal text-muted-foreground">
                                        (optional)
                                    </span>
                                </span>
                                <Input
                                    name="school_name"
                                    autoComplete="organization"
                                    placeholder="School or institute"
                                    dir="auto"
                                    maxLength={255}
                                    className="h-11"
                                />
                            </label>
                            <label className="block space-y-1.5">
                                <span className="block text-sm font-medium">
                                    Parent’s WhatsApp{' '}
                                    <span className="font-normal text-muted-foreground">
                                        (optional)
                                    </span>
                                </span>
                                <Input
                                    name="parent_whatsapp"
                                    type="tel"
                                    autoComplete="section-parent tel"
                                    placeholder="0300 1234567"
                                    maxLength={32}
                                    className="h-11"
                                />
                            </label>
                        </div>
                    </section>

                    <section
                        aria-labelledby="test-configuration"
                        className="rounded-2xl border bg-card p-4 shadow-sm sm:p-6"
                    >
                        <h2
                            id="test-configuration"
                            className="mb-4 flex items-center gap-2 text-lg font-semibold"
                        >
                            <LayersIcon
                                aria-hidden="true"
                                className="size-5 text-violet-700 dark:text-violet-300"
                            />
                            Test configuration
                        </h2>

                        <div className="space-y-4">
                            <div className="max-w-sm space-y-1.5">
                                <label
                                    htmlFor="mock-question-source"
                                    className="block text-sm font-medium"
                                >
                                    Question source
                                </label>
                                <MockTestSelect
                                    id="mock-question-source"
                                    label="Question source"
                                    name="question_source"
                                    value={source}
                                    onChange={setSource}
                                    className="data-[size=default]:h-11"
                                    options={[
                                        {
                                            value: '',
                                            label: `All questions (${chapter.question_count})`,
                                        },
                                        ...sources.map((option) => ({
                                            value: option.value,
                                            label: `${option.label} (${option.question_count})`,
                                        })),
                                    ]}
                                />
                            </div>
                            <fieldset className="min-w-0">
                                <legend className="mb-2 text-sm font-medium">
                                    Number of questions
                                </legend>
                                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                    {counts.map((count) => (
                                        <label
                                            key={count}
                                            className="relative cursor-pointer"
                                        >
                                            <input
                                                type="radio"
                                                name="question_count"
                                                value={count}
                                                checked={
                                                    count === questionCount
                                                }
                                                onChange={() =>
                                                    setCountChoice(
                                                        count === available
                                                            ? 'all'
                                                            : count,
                                                    )
                                                }
                                                className="peer sr-only"
                                            />
                                            <span
                                                className={cn(
                                                    'flex h-full min-h-16 flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600',
                                                    count === questionCount
                                                        ? selectionStyle
                                                        : 'hover:bg-muted/50',
                                                )}
                                            >
                                                <span className="text-lg font-semibold tabular-nums">
                                                    {count}
                                                </span>
                                                <span className="text-xs text-muted-foreground">
                                                    {count === available &&
                                                    counts.length > 1
                                                        ? 'All questions'
                                                        : count === 1
                                                          ? 'question'
                                                          : 'questions'}
                                                </span>
                                            </span>
                                        </label>
                                    ))}
                                </div>
                            </fieldset>
                        </div>

                        <fieldset className="mt-5 min-w-0 border-t pt-4">
                            <legend className="sr-only">Test timing</legend>
                            <p
                                aria-hidden="true"
                                className="mb-2 text-sm font-medium"
                            >
                                Test timing
                            </p>
                            <div className="grid gap-2 sm:grid-cols-2">
                                {modes.map((option) => (
                                    <label
                                        key={option.value}
                                        className="relative cursor-pointer"
                                    >
                                        <input
                                            type="radio"
                                            name="mode"
                                            value={option.value}
                                            checked={mode === option.value}
                                            onChange={() =>
                                                setMode(option.value)
                                            }
                                            className="peer sr-only"
                                        />
                                        <span
                                            className={cn(
                                                'flex h-full min-h-11 items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600',
                                                mode === option.value
                                                    ? selectionStyle
                                                    : 'hover:bg-muted/50',
                                            )}
                                        >
                                            <option.icon
                                                aria-hidden="true"
                                                className={cn(
                                                    'size-4 shrink-0',
                                                    option.accent,
                                                )}
                                            />
                                            {option.label}
                                        </span>
                                    </label>
                                ))}
                            </div>

                            {isTimed && (
                                <div className="mt-4 flex flex-wrap items-end gap-x-4 gap-y-2">
                                    <label className="block w-full max-w-52 space-y-1.5">
                                        <span className="block text-sm font-medium">
                                            Time limit (minutes)
                                        </span>
                                        <Input
                                            name="duration_minutes"
                                            type="number"
                                            inputMode="numeric"
                                            min={1}
                                            max={maxDuration}
                                            step={1}
                                            value={duration}
                                            onChange={(event) =>
                                                setCustomDuration(
                                                    event.target.value,
                                                )
                                            }
                                            aria-invalid={
                                                duration !== '' && !hasValidTime
                                            }
                                            required
                                            className="h-11"
                                        />
                                    </label>
                                    {customDuration !== null && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setCustomDuration(null)
                                            }
                                            className={cn(
                                                'min-h-11 rounded-md text-sm font-medium text-blue-800 hover:underline dark:text-blue-200',
                                                focusStyle,
                                            )}
                                        >
                                            Use suggested time
                                        </button>
                                    )}
                                </div>
                            )}
                        </fieldset>
                    </section>
                </div>

                <aside
                    aria-labelledby="setup-summary"
                    className="min-w-0 overflow-hidden rounded-2xl border bg-card shadow-sm lg:sticky lg:top-4"
                >
                    <header className="bg-brand-700 px-4 py-4 text-white sm:px-6">
                        <h2
                            id="setup-summary"
                            className="text-lg font-semibold"
                        >
                            Test summary
                        </h2>
                        <p className="mt-1 break-words text-sm leading-relaxed text-blue-100">
                            <bdi>{selection.curriculum.name}</bdi> ·{' '}
                            <bdi>{selection.class.name}</bdi> ·{' '}
                            <bdi>{selection.subject.name}</bdi>
                        </p>
                    </header>
                    <dl className="divide-y px-4 sm:px-6">
                        {studentName.trim() && (
                            <div className="flex items-start justify-between gap-3 py-3 text-sm">
                                <dt className="shrink-0 text-muted-foreground">
                                    Student
                                </dt>
                                <dd
                                    dir="auto"
                                    className="min-w-0 break-words text-right font-semibold"
                                >
                                    {studentName.trim()}
                                </dd>
                            </div>
                        )}
                        {summary.map(([label, value]) => (
                            <div
                                key={label}
                                className="flex items-start justify-between gap-3 py-3 text-sm"
                            >
                                <dt className="shrink-0 text-muted-foreground">
                                    {label}
                                </dt>
                                <dd className="min-w-0 break-words text-right font-semibold tabular-nums">
                                    {value}
                                </dd>
                            </div>
                        ))}
                    </dl>
                    <StartTest />
                </aside>
            </Form>
        </div>
    );
}

function StartTest() {
    const form = useFormContext();
    const errors = Object.values(form?.errors ?? {});

    return (
        <div className="space-y-3 border-t px-4 py-4 sm:px-6">
            {errors.length > 0 && (
                <ul role="alert" className="space-y-1 text-sm text-destructive">
                    {errors.map((error, index) => (
                        <li key={index}>{error}</li>
                    ))}
                </ul>
            )}
            <Button
                type="submit"
                disabled={form?.processing}
                className="min-h-11 w-full bg-brand-700 text-white hover:bg-brand-800"
            >
                {form?.processing ? 'Starting…' : 'Start test'}
                <ArrowRightIcon aria-hidden="true" />
            </Button>
        </div>
    );
}
