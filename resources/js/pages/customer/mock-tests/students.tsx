import { useForm } from '@inertiajs/react';
import {
    DownloadIcon,
    FileSpreadsheetIcon,
    UploadCloudIcon,
} from 'lucide-react';
import type { FormEvent, ReactNode } from 'react';
import InputError from '@/components/input-error';
import { MockTestSelect } from '@/components/mock-test-select';
import PasswordInput from '@/components/password-input';
import { Modal } from '@/components/tm/modal';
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
    parent_whatsapp: string | null;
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

export function StudentImport({
    url,
    classes,
    classId,
    section,
    close,
}: {
    url: string;
    classes: SchoolClass[];
    classId: number | null;
    section: string;
    close: () => void;
}) {
    const form = useForm({
        class_id: classId?.toString() ?? '',
        section,
        file: null as File | null,
    });

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.post(url + '/import?portal=school', {
            preserveScroll: true,
            preserveState: 'errors',
            onSuccess: close,
        });
    }

    return (
        <Modal
            open
            title="Import students"
            className="max-w-lg"
            onOpenChange={() => {
                if (!form.processing) {
                    close();
                }
            }}
        >
            <form onSubmit={submit} className="space-y-5">
                <a
                    href={url + '/template?portal=school'}
                    download
                    className="flex items-center gap-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-100 dark:hover:bg-emerald-900"
                >
                    <FileSpreadsheetIcon className="size-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    Download Excel template
                    <DownloadIcon className="ml-auto size-4 shrink-0" />
                </a>
                <fieldset
                    disabled={form.processing}
                    className="grid min-w-0 grid-cols-2 gap-4"
                >
                    <Field
                        id="import-class"
                        label="Class"
                        error={form.errors.class_id}
                    >
                        <MockTestSelect
                            id="import-class"
                            label="Class"
                            placeholder="Select"
                            value={form.data.class_id}
                            onChange={(value) =>
                                form.setData('class_id', value)
                            }
                            options={classes.map((item) => ({
                                value: String(item.id),
                                label: item.name,
                            }))}
                            invalid={!!form.errors.class_id}
                            className="rounded-md data-[size=default]:h-9"
                            required
                        />
                    </Field>
                    <Field
                        id="import-section"
                        label="Section"
                        error={form.errors.section}
                    >
                        <Input
                            id="import-section"
                            value={form.data.section}
                            onChange={(event) =>
                                form.setData('section', event.target.value)
                            }
                            maxLength={40}
                            placeholder="e.g. A"
                            required
                        />
                    </Field>
                    <div className="col-span-2 space-y-2">
                        <label className="relative flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-brand-200 px-3 py-5 text-sm transition-colors focus-within:ring-2 focus-within:ring-brand-500 hover:bg-brand-50 dark:border-brand-800 dark:hover:bg-brand-950">
                            <UploadCloudIcon className="mb-1 size-6 text-brand-600 dark:text-sky-300" />
                            <span className="max-w-full truncate font-semibold">
                                {form.data.file?.name ??
                                    'Choose or drop a file'}
                            </span>
                            <span className="text-xs text-muted-foreground">
                                .xlsx · Up to 50 students · 1 MB
                            </span>
                            <input
                                type="file"
                                aria-label="Student Excel file"
                                accept=".xlsx"
                                required
                                className="absolute inset-0 size-full cursor-pointer opacity-0"
                                onChange={(event) => {
                                    form.clearErrors('file');
                                    form.setData(
                                        'file',
                                        event.target.files?.[0] ?? null,
                                    );
                                }}
                            />
                        </label>
                        <InputError
                            className="whitespace-pre-line"
                            message={form.errors.file}
                            role="alert"
                        />
                    </div>
                </fieldset>
                <div className="flex justify-end gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={close}
                        disabled={form.processing}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        disabled={
                            form.processing ||
                            !form.data.file ||
                            !form.data.class_id ||
                            !form.data.section.trim()
                        }
                    >
                        {form.processing ? 'Importing…' : 'Import students'}
                    </Button>
                </div>
            </form>
        </Modal>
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
        parent_whatsapp: student?.parent_whatsapp ?? '',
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
                <Field
                    id="student-parent-whatsapp"
                    label="Parent’s WhatsApp (optional)"
                    error={form.errors.parent_whatsapp}
                >
                    <Input
                        id="student-parent-whatsapp"
                        type="tel"
                        autoComplete="off"
                        placeholder="0300 1234567"
                        value={form.data.parent_whatsapp}
                        onChange={(event) =>
                            form.setData('parent_whatsapp', event.target.value)
                        }
                        maxLength={32}
                        aria-invalid={!!form.errors.parent_whatsapp}
                    />
                </Field>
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
