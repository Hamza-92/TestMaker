import { useForm } from '@inertiajs/react';
import type { FormEvent, ReactNode } from 'react';
import InputError from '@/components/input-error';
import { MockTestSelect } from '@/components/mock-test-select';
import PasswordInput from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export interface SchoolClass {
    id: number;
    name: string;
}

export interface Student {
    is_active: boolean;
    id: number;
    name: string;
    username: string;
    school_class: SchoolClass | null;
    section: string | null;
    roll_number: string | null;
}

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

export function StudentForm({
    url,
    student,
    parent,
    classes,
    close,
}: {
    url: string;
    student?: Student;
    parent: boolean;
    classes: SchoolClass[];
    close: () => void;
}) {
    const form = useForm({
        name: student?.name ?? '',
        class_id: student?.school_class?.id.toString() ?? '',
        section: student?.section ?? '',
        roll_number: student?.roll_number ?? '',
        password: '',
    });

    function create(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.submit(student ? 'put' : 'post', url, {
            preserveScroll: true,
            preserveState: 'errors',
            onSuccess: close,
        });
    }

    return (
        <form onSubmit={create} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
                <Field
                    id="new-student-name"
                    label={parent ? 'Child’s name' : 'Student name'}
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
                    <MockTestSelect
                        id="new-student-class"
                        label="Class"
                        placeholder="Choose a class"
                        value={form.data.class_id}
                        onChange={(value) => form.setData('class_id', value)}
                        options={classes.map((item) => ({
                            value: String(item.id),
                            label: item.name,
                        }))}
                        invalid={!!form.errors.class_id}
                        className="rounded-md data-[size=default]:h-9"
                        required
                    />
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
                {!student && (
                    <PasswordField
                        value={form.data.password}
                        onChange={(password) =>
                            form.setData('password', password)
                        }
                        error={form.errors.password}
                    />
                )}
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

export function ResetPassword({
    url,
    close,
}: {
    url: string;
    close: () => void;
}) {
    const form = useForm({ password: '' });

    function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.put(url, {
            preserveScroll: true,
            preserveState: 'errors',
            onSuccess: close,
        });
    }

    return (
        <form onSubmit={save} className="space-y-4">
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
