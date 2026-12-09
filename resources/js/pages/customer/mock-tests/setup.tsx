import { Head, Link } from '@inertiajs/react';
import {
    ArrowLeftIcon,
    BookOpenIcon,
    LayersIcon,
    TimerIcon,
    UserRoundIcon,
} from 'lucide-react';
import { useState } from 'react';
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

const urduFontClass = "[font-family:'Jameel_Noori_Nastaleeq',serif]";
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
    selection: Record<'curriculum' | 'class' | 'subject', { name: string }>;
    chapter: {
        name: string;
        name_ur: string | null;
        number: number | null;
        question_count: number;
    };
    source_options: QuestionSource[];
    chapters_url: string;
}

export default function MockTestSetup({
    selection,
    chapter,
    source_options: sources,
    chapters_url: chaptersUrl,
}: SetupProps) {
    const [studentName, setStudentName] = useState('');
    const [source, setSource] = useState('');
    const [mode, setMode] = useState<(typeof modes)[number]['value']>('timed');
    const [questionValue, setQuestionValue] = useState(
        String(Math.min(10, chapter.question_count)),
    );
    const [customDuration, setCustomDuration] = useState<string | null>(null);

    const selectedSource = sources.find((option) => option.value === source);
    const available = selectedSource?.question_count ?? chapter.question_count;
    const presets = [5, 10, 15, 20].filter((count) => count < available);
    const questionCount = Number(questionValue);
    const hasValidCount =
        Number.isSafeInteger(questionCount) &&
        questionCount >= 1 &&
        questionCount <= available;
    const isTimed = mode === 'timed';
    const duration = customDuration ?? (hasValidCount ? questionValue : '');
    const minutes = Number(duration);
    const hasValidTime = Number.isSafeInteger(minutes) && minutes >= 1;
    const titleIsUrdu = /\p{Script=Arabic}/u.test(chapter.name);

    const summary = [
        ['Question source', selectedSource?.label ?? 'All questions'],
        ['Questions', hasValidCount ? questionCount : '—'],
        ['Total marks', hasValidCount ? questionCount : '—'],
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

            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,0.46fr)] lg:gap-6">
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

                        <div className="grid items-start gap-4 sm:grid-cols-2">
                            <label className="block space-y-1.5">
                                <span className="block text-sm font-medium">
                                    Question source
                                </span>
                                <select
                                    name="question_source"
                                    value={source}
                                    onChange={(event) => {
                                        const value = event.target.value;
                                        const limit =
                                            sources.find(
                                                (option) =>
                                                    option.value === value,
                                            )?.question_count ??
                                            chapter.question_count;

                                        setSource(value);

                                        if (questionCount > limit) {
                                            setQuestionValue(String(limit));
                                        }
                                    }}
                                    className={cn(
                                        'h-11 w-full rounded-md border border-input bg-background px-3 text-sm',
                                        focusStyle,
                                    )}
                                >
                                    <option value="">
                                        All questions ({chapter.question_count})
                                    </option>
                                    {sources.map((option) => (
                                        <option
                                            key={option.value}
                                            value={option.value}
                                        >
                                            {option.label} (
                                            {option.question_count})
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label className="block space-y-1.5">
                                <span className="block text-sm font-medium">
                                    Number of questions
                                </span>
                                <Input
                                    name="question_count"
                                    type="number"
                                    inputMode="numeric"
                                    min={1}
                                    max={available}
                                    step={1}
                                    value={questionValue}
                                    onChange={(event) =>
                                        setQuestionValue(event.target.value)
                                    }
                                    aria-describedby="question-limit"
                                    aria-invalid={
                                        questionValue !== '' && !hasValidCount
                                    }
                                    required
                                    className="h-11"
                                />
                            </label>
                        </div>

                        <p
                            id="question-limit"
                            className="mt-2 text-sm text-muted-foreground"
                        >
                            {available}{' '}
                            {available === 1
                                ? 'question available'
                                : 'questions available'}{' '}
                            · 1 mark per question
                        </p>
                        <div
                            aria-label="Question count presets"
                            role="group"
                            className="mt-3 flex flex-wrap gap-2"
                        >
                            {[...presets, available].map((count) => (
                                <button
                                    key={count}
                                    type="button"
                                    aria-pressed={count === questionCount}
                                    onClick={() =>
                                        setQuestionValue(String(count))
                                    }
                                    className={cn(
                                        'min-h-11 min-w-11 rounded-lg border px-3 text-sm font-medium transition-colors',
                                        count === questionCount
                                            ? selectionStyle
                                            : 'hover:bg-muted/50',
                                        focusStyle,
                                    )}
                                >
                                    {count === available
                                        ? 'All ' + count
                                        : count}
                                </button>
                            ))}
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
                                            step={1}
                                            value={duration}
                                            onChange={(event) =>
                                                setCustomDuration(
                                                    event.target.value,
                                                )
                                            }
                                            aria-describedby="suggested-time"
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
                                    <p
                                        id="suggested-time"
                                        className="w-full text-sm text-muted-foreground"
                                    >
                                        Suggested time is one minute per
                                        question.
                                    </p>
                                </div>
                            )}
                        </fieldset>
                    </section>
                </div>

                <aside
                    aria-labelledby="setup-summary"
                    className="min-w-0 overflow-hidden rounded-2xl border bg-card shadow-sm lg:sticky lg:top-4"
                >
                    <div className="border-b bg-blue-50/70 p-4 dark:bg-blue-400/10 sm:p-6">
                        <h2
                            id="setup-summary"
                            className="text-lg font-semibold"
                        >
                            Test summary
                        </h2>
                        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                            <bdi>{selection.curriculum.name}</bdi> ·{' '}
                            <bdi>{selection.class.name}</bdi> ·{' '}
                            <bdi>{selection.subject.name}</bdi>
                        </p>
                        {chapter.number !== null && (
                            <p className="mt-2 text-xs font-medium text-blue-800 dark:text-blue-200">
                                Chapter {chapter.number}
                            </p>
                        )}
                        <p
                            dir="auto"
                            lang={titleIsUrdu ? 'ur' : undefined}
                            className={cn(
                                'mt-1 break-words text-left',
                                titleIsUrdu
                                    ? 'text-xl/8'
                                    : 'text-base font-semibold',
                                titleIsUrdu && urduFontClass,
                            )}
                        >
                            {chapter.name}
                        </p>
                        {chapter.name_ur &&
                            chapter.name_ur !== chapter.name && (
                                <p
                                    dir="rtl"
                                    lang="ur"
                                    className={cn(
                                        'mt-1 break-words text-left text-lg/7 text-muted-foreground',
                                        urduFontClass,
                                    )}
                                >
                                    {chapter.name_ur}
                                </p>
                            )}
                    </div>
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
                </aside>
            </div>
        </div>
    );
}
