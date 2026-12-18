import { Head, Link, useForm } from '@inertiajs/react';
import {
    ArrowLeftIcon,
    BookOpenIcon,
    Building2Icon,
    CheckIcon,
    ClipboardCheckIcon,
    Clock3Icon,
    GraduationCapIcon,
    LayersIcon,
    ListChecksIcon,
    LockKeyholeIcon,
    MedalIcon,
    SendIcon,
    SparklesIcon,
    UsersRoundIcon,
    UserRoundIcon,
    LibraryBigIcon,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import InputError from '@/components/input-error';
import { MockTestSelect } from '@/components/mock-test-select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface Scope {
    pattern_id: number;
    pattern: string;
    class_id: number;
    class_name: string;
    subject_id: number;
    subject: string;
}

interface Chapter {
    id: number;
    name: string;
    name_ur: string | null;
    count: number;
}
interface Props {
    portal: 'school' | 'parent';
    portal_url: string;
    chapters_url: string;
    store_url: string;
    token: string;
    max_duration_minutes: number;
    scopes: Scope[];
    sections: { class_id: number; section: string; total: number }[];
    students: { id: number; name: string; class_id: number }[];
    child_id: number | null;
}

function Field({
    id,
    label,
    icon: Icon,
    color,
    children,
    error,
    hint,
}: {
    id: string;
    label: string;
    icon: LucideIcon;
    color: string;
    children: ReactNode;
    error?: string;
    hint?: string;
}) {
    return (
        <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1">
                <Label
                    htmlFor={id}
                    className="flex items-center gap-2 font-semibold"
                >
                    <Icon className={cn('size-4', color)} aria-hidden />
                    {label}
                </Label>
                {hint && (
                    <span className="text-xs text-muted-foreground">
                        {hint}
                    </span>
                )}
            </div>
            {children}
            <InputError message={error} role="alert" />
        </div>
    );
}

function choices(
    rows: Scope[],
    id: 'pattern_id' | 'class_id',
    name: 'pattern' | 'class_name',
) {
    return Array.from(
        new Map(rows.map((s) => [String(s[id]), s[name]])),
        ([value, label]) => ({ value, label }),
    );
}

export default function CreateTest({
    portal,
    portal_url,
    chapters_url,
    store_url,
    token,
    max_duration_minutes,
    scopes,
    sections,
    students,
    child_id,
}: Props) {
    const parent = portal === 'parent';
    const initial =
        students.find((s) => s.id === child_id) ??
        (students.length === 1 ? students[0] : null);
    const form = useForm({
        token,
        student_id: initial ? String(initial.id) : '',
        board: '',
        class_id: initial ? String(initial.class_id) : '',
        subject: '',
        chapter: '',
        section: '',
        question_count: '',
        total_marks: '',
        duration_minutes: '',
    });
    const { data, errors } = form;
    const child = students.find((s) => String(s.id) === data.student_id);
    const boards = parent
        ? scopes.filter((s) => s.class_id === child?.class_id)
        : scopes;
    const boardScopes = scopes.filter(
        (s) => String(s.pattern_id) === data.board,
    );
    const subjects = boardScopes.filter(
        (s) => String(s.class_id) === data.class_id,
    );
    const className = scopes.find(
        (s) => String(s.class_id) === data.class_id,
    )?.class_name;
    const classSections = sections.filter(
        (s) => String(s.class_id) === data.class_id,
    );
    const selected = classSections.filter(
        (s) => !data.section || s.section === data.section,
    );
    const count = parent
        ? Number(!!child)
        : selected.reduce((sum, s) => sum + Number(s.total), 0);
    const [customMarks, setCustomMarks] = useState(false);
    const [chapters, setChapters] = useState<Chapter[] | null>(null);
    const [failed, setFailed] = useState(false);
    const [retry, setRetry] = useState(0);
    const chapter = chapters?.find((c) => String(c.id) === data.chapter);
    const unavailable = !scopes.length || (parent && !students.length);
    const valid =
        chapter &&
        count > 0 &&
        Number(data.question_count) > 0 &&
        Number(data.question_count) <= chapter.count &&
        Number(data.total_marks) > 0 &&
        (!data.duration_minutes ||
            (Number.isInteger(Number(data.duration_minutes)) &&
                Number(data.duration_minutes) > 0 &&
                Number(data.duration_minutes) <= max_duration_minutes));
    const selectClass = 'data-[size=default]:h-11';
    const inputClass =
        'h-11 rounded-xl border-slate-200 shadow-sm dark:border-slate-700';
    const reset = { chapter: '', question_count: '', total_marks: '' };

    useEffect(() => {
        if (!data.subject) {
            return;
        }

        const controller = new AbortController();
        const url = new URL(chapters_url, window.location.origin);
        url.searchParams.set('board', data.board);
        url.searchParams.set('class_id', data.class_id);
        url.searchParams.set('subject', data.subject);
        fetch(url, {
            signal: controller.signal,
            headers: { Accept: 'application/json' },
        })
            .then((response) => {
                if (!response.ok) {
                    throw new Error();
                }

                return response.json();
            })
            .then((rows) => {
                if (!controller.signal.aborted) {
                    setChapters(rows);
                }
            })
            .catch(() => {
                if (!controller.signal.aborted) {
                    setFailed(true);
                }
            });

        return () => controller.abort();
    }, [chapters_url, data.board, data.class_id, data.subject, retry]);

    function changeScope(values: Partial<typeof data>) {
        form.clearErrors();
        setCustomMarks(false);
        setChapters(null);
        setFailed(false);
        form.setData({ ...data, ...reset, subject: '', ...values });
    }

    const audience = parent
        ? child
            ? 'Assign to ' + child.name
            : 'Select a child to assign this test.'
        : !data.class_id
          ? 'Choose a class to see how many students will receive this test.'
          : !count
            ? 'No active students in this class.'
            : count +
              ' ' +
              (count === 1 ? 'student' : 'students') +
              (data.section
                  ? ' in section ' + data.section
                  : ' across ' +
                    selected.length +
                    ' ' +
                    (selected.length === 1 ? 'section' : 'sections'));

    return (
        <main className="mx-auto max-w-4xl space-y-4 pb-8">
            <Head title="Create test" />
            <Link
                href={portal_url}
                className="inline-flex items-center gap-2 text-sm font-medium text-brand-700 hover:underline dark:text-sky-300"
            >
                <ArrowLeftIcon className="size-4" />
                Back to {parent ? 'Parent' : 'School'} Portal
            </Link>
            <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <header
                    className={cn(
                        'relative isolate flex items-center justify-between overflow-hidden px-6 py-5 text-white sm:px-8',
                        parent ? 'bg-emerald-700' : 'bg-brand-700',
                    )}
                >
                    <div className="absolute -right-10 -z-10 size-72 rounded-full border-[36px] border-white/10 bg-white/10" />
                    <div>
                        <p className="mb-1 flex items-center gap-2 text-xs font-semibold text-white/90">
                            <GraduationCapIcon className="size-4" />
                            {parent ? 'Parent' : 'School'} Portal
                        </p>
                        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                            Create test
                        </h1>
                    </div>
                    <div
                        className="relative mr-3 rotate-6 rounded-2xl bg-amber-300 p-3 text-brand-950 shadow-md"
                        aria-hidden
                    >
                        <ClipboardCheckIcon className="size-8" />
                        <SparklesIcon className="absolute -left-8 -top-1 size-5 text-amber-200" />
                        <CheckIcon className="absolute -bottom-1 -right-2 size-6 rounded-full bg-white p-1 text-emerald-700" />
                    </div>
                </header>
                {unavailable ? (
                    <div className="space-y-4 p-8 text-center">
                        <p>
                            {!scopes.length
                                ? 'No classes are available for your account.'
                                : 'Add an active child with an available class to create a test.'}
                        </p>
                        <Button asChild>
                            <Link href={portal_url}>Return to portal</Link>
                        </Button>
                    </div>
                ) : (
                    <form
                        className="space-y-6 p-5 sm:p-8"
                        onSubmit={(event) => {
                            event.preventDefault();

                            if (valid && !form.processing) {
                                form.post(store_url, {
                                    preserveScroll: 'errors',
                                });
                            }
                        }}
                    >
                        {parent && (
                            <Field
                                id="child"
                                label="Child"
                                icon={UserRoundIcon}
                                color="text-emerald-600"
                                error={errors.student_id}
                            >
                                <MockTestSelect
                                    id="child"
                                    label="Child"
                                    className={selectClass}
                                    placeholder="Choose a child"
                                    value={data.student_id}
                                    options={students.map((s) => ({
                                        value: String(s.id),
                                        label:
                                            s.name +
                                            ' · ' +
                                            scopes.find(
                                                (row) =>
                                                    row.class_id === s.class_id,
                                            )?.class_name,
                                    }))}
                                    onChange={(student_id) =>
                                        changeScope({
                                            student_id,
                                            board: '',
                                            class_id: String(
                                                students.find(
                                                    (s) =>
                                                        String(s.id) ===
                                                        student_id,
                                                )?.class_id ?? '',
                                            ),
                                        })
                                    }
                                    required
                                />
                            </Field>
                        )}
                        <div className="grid gap-5 sm:grid-cols-3">
                            <Field
                                id="board"
                                label="Board"
                                icon={Building2Icon}
                                color="text-brand-600"
                                error={errors.board}
                            >
                                <MockTestSelect
                                    id="board"
                                    label="Board"
                                    placeholder="Select board"
                                    className={selectClass}
                                    value={data.board}
                                    required
                                    disabled={parent && !child}
                                    options={choices(
                                        boards,
                                        'pattern_id',
                                        'pattern',
                                    )}
                                    onChange={(board) =>
                                        changeScope({
                                            board,
                                            class_id: parent
                                                ? data.class_id
                                                : '',
                                            section: '',
                                        })
                                    }
                                />
                            </Field>
                            <Field
                                id="class"
                                label="Class"
                                icon={GraduationCapIcon}
                                color="text-violet-600"
                                error={errors.class_id}
                            >
                                {parent ? (
                                    <div className="relative">
                                        <Input
                                            id="class"
                                            readOnly
                                            value={className ?? ''}
                                            placeholder="Child’s class"
                                            className={cn(
                                                inputClass,
                                                'bg-muted pr-10',
                                            )}
                                        />
                                        <LockKeyholeIcon className="absolute right-3 top-3.5 size-4 text-muted-foreground" />
                                    </div>
                                ) : (
                                    <MockTestSelect
                                        id="class"
                                        label="Class"
                                        placeholder="Select class"
                                        className={selectClass}
                                        value={data.class_id}
                                        required
                                        disabled={!data.board}
                                        options={choices(
                                            boardScopes,
                                            'class_id',
                                            'class_name',
                                        )}
                                        onChange={(class_id) =>
                                            changeScope({
                                                class_id,
                                                section: '',
                                            })
                                        }
                                    />
                                )}
                            </Field>
                            <Field
                                id="subject"
                                label="Subject"
                                icon={LibraryBigIcon}
                                color="text-rose-500"
                                error={errors.subject}
                            >
                                <MockTestSelect
                                    id="subject"
                                    label="Subject"
                                    className={selectClass}
                                    placeholder="Select subject"
                                    value={data.subject}
                                    required
                                    disabled={!subjects.length}
                                    options={subjects.map((s) => ({
                                        value: String(s.subject_id),
                                        label: s.subject,
                                    }))}
                                    onChange={(subject) =>
                                        changeScope({ subject })
                                    }
                                />
                            </Field>
                        </div>
                        <div
                            className={cn(
                                'grid gap-5',
                                !parent &&
                                    'sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]',
                            )}
                        >
                            <Field
                                id="chapter"
                                label="Chapter"
                                icon={BookOpenIcon}
                                color="text-emerald-600"
                                error={errors.chapter}
                            >
                                <MockTestSelect
                                    id="chapter"
                                    label="Chapter"
                                    className={selectClass}
                                    value={data.chapter}
                                    required
                                    disabled={!chapters?.length}
                                    placeholder={
                                        failed
                                            ? 'Unable to load chapters'
                                            : !data.subject
                                              ? 'Select chapter'
                                              : !chapters
                                                ? 'Loading chapters…'
                                                : chapters.length
                                                  ? 'Select chapter'
                                                  : 'No chapters with questions'
                                    }
                                    options={(chapters ?? []).map((c) => ({
                                        value: String(c.id),
                                        label: c.name,
                                        urdu: c.name_ur,
                                    }))}
                                    onChange={(value) => {
                                        const n = String(
                                            Math.min(
                                                10,
                                                chapters?.find(
                                                    (c) =>
                                                        String(c.id) === value,
                                                )?.count ?? 0,
                                            ),
                                        );
                                        setCustomMarks(false);
                                        form.clearErrors();
                                        form.setData({
                                            ...data,
                                            chapter: value,
                                            question_count: n,
                                            total_marks: n,
                                        });
                                    }}
                                />
                                {failed && (
                                    <Button
                                        type="button"
                                        variant="link"
                                        onClick={() => {
                                            setFailed(false);
                                            setRetry((r) => r + 1);
                                        }}
                                    >
                                        Retry
                                    </Button>
                                )}
                            </Field>
                            {!parent && (
                                <Field
                                    id="section"
                                    label="Section"
                                    icon={LayersIcon}
                                    color="text-orange-500"
                                    hint="Optional"
                                    error={errors.section}
                                >
                                    <MockTestSelect
                                        id="section"
                                        label="Section"
                                        className={selectClass}
                                        value={data.section}
                                        disabled={!classSections.length}
                                        options={[
                                            {
                                                value: '',
                                                label: 'All sections',
                                            },
                                            ...classSections
                                                .filter((s) => s.section)
                                                .map((s) => ({
                                                    value: s.section,
                                                    label: s.section,
                                                })),
                                        ]}
                                        onChange={(value) => {
                                            form.clearErrors('section');
                                            form.setData('section', value);
                                        }}
                                    />
                                </Field>
                            )}
                        </div>
                        <div className="grid gap-5 sm:grid-cols-3">
                            <Field
                                id="questions"
                                label="Number of questions"
                                icon={ListChecksIcon}
                                color="text-sky-600"
                                hint={
                                    chapter
                                        ? chapter.count + ' available'
                                        : undefined
                                }
                                error={errors.question_count}
                            >
                                <Input
                                    id="questions"
                                    className={inputClass}
                                    type="number"
                                    min={1}
                                    max={chapter?.count}
                                    required
                                    disabled={!chapter}
                                    value={data.question_count}
                                    placeholder="0"
                                    onChange={(e) => {
                                        form.clearErrors('question_count');
                                        form.setData({
                                            ...data,
                                            question_count: e.target.value,
                                            ...(!customMarks && {
                                                total_marks: e.target.value,
                                            }),
                                        });
                                    }}
                                />
                            </Field>
                            <Field
                                id="marks"
                                label="Total marks"
                                icon={MedalIcon}
                                color="text-amber-500"
                                error={errors.total_marks}
                            >
                                <Input
                                    id="marks"
                                    className={inputClass}
                                    type="number"
                                    min={1}
                                    max={2147483647}
                                    required
                                    disabled={!chapter}
                                    value={data.total_marks}
                                    placeholder="0"
                                    onChange={(e) => {
                                        setCustomMarks(true);
                                        form.clearErrors('total_marks');
                                        form.setData(
                                            'total_marks',
                                            e.target.value,
                                        );
                                    }}
                                />
                            </Field>
                            <Field
                                id="duration"
                                label="Time limit (minutes)"
                                icon={Clock3Icon}
                                color="text-violet-600"
                                hint="Optional"
                                error={errors.duration_minutes}
                            >
                                <Input
                                    id="duration"
                                    className={inputClass}
                                    type="number"
                                    min={1}
                                    max={max_duration_minutes}
                                    placeholder="Untimed"
                                    value={data.duration_minutes}
                                    onChange={(e) => {
                                        form.clearErrors('duration_minutes');
                                        form.setData(
                                            'duration_minutes',
                                            e.target.value,
                                        );
                                    }}
                                />
                            </Field>
                        </div>
                        <div
                            role="status"
                            className={cn(
                                'flex items-center gap-3 rounded-2xl p-3 text-sm font-semibold',
                                parent
                                    ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100'
                                    : 'bg-brand-50 text-brand-900 dark:bg-brand-950 dark:text-sky-100',
                            )}
                        >
                            <span
                                className={cn(
                                    'rounded-xl p-2.5 text-white',
                                    parent ? 'bg-emerald-600' : 'bg-brand-600',
                                )}
                            >
                                <UsersRoundIcon className="size-5" />
                            </span>
                            <span className="min-w-0 break-words">
                                {audience}
                                {data.duration_minutes &&
                                    ' · ' +
                                        data.duration_minutes +
                                        ' min per student'}
                            </span>
                        </div>
                        <div className="flex flex-wrap justify-end gap-3">
                            <Button
                                asChild
                                variant="outline"
                                className="h-11 rounded-xl px-5"
                            >
                                <Link href={portal_url}>Cancel</Link>
                            </Button>
                            <Button
                                type="submit"
                                disabled={!valid || form.processing}
                                className={cn(
                                    'h-11 rounded-xl px-5 font-semibold text-white',
                                    parent
                                        ? 'bg-emerald-700 hover:bg-emerald-800'
                                        : 'bg-brand-600 hover:bg-brand-700',
                                )}
                            >
                                <SendIcon />
                                {form.processing
                                    ? 'Assigning…'
                                    : 'Create & Assign'}
                            </Button>
                        </div>
                    </form>
                )}
            </section>
        </main>
    );
}
