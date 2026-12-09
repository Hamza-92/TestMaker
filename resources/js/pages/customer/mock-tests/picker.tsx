import { Head, Link } from '@inertiajs/react';
import {
    ArrowLeftIcon,
    ArrowRightIcon,
    BookOpenIcon,
    CheckIcon,
    ClipboardListIcon,
    GraduationCapIcon,
    LayersIcon,
    LibraryBigIcon,
    TargetIcon,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { iconCardStyle } from '@/lib/icon-appearance';
import { cn } from '@/lib/utils';

const steps = [
    { key: 'curriculum', label: 'Curriculum', icon: LibraryBigIcon },
    { key: 'class', label: 'Class', icon: GraduationCapIcon },
    { key: 'subject', label: 'Subject', icon: BookOpenIcon },
    { key: 'chapter', label: 'Chapter', icon: LayersIcon },
] as const;

type Stage = (typeof steps)[number]['key'];
type Selection = Partial<Record<Stage, { id: number; name: string }>>;

interface Option {
    id: number;
    name: string;
    name_ur: string | null;
    number?: number | null;
    group?: string | null;
    question_count?: number;
}

const descriptions: Record<Stage, string> = {
    curriculum: 'Choose the curriculum you want to practise.',
    class: 'Choose your class to find the subjects available to you.',
    subject: 'Choose a subject to see its chapters.',
    chapter: 'Choose a chapter with questions available for a mock test.',
};

const accents = [
    {
        color: '#0284c7',
        surface: 'from-sky-50 dark:from-sky-950/50',
        icon: 'bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-200',
    },
    {
        color: '#7c3aed',
        surface: 'from-violet-50 dark:from-violet-950/45',
        icon: 'bg-violet-100 text-violet-800 dark:bg-violet-400/15 dark:text-violet-200',
    },
    {
        color: '#059669',
        surface: 'from-emerald-50 dark:from-emerald-950/45',
        icon: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200',
    },
    {
        color: '#d97706',
        surface: 'from-amber-50 dark:from-amber-950/45',
        icon: 'bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200',
    },
    {
        color: '#e11d48',
        surface: 'from-rose-50 dark:from-rose-950/45',
        icon: 'bg-rose-100 text-rose-800 dark:bg-rose-400/15 dark:text-rose-200',
    },
];

function pickerHref(selection: Selection, stage: Stage, id?: number) {
    const params = new URLSearchParams();

    for (const step of steps) {
        if (step.key === stage) {
            if (id !== undefined) {
                params.set(stage, String(id));
            }

            break;
        }

        const selected = selection[step.key];

        if (selected) {
            params.set(step.key, String(selected.id));
        }
    }

    const query = params.toString();

    return query ? `/mock-tests?${query}` : '/mock-tests';
}

export default function MockTestPicker({
    stage,
    selection,
    options,
}: {
    stage: Stage;
    selection: Selection;
    options: Option[];
}) {
    const stepIndex = steps.findIndex((step) => step.key === stage);
    const { label, icon: StageIcon } = steps[stepIndex];
    const isHome = stage === 'curriculum';
    const PickerHeading = isHome ? 'h2' : 'h1';
    const previousStep = steps[stepIndex - 1];
    const selectedChapter = selection.chapter;
    const heading = useRef<HTMLHeadingElement>(null);
    const previousStage = useRef(stage);

    useEffect(() => {
        if (previousStage.current !== stage) {
            heading.current?.focus({ preventScroll: true });
            previousStage.current = stage;
        }
    }, [stage]);

    return (
        <div className="mx-auto max-w-6xl space-y-5 pb-8 sm:space-y-7">
            <Head title={`Mock Tests · ${label}`} />

            {isHome && (
                <header className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-brand-950 via-brand-900 to-blue-700 px-6 py-7 text-white shadow-sm sm:px-9 sm:py-9">
                    <div
                        aria-hidden="true"
                        className="absolute inset-y-0 right-0 -z-10 w-1/2 opacity-30 [background-image:radial-gradient(circle,white_1px,transparent_1px)] [background-size:16px_16px] [mask-image:linear-gradient(to_left,black,transparent)]"
                    />
                    <div
                        aria-hidden="true"
                        className="absolute right-12 top-1/2 hidden -translate-y-1/2 rotate-12 rounded-3xl border border-white/25 bg-white/10 p-5 shadow-xl backdrop-blur-sm sm:block lg:right-20"
                    >
                        <TargetIcon className="size-12 text-sky-100 lg:size-16" />
                    </div>
                    <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                        Mock Tests
                    </h1>
                    <p className="mt-2 max-w-sm text-sm leading-relaxed text-blue-100 sm:text-base">
                        Find a chapter to practise from your curriculum.
                    </p>
                </header>
            )}

            <nav aria-label="Mock test setup">
                <ol className="grid grid-cols-2 gap-2 rounded-2xl border bg-card p-2 sm:grid-cols-4">
                    {steps.map(({ key, label, icon: Icon }, index) => {
                        const current = key === stage;
                        const selected = selection[key];
                        const completed = index < stepIndex;
                        const className = cn(
                            'flex min-h-12 min-w-0 items-center gap-2 rounded-xl px-2.5 py-2 text-sm sm:px-3',
                            current &&
                                'bg-blue-50 text-blue-900 dark:bg-blue-400/15 dark:text-blue-100',
                            completed &&
                                'text-foreground transition-colors hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600',
                            !current && !completed && 'text-muted-foreground',
                        );
                        const content = (
                            <>
                                {completed ? (
                                    <CheckIcon
                                        aria-hidden="true"
                                        className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                                    />
                                ) : (
                                    <Icon
                                        aria-hidden="true"
                                        className="size-4 shrink-0"
                                    />
                                )}
                                <span className="min-w-0">
                                    <span className="block font-semibold">
                                        {label}
                                    </span>
                                    {selected && (
                                        <span
                                            dir="auto"
                                            className="block truncate text-xs"
                                            title={selected.name}
                                        >
                                            {selected.name}
                                        </span>
                                    )}
                                </span>
                            </>
                        );

                        return (
                            <li
                                key={key}
                                className="min-w-0"
                                aria-current={current ? 'step' : undefined}
                            >
                                {completed ? (
                                    <Link
                                        href={pickerHref(selection, key)}
                                        className={className}
                                    >
                                        {content}
                                    </Link>
                                ) : (
                                    <span className={className}>{content}</span>
                                )}
                            </li>
                        );
                    })}
                </ol>
            </nav>

            <section aria-labelledby="picker-heading" className="space-y-4">
                {previousStep && (
                    <Link
                        href={pickerHref(selection, previousStep.key)}
                        className="inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-blue-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-blue-200"
                    >
                        <ArrowLeftIcon aria-hidden="true" className="size-4" />
                        Change {previousStep.label.toLowerCase()}
                    </Link>
                )}
                <div>
                    <PickerHeading
                        id="picker-heading"
                        ref={heading}
                        tabIndex={-1}
                        className="text-2xl font-semibold tracking-tight focus:outline-none"
                    >
                        Choose a {label.toLowerCase()}
                    </PickerHeading>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {descriptions[stage]}
                    </p>
                </div>

                {options.length === 0 ? (
                    <div className="rounded-2xl border border-dashed bg-card p-6 text-sm text-muted-foreground">
                        {isHome
                            ? 'No curricula are available for this account.'
                            : `No ${label.toLowerCase()} options are available for this selection.`}
                    </div>
                ) : (
                    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {options.map((option, index) => {
                            const selected = selectedChapter?.id === option.id;
                            const count = option.question_count;
                            const accent = accents[index % accents.length];
                            const content = (
                                <>
                                    <div className="flex items-start justify-between gap-3">
                                        <span
                                            className={cn(
                                                'flex size-11 shrink-0 items-center justify-center rounded-xl',
                                                accent.icon,
                                            )}
                                        >
                                            <StageIcon
                                                aria-hidden="true"
                                                className="size-5"
                                            />
                                        </span>
                                        {selected ? (
                                            <CheckIcon
                                                aria-hidden="true"
                                                className="size-5 shrink-0 text-blue-700 dark:text-blue-200"
                                            />
                                        ) : count !== 0 ? (
                                            <ArrowRightIcon
                                                aria-hidden="true"
                                                className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                                            />
                                        ) : null}
                                    </div>
                                    <div className="min-w-0 space-y-1">
                                        {(option.number != null ||
                                            option.group) && (
                                            <p className="text-xs font-medium text-muted-foreground">
                                                {[
                                                    option.number != null
                                                        ? `Chapter ${option.number}`
                                                        : null,
                                                    option.group,
                                                ]
                                                    .filter(Boolean)
                                                    .join(' · ')}
                                            </p>
                                        )}
                                        <h3
                                            dir="auto"
                                            className="break-words text-start text-base font-semibold leading-snug"
                                        >
                                            {option.name}
                                        </h3>
                                        {stage === 'chapter' &&
                                            option.name_ur &&
                                            option.name_ur !== option.name && (
                                                <p
                                                    dir="rtl"
                                                    lang="ur"
                                                    className="break-words text-right text-sm leading-relaxed text-muted-foreground [font-family:'Noto_Naskh_Arabic',serif]"
                                                >
                                                    {option.name_ur}
                                                </p>
                                            )}
                                    </div>
                                    {count !== undefined && (
                                        <span className="w-fit rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
                                            {count === 0
                                                ? 'No questions available'
                                                : `${count} ${count === 1 ? 'question' : 'questions'} available`}
                                        </span>
                                    )}
                                </>
                            );
                            const className = cn(
                                'group flex h-full flex-col gap-3 rounded-2xl border bg-card bg-gradient-to-br to-transparent p-4 shadow-sm sm:p-5',
                                accent.surface,
                                selected &&
                                    'border-blue-600 dark:border-blue-400',
                            );

                            return (
                                <li key={option.id} className="min-w-0">
                                    {count === 0 ? (
                                        <div className={className}>
                                            {content}
                                        </div>
                                    ) : (
                                        <Link
                                            href={pickerHref(
                                                selection,
                                                stage,
                                                option.id,
                                            )}
                                            preserveScroll={stage === 'chapter'}
                                            aria-current={
                                                selected ? 'true' : undefined
                                            }
                                            style={iconCardStyle(accent.color)}
                                            className={cn(
                                                className,
                                                'tm-icon-card tm-lift focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600',
                                            )}
                                        >
                                            {content}
                                        </Link>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>

            <div role="status" aria-atomic="true">
                {selectedChapter && (
                    <div className="flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-blue-950 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-100">
                        <ClipboardListIcon
                            aria-hidden="true"
                            className="size-5 shrink-0"
                        />
                        <div className="min-w-0 text-sm">
                            <p className="font-semibold">Chapter selected</p>
                            <p dir="auto" className="break-words text-start">
                                {selectedChapter.name}
                            </p>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
