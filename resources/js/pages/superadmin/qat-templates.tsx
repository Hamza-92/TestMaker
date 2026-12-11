import { Head, useForm } from '@inertiajs/react';
import { ArrowDownIcon, ArrowUpIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { blockMarks } from '@/components/qat/marks';
import type { QatMarksMode } from '@/components/qat/marks';
import { Button, Card, Modal, PageHeader } from '@/components/tm';
import { Switch } from '@/components/ui/switch';
import {
    DeleteAction,
    FilterBar,
    Pager,
    StatusBadge,
    selectClass,
    statusChoices,
    tableClass,
    tdClass,
    thClass,
} from './qat-catalogue/shared';
import type { Filters, Page } from './qat-catalogue/shared';

type Section = {
    question_type_id: number;
    quantity: number;
    required_questions?: number;
    marks: number;
    marks_mode?: QatMarksMode;
};
type Template = {
    id: number;
    qat_subject_id: number;
    name: string;
    category: string | null;
    minutes: number;
    status: boolean | number;
    sections: Section[];
    subject_name: string;
    class_name: string;
    academic_year: string;
};
type Subject = {
    id: number;
    subject_name: string;
    class_name: string;
    academic_year: string;
    status: boolean | number;
    class_status: boolean | number;
};
type QuestionType = {
    qat_subject_id: number;
    id: number;
    name: string;
    is_objective: boolean;
};
type FormData = {
    qat_subject_id: number;
    name: string;
    category: string;
    minutes: number;
    status: boolean;
    sections: Section[];
};

const blank = (): FormData => ({
    qat_subject_id: 0,
    name: '',
    category: '',
    minutes: 40,
    status: true,
    sections: [],
});

export default function QatTemplates({
    templates,
    subjects,
    types,
    filters,
}: {
    templates: Page<Template>;
    subjects: Subject[];
    types: QuestionType[];
    filters: Filters;
}) {
    const [editing, setEditing] = useState<number | null>(null);
    const [open, setOpen] = useState(false);
    const [useTotalMarks, setUseTotalMarks] = useState(false);
    const { data, setData, post, put, processing, errors, clearErrors } =
        useForm<FormData>(blank());
    const availableTypes = types.filter(
        (type) => type.qat_subject_id === Number(data.qat_subject_id),
    );
    const totalQuestions = data.sections.reduce(
        (sum, section) => sum + Number(section.quantity || 0),
        0,
    );
    const requiredQuestions = data.sections.reduce(
        (sum, section) =>
            sum + Number(section.required_questions ?? section.quantity ?? 0),
        0,
    );
    const totalMarks = data.sections.reduce(
        (sum, section) =>
            sum +
            blockMarks(
                section.marks,
                section.required_questions ?? section.quantity,
                section.marks_mode,
            ),
        0,
    );

    function start(item?: Template) {
        clearErrors();
        setEditing(item?.id ?? null);
        setUseTotalMarks(
            Boolean(
                item?.sections.length &&
                item.sections.every(
                    (section) => section.marks_mode === 'total',
                ),
            ),
        );
        setData(
            item
                ? {
                      qat_subject_id: item.qat_subject_id,
                      name: item.name,
                      category: item.category ?? '',
                      minutes: item.minutes,
                      status: Boolean(item.status),
                      sections: item.sections,
                  }
                : blank(),
        );
        setOpen(true);
    }

    function toggleTotalMarks(checked: boolean) {
        setUseTotalMarks(checked);
        setData(
            'sections',
            data.sections.map((section) => ({
                ...section,
                marks_mode: checked ? 'total' : 'per_question',
                marks: 0,
                required_questions: checked
                    ? section.quantity
                    : section.required_questions,
            })),
        );
    }

    function moveSection(index: number, offset: number) {
        const sections = [...data.sections];
        const [section] = sections.splice(index, 1);
        sections.splice(index + offset, 0, section);
        setData('sections', sections);
    }

    function updateSection(index: number, change: Partial<Section>) {
        setData(
            'sections',
            data.sections.map((section, position) => {
                if (position !== index) {
                    return section;
                }

                const next = { ...section, ...change };

                if (
                    next.marks_mode === 'total' ||
                    (next.required_questions ?? next.quantity) > next.quantity
                ) {
                    next.required_questions = next.quantity;
                }

                return next;
            }),
        );
    }

    function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const options = {
            preserveScroll: true,
            onSuccess: () => setOpen(false),
        };

        if (editing) {
            put(`/superadmin/qat-templates/${editing}`, options);
        } else {
            post('/superadmin/qat-templates', options);
        }
    }

    return (
        <div className="w-full min-w-0 space-y-5 p-4 md:p-6">
            <Head title="QAT Templates" />
            <PageHeader
                title="QAT Templates"
                meta={`${templates.total} templates`}
                actions={
                    <Button variant="primary" onClick={() => start()}>
                        Create template
                    </Button>
                }
            />
            <FilterBar
                url="/superadmin/qat-templates"
                filters={filters}
                options={[
                    { key: 'status', label: 'Status', choices: statusChoices },
                ]}
            />
            <Card padding="none" className="overflow-hidden">
                <div className="overflow-x-auto">
                    <table className={tableClass}>
                        <thead>
                            <tr>
                                <th className={thClass}>Template</th>
                                <th className={thClass}>Class / book</th>
                                <th className={thClass}>Sections</th>
                                <th className={thClass}>Duration</th>
                                <th className={thClass}>Status</th>
                                <th className={thClass}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {templates.data.map((item) => (
                                <tr
                                    key={item.id}
                                    className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                                >
                                    <td className={tdClass}>
                                        <strong className="block">
                                            {item.name}
                                        </strong>
                                        {item.category && (
                                            <span className="text-xs text-slate-500">
                                                {item.category}
                                            </span>
                                        )}
                                    </td>
                                    <td className={tdClass}>
                                        {item.class_name} · {item.subject_name}
                                        <span className="block text-xs text-slate-500">
                                            {item.academic_year}
                                        </span>
                                    </td>
                                    <td className={tdClass}>
                                        {item.sections.length} blocks ·{' '}
                                        {item.sections.reduce(
                                            (sum, row) => sum + row.quantity,
                                            0,
                                        )}{' '}
                                        total ·{' '}
                                        {item.sections.reduce(
                                            (sum, row) =>
                                                sum +
                                                (row.required_questions ??
                                                    row.quantity),
                                            0,
                                        )}{' '}
                                        required ·{' '}
                                        {item.sections.reduce(
                                            (sum, row) =>
                                                sum +
                                                blockMarks(
                                                    row.marks,
                                                    row.required_questions ??
                                                        row.quantity,
                                                    row.marks_mode,
                                                ),
                                            0,
                                        )}{' '}
                                        marks
                                    </td>
                                    <td className={tdClass}>
                                        {item.minutes} min
                                    </td>
                                    <td className={tdClass}>
                                        <StatusBadge active={item.status} />
                                    </td>
                                    <td className={tdClass}>
                                        <div className="flex items-center gap-1">
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                onClick={() => start(item)}
                                            >
                                                Edit
                                            </Button>
                                            <DeleteAction
                                                url={`/superadmin/qat-templates/${item.id}`}
                                                label={item.name}
                                                consequence="This permanently removes the template from paper generation. Saved papers remain available."
                                            />
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {!templates.data.length && (
                                <tr>
                                    <td
                                        colSpan={6}
                                        className="px-4 py-8 text-center text-slate-500"
                                    >
                                        No templates match these filters.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
                <Pager page={templates} />
            </Card>
            <Modal
                open={open}
                onOpenChange={setOpen}
                title={editing ? 'Edit QAT template' : 'Create QAT template'}
                className="max-w-4xl"
                footer={
                    <>
                        <Button type="button" onClick={() => setOpen(false)}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            form="qat-template-form"
                            variant="primary"
                            disabled={processing}
                        >
                            {processing ? 'Saving…' : 'Save template'}
                        </Button>
                    </>
                }
            >
                <form
                    id="qat-template-form"
                    onSubmit={save}
                    className="space-y-4"
                >
                    <label className="block space-y-1 text-sm">
                        QAT book
                        <select
                            className={selectClass}
                            value={data.qat_subject_id}
                            onChange={(event) =>
                                setData({
                                    ...data,
                                    qat_subject_id: Number(event.target.value),
                                    sections: [],
                                })
                            }
                        >
                            <option value={0}>Select a book</option>
                            {subjects
                                .filter(
                                    (subject) =>
                                        subject.status && subject.class_status,
                                )
                                .map((subject) => (
                                    <option key={subject.id} value={subject.id}>
                                        {subject.academic_year} ·{' '}
                                        {subject.class_name} ·{' '}
                                        {subject.subject_name}
                                    </option>
                                ))}
                        </select>
                        {errors.qat_subject_id && (
                            <span className="text-red-600">
                                {errors.qat_subject_id}
                            </span>
                        )}
                    </label>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block space-y-1 text-sm">
                            Template name
                            <input
                                className={selectClass}
                                maxLength={150}
                                value={data.name}
                                onChange={(event) =>
                                    setData('name', event.target.value)
                                }
                            />
                            {errors.name && (
                                <span className="text-red-600">
                                    {errors.name}
                                </span>
                            )}
                        </label>
                        <label className="block space-y-1 text-sm">
                            Category (optional)
                            <input
                                className={selectClass}
                                maxLength={80}
                                value={data.category}
                                onChange={(event) =>
                                    setData('category', event.target.value)
                                }
                            />
                            {errors.category && (
                                <span className="text-red-600">
                                    {errors.category}
                                </span>
                            )}
                        </label>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block space-y-1 text-sm">
                            Duration (min)
                            <input
                                type="number"
                                min={10}
                                max={240}
                                className={selectClass}
                                value={data.minutes}
                                onChange={(event) =>
                                    setData(
                                        'minutes',
                                        Number(event.target.value),
                                    )
                                }
                            />
                            {errors.minutes && (
                                <span className="text-red-600">
                                    {errors.minutes}
                                </span>
                            )}
                        </label>
                        <label className="block space-y-1 text-sm">
                            Status
                            <select
                                className={selectClass}
                                value={data.status ? 'active' : 'inactive'}
                                onChange={(event) =>
                                    setData(
                                        'status',
                                        event.target.value === 'active',
                                    )
                                }
                            >
                                <option value="active">Active</option>
                                <option value="inactive">Inactive</option>
                            </select>
                            {errors.status && (
                                <span className="text-red-600">
                                    {errors.status}
                                </span>
                            )}
                        </label>
                    </div>
                    <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-700">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h3 className="text-sm font-semibold">
                                    Paper sections
                                </h3>
                                <p className="text-xs text-slate-500">
                                    {totalQuestions} total · {requiredQuestions}{' '}
                                    required · {totalMarks} marks
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-3">
                                <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                                    <Switch
                                        type="button"
                                        checked={useTotalMarks}
                                        onCheckedChange={toggleTotalMarks}
                                    />
                                    Total marks per block
                                </label>
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={
                                        !availableTypes.length ||
                                        data.sections.length >= 20
                                    }
                                    onClick={() => {
                                        const next =
                                            availableTypes.find(
                                                (type) =>
                                                    type.id ===
                                                    data.sections.at(-1)
                                                        ?.question_type_id,
                                            ) ?? availableTypes[0];

                                        if (next) {
                                            setData('sections', [
                                                ...data.sections,
                                                {
                                                    question_type_id: next.id,
                                                    quantity: 1,
                                                    required_questions: 1,
                                                    marks: next.is_objective
                                                        ? 1
                                                        : 2,
                                                    ...(useTotalMarks
                                                        ? {
                                                              marks_mode:
                                                                  'total',
                                                          }
                                                        : {}),
                                                },
                                            ]);
                                        }
                                    }}
                                >
                                    Add section
                                </Button>
                            </div>
                        </div>
                        {data.sections.map((section, index) => (
                            <div
                                key={index}
                                className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700 sm:grid-cols-[minmax(0,1fr)_80px_80px_110px_auto] sm:items-end"
                            >
                                <label className="col-span-2 min-w-0 text-xs text-slate-500 sm:col-span-1">
                                    Block {index + 1} question type
                                    <select
                                        className={selectClass}
                                        value={section.question_type_id}
                                        onChange={(event) =>
                                            updateSection(index, {
                                                question_type_id: Number(
                                                    event.target.value,
                                                ),
                                            })
                                        }
                                    >
                                        {availableTypes.map((type) => (
                                            <option
                                                key={type.id}
                                                value={type.id}
                                            >
                                                {type.name}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <label className="text-xs text-slate-500">
                                    Total
                                    <input
                                        type="number"
                                        min={1}
                                        max={100}
                                        className={selectClass}
                                        value={section.quantity}
                                        onChange={(event) =>
                                            updateSection(index, {
                                                quantity: Number(
                                                    event.target.value,
                                                ),
                                            })
                                        }
                                    />
                                </label>
                                <label className="text-xs text-slate-500">
                                    Required
                                    <input
                                        type="number"
                                        min={1}
                                        max={section.quantity}
                                        disabled={
                                            section.marks_mode === 'total'
                                        }
                                        className={selectClass}
                                        value={
                                            section.required_questions ??
                                            section.quantity
                                        }
                                        onChange={(event) =>
                                            updateSection(index, {
                                                required_questions: Number(
                                                    event.target.value,
                                                ),
                                            })
                                        }
                                    />
                                </label>
                                <label className="text-xs text-slate-500">
                                    {section.marks_mode === 'total'
                                        ? 'Total marks'
                                        : 'Marks per question'}
                                    <input
                                        type="number"
                                        min={0.01}
                                        max={
                                            section.marks_mode === 'total'
                                                ? 999999
                                                : 20
                                        }
                                        step={0.01}
                                        required
                                        className={selectClass}
                                        value={section.marks || ''}
                                        onChange={(event) =>
                                            updateSection(index, {
                                                marks: Number(
                                                    event.target.value,
                                                ),
                                            })
                                        }
                                    />
                                </label>
                                <div className="flex justify-end">
                                    <Button
                                        type="button"
                                        size="icon-sm"
                                        variant="ghost"
                                        disabled={index === 0}
                                        aria-label={`Move block ${index + 1} up`}
                                        onClick={() => moveSection(index, -1)}
                                    >
                                        <ArrowUpIcon aria-hidden="true" />
                                    </Button>
                                    <Button
                                        type="button"
                                        size="icon-sm"
                                        variant="ghost"
                                        disabled={
                                            index === data.sections.length - 1
                                        }
                                        aria-label={`Move block ${index + 1} down`}
                                        onClick={() => moveSection(index, 1)}
                                    >
                                        <ArrowDownIcon aria-hidden="true" />
                                    </Button>
                                    <Button
                                        type="button"
                                        size="icon-sm"
                                        variant="ghost"
                                        aria-label={`Remove section ${index + 1}`}
                                        title="Remove section"
                                        onClick={() =>
                                            setData(
                                                'sections',
                                                data.sections.filter(
                                                    (_, position) =>
                                                        position !== index,
                                                ),
                                            )
                                        }
                                    >
                                        <Trash2Icon aria-hidden="true" />
                                    </Button>
                                </div>
                            </div>
                        ))}
                        {!availableTypes.length && data.qat_subject_id > 0 && (
                            <p className="text-sm text-amber-700">
                                This book has no active question types yet.
                            </p>
                        )}
                        {data.sections.some(
                            (section) => section.marks_mode === 'total',
                        ) && (
                            <p className="text-xs text-slate-500">
                                Total for block uses the marks saved on each
                                question. All questions in the block are
                                required.
                            </p>
                        )}
                        {errors.sections && (
                            <span className="text-sm text-red-600">
                                {errors.sections}
                            </span>
                        )}
                        {Object.entries(errors).map(([field, error]) =>
                            field.startsWith('sections.') ? (
                                <p key={field} className="text-sm text-red-600">
                                    {error}
                                </p>
                            ) : null,
                        )}
                    </div>
                </form>
            </Modal>
        </div>
    );
}

QatTemplates.layout = {
    breadcrumbs: [
        { title: 'Dashboard', href: '/dashboard' },
        { title: 'QAT Tests', href: '/superadmin/qat-catalogue' },
        { title: 'QAT Templates', href: '/superadmin/qat-templates' },
    ],
};
