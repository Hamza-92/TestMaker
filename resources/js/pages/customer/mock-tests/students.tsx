import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeftIcon, ExternalLinkIcon, KeyRoundIcon } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface SchoolClass {
    id: number;
    name: string;
}

interface Student {
    id: number;
    name: string;
    username: string;
    school_class: SchoolClass | null;
    section: string | null;
    roll_number: string | null;
}

interface StudentPage {
    data: Student[];
    total: number;
    prev_page_url: string | null;
    next_page_url: string | null;
}

const rosterUrl = '/mock-tests/students';

function Field({
    id,
    label,
    error,
    children,
}: {
    id: string;
    label: string;
    error?: string;
    children: ReactNode;
}) {
    return (
        <div className="space-y-1.5">
            <Label htmlFor={id}>{label}</Label>
            {children}
            <InputError message={error} role="alert" />
        </div>
    );
}

function PasswordField({
    value,
    error,
    onChange,
}: {
    value: string;
    error?: string;
    onChange: (password: string) => void;
}) {
    return (
        <Field id="new-student-password" label="Password" error={error}>
            <PasswordInput
                id="new-student-password"
                name="password"
                appearance="customer"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                autoComplete="new-password"
                minLength={6}
                maxLength={64}
                required
                aria-invalid={Boolean(error)}
            />
        </Field>
    );
}

function CreateStudent({
    parent,
    classes,
    close,
}: {
    parent: boolean;
    classes: SchoolClass[];
    close: () => void;
}) {
    const form = useForm({
        name: '',
        class_id: '',
        section: '',
        roll_number: '',
        password: '',
    });

    function create(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.post(rosterUrl, { preserveScroll: true, onSuccess: close });
    }

    return (
        <form
            onSubmit={create}
            className="space-y-5 rounded-2xl border bg-card p-5 shadow-sm"
        >
            <h2 className="text-lg font-semibold">
                {parent ? 'Create your child’s login' : 'Add student'}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
                <Field
                    id="new-student-name"
                    label="Student name"
                    error={form.errors.name}
                >
                    <Input
                        id="new-student-name"
                        value={form.data.name}
                        onChange={(event) =>
                            form.setData('name', event.target.value)
                        }
                        maxLength={255}
                        required
                    />
                </Field>
                <Field
                    id="new-student-class"
                    label="Class"
                    error={form.errors.class_id}
                >
                    <select
                        id="new-student-class"
                        value={form.data.class_id}
                        onChange={(event) =>
                            form.setData('class_id', event.target.value)
                        }
                        className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                        required
                    >
                        <option value="" disabled>
                            Choose a class
                        </option>
                        {classes.map((schoolClass) => (
                            <option key={schoolClass.id} value={schoolClass.id}>
                                {schoolClass.name}
                            </option>
                        ))}
                    </select>
                </Field>
                {!parent && (
                    <>
                        <Field
                            id="new-student-section"
                            label="Section"
                            error={form.errors.section}
                        >
                            <Input
                                id="new-student-section"
                                value={form.data.section}
                                onChange={(event) =>
                                    form.setData('section', event.target.value)
                                }
                                maxLength={40}
                                required
                            />
                        </Field>
                        <Field
                            id="new-student-roll"
                            label="Roll number"
                            error={form.errors.roll_number}
                        >
                            <Input
                                id="new-student-roll"
                                value={form.data.roll_number}
                                onChange={(event) =>
                                    form.setData(
                                        'roll_number',
                                        event.target.value,
                                    )
                                }
                                maxLength={40}
                                required
                            />
                        </Field>
                    </>
                )}
                <PasswordField
                    value={form.data.password}
                    onChange={(password) => form.setData('password', password)}
                    error={form.errors.password}
                />
            </div>
            <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" onClick={close}>
                    Cancel
                </Button>
                <Button disabled={form.processing || classes.length === 0}>
                    Save
                </Button>
            </div>
        </form>
    );
}

function ResetPassword({
    student,
    close,
}: {
    student: Student;
    close: () => void;
}) {
    const form = useForm({ password: '' });

    function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.put(`${rosterUrl}/${student.id}/password`, {
            preserveScroll: true,
            onSuccess: close,
        });
    }

    return (
        <form
            onSubmit={save}
            className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm"
        >
            <h2 className="font-semibold">
                Change password for {student.name}
            </h2>
            <div className="max-w-sm">
                <PasswordField
                    value={form.data.password}
                    onChange={(password) => form.setData('password', password)}
                    error={form.errors.password}
                />
            </div>
            <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" onClick={close}>
                    Cancel
                </Button>
                <Button disabled={form.processing}>Save</Button>
            </div>
        </form>
    );
}

export default function MockTestStudents({
    parent,
    classes,
    students,
    portal_url: portalUrl,
}: {
    parent: boolean;
    classes: SchoolClass[];
    students: StudentPage;
    portal_url: string;
}) {
    const [creating, setCreating] = useState(false);
    const [resetting, setResetting] = useState<Student | null>(null);
    const title = parent ? 'My Child' : 'Students';
    const canAddStudent =
        classes.length > 0 && (!parent || students.total === 0);

    return (
        <div className="mx-auto max-w-5xl space-y-5 pb-8">
            <Head title={title} />
            <Link
                href={portalUrl}
                className="flex min-h-10 w-fit items-center gap-2 rounded-md text-sm font-medium text-blue-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-blue-200"
            >
                <ArrowLeftIcon aria-hidden="true" className="size-4" />
                Back to portal
            </Link>
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold">{title}</h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {parent
                            ? 'Manage your child’s Mock Tests login.'
                            : 'Manage student logins for Mock Tests.'}
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline">
                        <a
                            href="/student/login"
                            target="_blank"
                            rel="noreferrer"
                        >
                            Student sign-in{' '}
                            <ExternalLinkIcon aria-hidden="true" />
                        </a>
                    </Button>
                    {canAddStudent && !creating && (
                        <Button
                            onClick={() => {
                                setResetting(null);
                                setCreating(true);
                            }}
                        >
                            {parent ? 'Add child' : 'Add student'}
                        </Button>
                    )}
                </div>
            </header>

            {creating && (
                <CreateStudent
                    parent={parent}
                    classes={classes}
                    close={() => setCreating(false)}
                />
            )}
            {resetting && (
                <ResetPassword
                    key={resetting.id}
                    student={resetting}
                    close={() => setResetting(null)}
                />
            )}

            {students.data.length > 0 ? (
                <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
                    <ul className="divide-y">
                        {students.data.map((student) => (
                            <li
                                key={student.id}
                                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                            >
                                <div className="min-w-0">
                                    <p className="font-semibold">
                                        {student.name}
                                    </p>
                                    <p className="break-words text-sm text-muted-foreground">
                                        {[
                                            student.school_class?.name,
                                            student.section,
                                            student.roll_number &&
                                                `Roll ${student.roll_number}`,
                                        ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </p>
                                    <p className="mt-1 break-all text-sm">
                                        Username{' '}
                                        <span className="font-medium">
                                            {student.username}
                                        </span>
                                    </p>
                                </div>
                                <Button
                                    variant="outline"
                                    onClick={() => {
                                        setCreating(false);
                                        setResetting(student);
                                    }}
                                >
                                    <KeyRoundIcon aria-hidden="true" /> Change
                                    password
                                </Button>
                            </li>
                        ))}
                    </ul>
                    {(students.prev_page_url || students.next_page_url) && (
                        <nav
                            aria-label="Student pages"
                            className="flex justify-end gap-2 border-t px-5 py-3"
                        >
                            {students.prev_page_url && (
                                <Button variant="outline" asChild>
                                    <Link href={students.prev_page_url}>
                                        Previous
                                    </Link>
                                </Button>
                            )}
                            {students.next_page_url && (
                                <Button variant="outline" asChild>
                                    <Link href={students.next_page_url}>
                                        Next
                                    </Link>
                                </Button>
                            )}
                        </nav>
                    )}
                </div>
            ) : (
                !creating && (
                    <p className="rounded-2xl border bg-card p-5 text-sm text-muted-foreground">
                        {classes.length === 0
                            ? 'Your Mock Tests access has no classes available.'
                            : 'No student logins yet.'}
                    </p>
                )
            )}
        </div>
    );
}
