import { Head, Link, router } from '@inertiajs/react';
import {
    ArrowLeftIcon,
    ArrowRightIcon,
    ChartColumnIcon,
    CheckCircle2Icon,
    ClipboardListIcon,
    Clock3Icon,
    CopyIcon,
    EllipsisIcon,
    ExternalLinkIcon,
    FileUpIcon,
    GraduationCapIcon,
    KeyRoundIcon,
    MessageCircleIcon,
    PencilIcon,
    PlusIcon,
    SearchIcon,
    Trash2Icon,
    UserPlusIcon,
    UsersRoundIcon,
    UserRoundCheckIcon,
    UserRoundXIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { MockTestSelect } from '@/components/mock-test-select';
import { Modal } from '@/components/tm/modal';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { ResetPassword, StudentForm, StudentImport } from './students';
import type { Student, SchoolClass } from './students';

interface Page<T> {
    data: T[];
    total: number;
    current_page: number;
    prev_page_url: string | null;
    next_page_url: string | null;
}

interface Attempt {
    url: string;
    student: string;
    subject: string;
    class: string;
    chapter: string | number;
    date: string;
    score: number | null;
    total: number;
    expired: boolean;
}

type Tab = 'students' | 'tests' | 'pending' | 'results';
type Editor =
    | { action: 'add' }
    | {
          action: 'edit' | 'password' | 'status' | 'delete';
          student: Student;
      };
type OpenEditor = (editor: Editor) => void;

export interface DashboardProps {
    view: 'portal';
    portal: 'school' | 'parent';
    portal_url: string;
    home_url: string;
    school_name: string | null;
    students_url: string | null;
    tests_url: string | null;
    child_id: number | null;
    student_count: number | null;
    stats: {
        total: number;
        pending: number;
        completed: number;
        average: number | null;
    } | null;
    tab: Tab;
    classes?: SchoolClass[];
    sections?: string[];
    filters: { q: string; class_id: number | null; section: string };
    students?: Page<Student>;
    history?: Page<Attempt>;
}

function PageLinks({ page }: { page: Page<unknown> }) {
    if (!page.prev_page_url && !page.next_page_url) {
        return null;
    }

    return (
        <nav
            aria-label="Pages"
            className="flex items-center justify-end gap-2 py-3"
        >
            {page.prev_page_url && (
                <Button variant="outline" asChild>
                    <Link preserveScroll href={page.prev_page_url}>
                        Previous
                    </Link>
                </Button>
            )}
            {page.next_page_url && (
                <Button variant="outline" asChild>
                    <Link preserveScroll href={page.next_page_url}>
                        Next
                    </Link>
                </Button>
            )}
        </nav>
    );
}

function Avatar({ student }: { student: Student }) {
    const colors = [
        'bg-violet-100 text-violet-800',
        'bg-sky-100 text-sky-800',
        'bg-amber-100 text-amber-800',
        'bg-rose-100 text-rose-800',
        'bg-teal-100 text-teal-800',
    ];

    return (
        <span
            aria-hidden="true"
            className={cn(
                'grid size-11 shrink-0 place-items-center rounded-full text-sm font-bold',
                colors[student.id % colors.length],
            )}
        >
            {student.name
                .split(/\s+/)
                .slice(0, 2)
                .map((part) => part.charAt(0))
                .join('')
                .toUpperCase()}
        </span>
    );
}

function StudentMenu({
    student,
    open,
    portal,
    studentsUrl,
}: {
    student: Student;
    open: OpenEditor;
    portal: DashboardProps['portal'];
    studentsUrl: string | null;
}) {
    const [sharing, setSharing] = useState(false);

    async function shareLogin(copy = false) {
        if (!studentsUrl || sharing) {
            return;
        }

        setSharing(true);

        try {
            const response = await fetch(
                studentsUrl +
                    '/' +
                    student.id +
                    '/share-login?portal=' +
                    portal,
                {
                    method: 'POST',
                    cache: 'no-store',
                    headers: {
                        Accept: 'application/json',
                        'X-CSRF-TOKEN':
                            document.querySelector<HTMLMetaElement>(
                                'meta[name="csrf-token"]',
                            )?.content ?? '',
                    },
                },
            );

            if (response.status === 409) {
                toast.error((await response.json()).message);

                return;
            }

            if (response.status === 429) {
                toast.error('Too many requests. Try again in a minute.');

                return;
            }

            if (!response.ok) {
                toast.error(
                    'Login unavailable. Refresh the portal and try again.',
                );

                return;
            }

            const { username, password, phone } = await response.json();
            const message = [
                'TestMaker student login',
                window.location.origin + '/student/login',
                'Username: ' + username,
                'Password: ' + password,
            ].join('\n');

            if (copy) {
                await navigator.clipboard.writeText(message);
                toast.success(
                    'Login copied. Paste it into a private WhatsApp chat.',
                );

                return;
            }

            // Hand the draft to the app without putting credentials in an HTTP URL.
            const recipient = phone
                ? 'phone=' + encodeURIComponent(phone) + '&'
                : '';
            window.location.href =
                'whatsapp://send?' +
                recipient +
                'text=' +
                encodeURIComponent(message);
        } catch {
            toast.error(
                copy
                    ? 'Could not copy the login details.'
                    : 'Could not open WhatsApp. Use Copy login for WhatsApp Web in the student menu.',
            );
        } finally {
            setSharing(false);
        }
    }

    async function copyLogin() {
        try {
            await navigator.clipboard.writeText(
                window.location.origin +
                    '/student/login\nUsername: ' +
                    student.username,
            );
            toast.success('Sign-in link and username copied.');
        } catch {
            toast.error('Could not copy the login details.');
        }
    }

    return (
        <div className="flex items-center">
            {student.is_active && (
                <Button
                    size="icon"
                    variant="ghost"
                    className="shrink-0 rounded-full bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 dark:hover:bg-emerald-900"
                    aria-label={'Share login on WhatsApp for ' + student.name}
                    title={
                        student.parent_whatsapp
                            ? 'Share login on WhatsApp with ' +
                              student.parent_whatsapp
                            : 'Share login on WhatsApp'
                    }
                    disabled={sharing}
                    onClick={() => void shareLogin()}
                >
                    <MessageCircleIcon />
                </Button>
            )}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        size="icon"
                        variant="ghost"
                        className="shrink-0 rounded-full"
                        aria-label={'Manage ' + student.name}
                    >
                        <EllipsisIcon />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuItem
                        onSelect={() => open({ action: 'edit', student })}
                    >
                        <PencilIcon />
                        Edit profile
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        onSelect={() => open({ action: 'password', student })}
                    >
                        <KeyRoundIcon />
                        Change password
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => void copyLogin()}>
                        <CopyIcon />
                        Copy username and link
                    </DropdownMenuItem>
                    {student.is_active && (
                        <DropdownMenuItem
                            onSelect={() => void shareLogin(true)}
                            disabled={sharing}
                        >
                            <MessageCircleIcon />
                            Copy login for WhatsApp Web
                        </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                        onSelect={() => open({ action: 'status', student })}
                    >
                        {student.is_active ? (
                            <>
                                <UserRoundXIcon />
                                Deactivate login
                            </>
                        ) : (
                            <>
                                <UserRoundCheckIcon />
                                Activate login
                            </>
                        )}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                        variant="destructive"
                        onSelect={() => open({ action: 'delete', student })}
                    >
                        <Trash2Icon />
                        Delete student
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    );
}

function StudentEditor({
    editor,
    props,
    close,
}: {
    editor: Editor;
    props: DashboardProps;
    close: () => void;
}) {
    const [busy, setBusy] = useState(false);
    const parent = props.portal === 'parent';
    const student = editor.action === 'add' ? undefined : editor.student;
    const url = props.students_url + (student ? '/' + student.id : '');
    const query = '?portal=' + props.portal;
    const title = {
        add: parent ? 'Add child' : 'Add student',
        edit: 'Edit profile',
        password: 'Change password',
        status: student?.is_active ? 'Deactivate login' : 'Activate login',
        delete: 'Delete student',
    }[editor.action];

    function confirmAction() {
        const options = {
            preserveScroll: true,
            preserveState: 'errors' as const,
            onStart: () => setBusy(true),
            onFinish: () => setBusy(false),
            onSuccess: close,
        };

        if (editor.action === 'delete') {
            router.delete(url + query, options);
        } else if (editor.action === 'status') {
            router.put(
                url + '/status' + query,
                { is_active: !editor.student.is_active },
                options,
            );
        }
    }

    return (
        <Modal
            open
            onOpenChange={close}
            title={title}
            className={
                editor.action !== 'add' && editor.action !== 'edit'
                    ? 'max-w-md'
                    : ''
            }
        >
            {student && (
                <div className="mb-5 flex items-center gap-3">
                    <Avatar student={student} />
                    <div className="min-w-0 break-words">
                        <p className="font-semibold">{student.name}</p>
                        <p className="text-sm text-muted-foreground">
                            @{student.username}
                        </p>
                    </div>
                </div>
            )}
            {editor.action === 'status' || editor.action === 'delete' ? (
                <div className="space-y-5">
                    <p className="text-sm">
                        {editor.action === 'delete'
                            ? 'This permanently deletes the student profile and login. Past tests and results will remain in the portal.'
                            : editor.student.is_active
                              ? 'This student will lose sign-in access. Their profile and test history will be kept.'
                              : 'This student can sign in again with their existing password.'}
                    </p>
                    <div className="flex justify-end gap-2">
                        <Button
                            variant="outline"
                            onClick={close}
                            disabled={busy}
                        >
                            Cancel
                        </Button>
                        <Button
                            disabled={busy}
                            variant={
                                editor.action === 'delete' ||
                                editor.student.is_active
                                    ? 'destructive'
                                    : 'default'
                            }
                            onClick={confirmAction}
                        >
                            {title}
                        </Button>
                    </div>
                </div>
            ) : editor.action === 'password' ? (
                <ResetPassword url={url + '/password' + query} close={close} />
            ) : (
                <StudentForm
                    url={url + query}
                    parent={parent}
                    classes={props.classes ?? []}
                    student={student}
                    close={close}
                />
            )}
        </Modal>
    );
}

function Overview({ props }: { props: DashboardProps }) {
    const { stats, student_count: count, portal } = props;
    const cards = [
        ...(portal === 'school' && count !== null
            ? [
                  {
                      label: 'Students',
                      value: count,
                      icon: UsersRoundIcon,
                      color: 'bg-brand-600',
                      shadow: 'hover:shadow-brand-600/25',
                  },
              ]
            : []),
        ...(stats
            ? [
                  {
                      label: 'Total tests',
                      value: stats.total,
                      icon: ClipboardListIcon,
                      color: 'bg-violet-600',
                      shadow: 'hover:shadow-violet-600/25',
                  },
                  {
                      label: 'Pending',
                      value: stats.pending,
                      icon: Clock3Icon,
                      color: 'bg-orange-500',
                      shadow: 'hover:shadow-orange-500/25',
                  },
                  {
                      label: 'Completed',
                      value: stats.completed,
                      icon: CheckCircle2Icon,
                      color: 'bg-emerald-600',
                      shadow: 'hover:shadow-emerald-600/25',
                  },
                  ...(portal === 'parent' || count === null
                      ? [
                            {
                                label: 'Average score',
                                value:
                                    stats.average === null
                                        ? '—'
                                        : stats.average + '%',
                                icon: ChartColumnIcon,
                                color: 'bg-brand-600',
                                shadow: 'hover:shadow-brand-600/25',
                            },
                        ]
                      : []),
              ]
            : []),
    ];

    if (cards.length < 2) {
        return null;
    }

    return (
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {cards.map(({ label, value, icon: Icon, color, shadow }) => (
                <div
                    key={label}
                    className={cn(
                        'group relative isolate overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm hover:shadow-lg motion-safe:transition-[transform,box-shadow] motion-safe:duration-200 motion-safe:ease-out motion-safe:hover:-translate-y-1 dark:border-slate-800 dark:bg-slate-900 xl:px-5',
                        shadow,
                    )}
                >
                    <span
                        className={cn(
                            'absolute -right-8 -top-8 -z-10 size-28 rounded-full opacity-[0.08] group-hover:opacity-[0.15] motion-safe:transition-opacity motion-safe:duration-200',
                            color,
                        )}
                    />
                    <dt className="text-xs font-semibold text-slate-600 dark:text-slate-300 xl:text-sm">
                        {label}
                        <span
                            className={cn(
                                'absolute bottom-3 right-3 grid size-8 place-items-center rounded-xl text-white sm:bottom-auto sm:top-1/2 sm:size-10 sm:-translate-y-1/2 xl:right-5 xl:size-12 xl:rounded-2xl',
                                color,
                            )}
                        >
                            <Icon
                                aria-hidden="true"
                                className="size-5 xl:size-6"
                            />
                        </span>
                    </dt>
                    <dd className="mt-1 text-xl font-bold tracking-tight sm:text-2xl xl:text-3xl">
                        {value}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

function Family({ props, open }: { props: DashboardProps; open: OpenEditor }) {
    const { students, portal_url: url, child_id: id } = props;

    if (!students) {
        return null;
    }

    return (
        <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold tracking-tight">
                    My children{' '}
                    <span className="ml-1 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                        ({students.total})
                    </span>
                </h2>
                {id !== null && (
                    <Link
                        preserveScroll
                        className="text-sm font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
                        href={url}
                    >
                        All children
                    </Link>
                )}
            </div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-3">
                {students.data.map((student) => (
                    <div
                        key={student.id}
                        className={cn(
                            'relative rounded-2xl border bg-white shadow-sm dark:bg-slate-900',
                            student.id === id
                                ? 'border-emerald-500 ring-2 ring-emerald-500/20'
                                : 'border-slate-200 dark:border-slate-800',
                        )}
                    >
                        <Link
                            href={
                                url +
                                '?child=' +
                                student.id +
                                '&students_page=' +
                                students.current_page
                            }
                            preserveScroll
                            aria-current={
                                student.id === id ? 'true' : undefined
                            }
                            className="flex h-full items-center gap-3 rounded-2xl py-4 pl-4 pr-20 hover:bg-emerald-400/5"
                        >
                            <Avatar student={student} />
                            <div className="min-w-0 break-words">
                                <p className="font-bold">{student.name}</p>
                                <p className="text-xs font-medium text-slate-500 dark:text-slate-300">
                                    {student.school_class?.name} · @
                                    {student.username}
                                </p>
                                {!student.is_active && (
                                    <p className="mt-1 text-xs text-rose-600">
                                        Inactive
                                    </p>
                                )}
                            </div>
                        </Link>
                        <div className="absolute right-1 top-2">
                            <StudentMenu
                                student={student}
                                open={open}
                                portal={props.portal}
                                studentsUrl={props.students_url}
                            />
                        </div>
                    </div>
                ))}
                {!!props.classes?.length && (
                    <button
                        onClick={() => open({ action: 'add' })}
                        className="flex min-h-20 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                    >
                        <UserPlusIcon className="size-5" />
                        {students.total ? 'Add child' : 'Add your first child'}
                    </button>
                )}
            </div>
            <PageLinks page={students} />
        </section>
    );
}

function SchoolRoster({
    props,
    open,
}: {
    props: DashboardProps;
    open: OpenEditor;
}) {
    const { classes, sections, students, portal_url: url } = props;
    const [filters, setFilters] = useState(props.filters);
    const timer = useRef<number | undefined>(undefined);

    useEffect(() => {
        const cancel = () => window.clearTimeout(timer.current);
        const unsubscribe = router.on('start', cancel);

        return () => {
            cancel();
            unsubscribe();
        };
    }, []);

    function updateFilters(next: DashboardProps['filters'], debounce = false) {
        window.clearTimeout(timer.current);
        setFilters(next);

        function refresh() {
            router.get(
                url,
                {
                    ...(next.q.trim() && { q: next.q.trim() }),
                    ...(next.class_id && { class_id: next.class_id }),
                    ...(next.section && { section: next.section }),
                },
                {
                    only: ['students', 'filters'],
                    preserveState: true,
                    preserveScroll: true,
                    replace: true,
                    showProgress: false,
                },
            );
        }

        if (debounce) {
            timer.current = window.setTimeout(refresh, 250);
        } else {
            refresh();
        }
    }

    if (!students) {
        return null;
    }

    return (
        <>
            {props.student_count !== 0 && (
                <div
                    role="search"
                    aria-label="Filter students"
                    className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-[minmax(0,1fr)_10rem_10rem_auto] xl:grid-cols-[minmax(0,1fr)_11rem_11rem_auto]"
                >
                    <div className="relative col-span-2 lg:col-span-1">
                        <SearchIcon className="absolute left-3 top-3 size-4 text-slate-400" />
                        <Input
                            name="q"
                            aria-label="Search students"
                            type="search"
                            value={filters.q}
                            onChange={(event) =>
                                updateFilters(
                                    { ...filters, q: event.target.value },
                                    !!event.target.value,
                                )
                            }
                            maxLength={100}
                            placeholder="Search name, username or roll number"
                            className="h-10 rounded-xl pl-9"
                        />
                    </div>
                    <MockTestSelect
                        label="Class"
                        icon={GraduationCapIcon}
                        value={filters.class_id?.toString() ?? ''}
                        onChange={(value) =>
                            updateFilters({
                                ...filters,
                                class_id: value ? Number(value) : null,
                            })
                        }
                        options={[
                            { value: '', label: 'All classes' },
                            ...(classes ?? []).map((item) => ({
                                value: String(item.id),
                                label: item.name,
                            })),
                        ]}
                    />
                    <MockTestSelect
                        label="Section"
                        icon={UsersRoundIcon}
                        value={filters.section}
                        onChange={(value) =>
                            updateFilters({ ...filters, section: value })
                        }
                        options={[
                            { value: '', label: 'All sections' },
                            ...(sections ?? []).map((item) => ({
                                value: item,
                                label: item,
                            })),
                        ]}
                    />
                    {(filters.q || filters.class_id || filters.section) && (
                        <Button
                            type="button"
                            variant="ghost"
                            className="col-span-2 h-10 text-brand-700 dark:text-sky-300 lg:col-span-1"
                            onClick={() =>
                                updateFilters({
                                    q: '',
                                    class_id: null,
                                    section: '',
                                })
                            }
                        >
                            Clear
                        </Button>
                    )}
                    <span className="sr-only" role="status">
                        {students.total} matching students
                    </span>
                </div>
            )}
            {students.data.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-8 text-center">
                    <span className="mb-1 grid size-16 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                        <UsersRoundIcon className="size-8" />
                    </span>
                    <h3 className="font-bold">
                        {props.student_count
                            ? 'No matching students'
                            : 'No students yet'}
                    </h3>
                    {!props.student_count && !!classes?.length && (
                        <button
                            type="button"
                            onClick={() => open({ action: 'add' })}
                            className="text-sm font-semibold text-brand-700 hover:underline dark:text-sky-300"
                        >
                            Add your first student
                        </button>
                    )}
                </div>
            ) : (
                <>
                    <div className="hidden grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_1fr_5rem] gap-3 rounded-xl bg-slate-50 px-3 py-3 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300 lg:grid">
                        {[
                            'Student',
                            'Class',
                            'Section',
                            'Roll number',
                            'Status',
                        ].map((label) => (
                            <span key={label}>{label}</span>
                        ))}
                    </div>
                    <ul className="divide-y">
                        {students.data.map((student) => (
                            <li
                                key={student.id}
                                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-3 text-sm lg:grid-cols-[minmax(0,2fr)_1fr_1fr_1fr_1fr_5rem] lg:gap-3 lg:px-3"
                            >
                                <div className="flex min-w-0 items-center gap-3">
                                    <Avatar student={student} />
                                    <div className="min-w-0 break-words">
                                        <p className="font-semibold">
                                            {student.name}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            @{student.username}
                                        </p>
                                        <p className="mt-1 text-xs lg:hidden">
                                            {student.school_class?.name} ·{' '}
                                            {student.section} · Roll{' '}
                                            {student.roll_number}
                                        </p>
                                    </div>
                                </div>
                                {[
                                    student.school_class?.name,
                                    student.section,
                                    student.roll_number,
                                ].map((value, i) => (
                                    <span
                                        key={i}
                                        className="hidden break-words lg:block"
                                    >
                                        {value ?? '—'}
                                    </span>
                                ))}
                                <span
                                    className={cn(
                                        'w-fit rounded-full px-2.5 py-1 text-xs font-semibold',
                                        student.is_active
                                            ? 'bg-emerald-50 text-emerald-800'
                                            : 'bg-rose-50 text-rose-800',
                                    )}
                                >
                                    {student.is_active ? 'Active' : 'Inactive'}
                                </span>
                                <div className="col-start-2 row-start-1 lg:col-auto lg:row-auto">
                                    <StudentMenu
                                        student={student}
                                        open={open}
                                        portal={props.portal}
                                        studentsUrl={props.students_url}
                                    />
                                </div>
                            </li>
                        ))}
                    </ul>
                    <PageLinks page={students} />
                </>
            )}
        </>
    );
}

function TestHistory({ page, tab }: { page: Page<Attempt>; tab: Tab }) {
    if (page.total === 0) {
        return (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
                <img
                    src="/images/mock-tests/banner.webp"
                    alt=""
                    className="mb-1 w-32"
                />
                <h3 className="font-semibold">
                    {tab === 'results'
                        ? 'No completed tests yet'
                        : tab === 'pending'
                          ? 'No pending tests'
                          : 'No tests yet'}
                </h3>
                <p className="text-sm text-muted-foreground">
                    {tab === 'results'
                        ? 'Submitted tests and scores will appear here.'
                        : tab === 'pending'
                          ? 'Unfinished tests will appear here.'
                          : 'Start a practice test to see it here.'}
                </p>
            </div>
        );
    }

    return (
        <>
            <ul className="divide-y">
                {page.data.map((item) => (
                    <li
                        key={item.url}
                        className="flex flex-wrap items-center gap-x-5 gap-y-2 py-4 text-sm"
                    >
                        <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-700 sm:grid">
                            <ClipboardListIcon className="size-5" />
                        </span>
                        <div className="min-w-0 grow basis-48 break-words">
                            <p className="font-semibold">
                                {item.subject} · Chapter {item.chapter}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {item.student} · {item.class} ·{' '}
                                {new Date(item.date).toLocaleDateString(
                                    'en-GB',
                                    {
                                        day: 'numeric',
                                        month: 'short',
                                        year: 'numeric',
                                    },
                                )}
                            </p>
                        </div>
                        <span
                            className={cn(
                                'rounded-full px-3 py-1 text-xs font-semibold',
                                item.score === null
                                    ? 'bg-amber-100 text-amber-900'
                                    : 'bg-emerald-100 text-emerald-800',
                            )}
                        >
                            {item.score === null
                                ? item.expired
                                    ? 'Time up'
                                    : 'In progress'
                                : item.score + ' / ' + item.total}
                        </span>
                        <Link
                            href={item.url}
                            className="ml-auto inline-flex min-h-10 items-center justify-end gap-2 font-semibold text-brand-700 hover:underline dark:text-sky-300 sm:min-w-32"
                        >
                            {item.score === null && !item.expired
                                ? 'Resume'
                                : 'View result'}
                            <ArrowRightIcon className="size-4" />
                        </Link>
                    </li>
                ))}
            </ul>
            <PageLinks page={page} />
        </>
    );
}

export function PortalDashboard(props: DashboardProps) {
    const [editor, setEditor] = useState<Editor | null>(null);
    const [importing, setImporting] = useState(false);
    const [selecting, setSelecting] = useState(false);
    const parent = props.portal === 'parent';
    const title = parent ? 'Parent Portal' : 'School Portal';
    const add = parent ? 'Add child' : 'Add student';
    const tabs: { key: Tab; label: string; icon: typeof UsersRoundIcon }[] = [];

    if (!parent && props.students_url) {
        tabs.push({ key: 'students', label: 'Students', icon: UsersRoundIcon });
    }

    if (props.stats) {
        tabs.push({
            key: 'tests',
            label: parent ? 'All tests' : 'Tests',
            icon: ClipboardListIcon,
        });

        if (parent) {
            tabs.push({ key: 'pending', label: 'Pending', icon: Clock3Icon });
        }

        tabs.push({ key: 'results', label: 'Results', icon: ChartColumnIcon });
    }

    const testsUrl = props.tests_url;
    const chooseChild = parent && !props.child_id && !!props.student_count;
    const childParam = props.child_id
        ? '&child=' +
          props.child_id +
          '&students_page=' +
          (props.students?.current_page ?? 1)
        : '';
    const canAdd = !!props.students_url && !!props.classes?.length;

    return (
        <div className="mx-auto max-w-6xl space-y-5 pb-6 text-brand-950 dark:text-slate-50">
            <Head title={title} />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-brand-700 dark:text-sky-300 sm:text-sm">
                <Link
                    href={props.home_url}
                    className="inline-flex min-h-8 items-center gap-1.5 hover:underline"
                >
                    <ArrowLeftIcon className="size-4" />
                    Back to Mock Tests
                </Link>
                {props.students_url && (
                    <a
                        href="/student/login"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-8 items-center gap-1.5 hover:underline"
                    >
                        Student sign-in
                        <ExternalLinkIcon className="size-4" />
                    </a>
                )}
            </div>
            <header
                className={cn(
                    'relative isolate flex items-center justify-between gap-3 overflow-hidden rounded-3xl bg-gradient-to-r px-5 py-6 text-white sm:px-8 xl:px-10',
                    parent
                        ? 'from-[#00604d] via-[#00866b] to-[#19c5a0]'
                        : 'from-[#123bbb] via-brand-600 to-[#41a1ff]',
                )}
            >
                <svg
                    aria-hidden="true"
                    viewBox="0 0 1100 190"
                    preserveAspectRatio="xMaxYMid slice"
                    className="absolute inset-0 -z-10 size-full fill-white"
                >
                    <circle cx="890" cy="235" r="225" opacity=".10" />
                    <circle cx="890" cy="235" r="180" opacity=".13" />
                    <path
                        d="M0 100Q260 260 580 95T1100 155V200H0Z"
                        opacity=".06"
                    />
                    <path
                        d="m696 37 4 11 11 4-11 4-4 11-4-11-11-4 11-4zm354 55 3 10 10 3-10 3-3 10-3-10-10-3 10-3z"
                        fill="#ffdf65"
                    />
                    <path
                        d="M654 130v16m-8-8h16m345-104 10 10m0-10-10 10"
                        stroke="white"
                        opacity=".7"
                        strokeWidth="4"
                        strokeLinecap="round"
                    />
                </svg>
                <div className="min-w-0">
                    <h1 className="text-2xl font-bold tracking-tight sm:text-3xl xl:text-4xl">
                        {title}
                    </h1>
                    {props.school_name && (
                        <p className="mt-1.5 break-words text-sm font-medium text-blue-50">
                            {props.school_name}
                        </p>
                    )}
                    <div className="mt-5 flex flex-wrap gap-2.5">
                        {canAdd && (
                            <Button
                                onClick={() => setEditor({ action: 'add' })}
                                className={cn(
                                    'h-11 rounded-xl bg-white font-bold hover:bg-slate-100',
                                    parent
                                        ? 'text-emerald-800'
                                        : 'text-brand-800',
                                )}
                            >
                                <UserPlusIcon />
                                {add}
                            </Button>
                        )}
                        {testsUrl && (
                            <Button
                                asChild={!chooseChild}
                                className="h-11 rounded-xl bg-amber-300 font-bold text-brand-950 hover:bg-amber-200"
                                onClick={
                                    chooseChild
                                        ? () => setSelecting(true)
                                        : undefined
                                }
                            >
                                {chooseChild ? (
                                    <>
                                        <PlusIcon />
                                        Create test
                                    </>
                                ) : (
                                    <Link href={testsUrl}>
                                        <PlusIcon />
                                        Create test
                                    </Link>
                                )}
                            </Button>
                        )}
                    </div>
                </div>
                <img
                    src={'/images/mock-tests/' + props.portal + '.webp'}
                    alt=""
                    className="w-[32%] max-w-64 shrink-0 drop-shadow-lg sm:mr-[5%]"
                />
            </header>
            {props.students_url && !canAdd && (
                <p className="text-sm text-muted-foreground">
                    Your Mock Tests access has no classes available.
                </p>
            )}
            {parent && <Family props={props} open={setEditor} />}
            <Overview props={props} />
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <nav
                    aria-label="Portal sections"
                    className="flex flex-wrap gap-x-3 border-b px-4 sm:gap-x-6 sm:px-6"
                >
                    {tabs.map(({ key, label, icon: Icon }) => (
                        <Link
                            key={key}
                            preserveScroll
                            href={props.portal_url + '?tab=' + key + childParam}
                            aria-current={
                                props.tab === key ? 'page' : undefined
                            }
                            className={cn(
                                'inline-flex min-h-14 items-center gap-2 border-b-[3px] text-xs font-semibold sm:text-sm',
                                props.tab !== key
                                    ? 'border-transparent text-slate-500 hover:text-brand-600 dark:text-slate-300'
                                    : parent
                                      ? 'border-emerald-500 text-emerald-700 dark:text-emerald-300'
                                      : 'border-brand-600 text-brand-700 dark:text-sky-300',
                            )}
                        >
                            <Icon className="hidden size-4 sm:block" />
                            {label}
                            {key === 'students' && (
                                <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs text-brand-800">
                                    {props.student_count}
                                </span>
                            )}
                        </Link>
                    ))}
                    {!parent && canAdd && props.tab === 'students' && (
                        <Button
                            type="button"
                            size="sm"
                            className="my-2 w-full self-center rounded-lg bg-emerald-600 font-semibold text-white hover:bg-emerald-700 sm:ml-auto sm:w-auto"
                            onClick={() => setImporting(true)}
                        >
                            <FileUpIcon />
                            Import students
                        </Button>
                    )}
                </nav>
                <div className="px-4 py-4 sm:px-6">
                    {props.tab === 'students' && (
                        <SchoolRoster props={props} open={setEditor} />
                    )}
                    {props.history && (
                        <TestHistory page={props.history} tab={props.tab} />
                    )}
                </div>
            </section>
            {importing && !parent && props.students_url && props.classes && (
                <StudentImport
                    url={props.students_url}
                    classes={props.classes}
                    classId={props.filters.class_id}
                    section={props.filters.section}
                    close={() => setImporting(false)}
                />
            )}
            {editor && (
                <StudentEditor
                    editor={editor}
                    props={props}
                    close={() => setEditor(null)}
                />
            )}
            {selecting && testsUrl && (
                <Modal
                    open
                    title="Choose a child"
                    onOpenChange={setSelecting}
                    className="max-w-md"
                >
                    <div className="space-y-2">
                        {props.students?.data
                            .filter(
                                (student) =>
                                    student.is_active && student.school_class,
                            )
                            .map((student) => (
                                <Link
                                    key={student.id}
                                    className="flex items-center gap-3 rounded-xl border p-3 hover:bg-emerald-400/10"
                                    href={testsUrl}
                                    data={{ child: student.id }}
                                >
                                    <Avatar student={student} />
                                    <span className="min-w-0 grow break-words text-sm font-semibold">
                                        {student.name} ·{' '}
                                        {student.school_class?.name}
                                    </span>
                                    <ArrowRightIcon className="size-4" />
                                </Link>
                            ))}
                        {!props.students?.data.some(
                            (student) =>
                                student.is_active && student.school_class,
                        ) && (
                            <p className="text-sm text-muted-foreground">
                                An active child login with a class is needed.
                            </p>
                        )}
                        {props.students && <PageLinks page={props.students} />}
                    </div>
                </Modal>
            )}
        </div>
    );
}
