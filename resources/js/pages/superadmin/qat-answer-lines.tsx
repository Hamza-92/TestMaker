import { Head, useForm } from '@inertiajs/react';
import type { QatAnswerLineSettings } from '@/components/qat/answer-lines';
import { Button, Card, Input, PageHeader } from '@/components/tm';
import { Switch } from '@/components/ui/switch';
import { HeadingScopePicker } from './qat-catalogue/heading-scope';
import type { HeadingScope } from './qat-catalogue/heading-scope';
import type { QuestionType } from './qat-catalogue/or-groups';
import { tableClass, tdClass, thClass } from './qat-catalogue/shared';

const url = '/superadmin/qat-answer-lines';

function AnswerLineForm({
    subject,
    types,
    settings,
}: {
    subject: number;
    types: QuestionType[];
    settings: QatAnswerLineSettings;
}) {
    const form = useForm({
        types: types.map(({ id }) => ({
            id,
            line_count: String(
                settings.types[id]?.line_count ?? settings.default_line_count,
            ),
            show_lines: settings.types[id]?.show_lines ?? true,
            line_spacing: String(
                settings.types[id]?.line_spacing ??
                    settings.default_line_spacing ??
                    1,
            ),
        })),
    });

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                form.put(`${url}/${subject}`, { preserveScroll: true });
            }}
        >
            <Card padding="none">
                <div className="flex flex-wrap items-end justify-between gap-4 border-b p-4">
                    <p className="text-sm text-muted-foreground">
                        Line spacing of 1 gives 20 px between lines.
                    </p>
                    <Button
                        type="submit"
                        disabled={!form.isDirty || form.processing}
                    >
                        {form.processing ? 'Saving…' : 'Save answer lines'}
                    </Button>
                </div>
                {Object.entries(form.errors).map(([field, error]) => (
                    <p
                        key={field}
                        role="alert"
                        className="px-4 pt-3 text-sm text-destructive"
                    >
                        {error}
                    </p>
                ))}
                <div className="overflow-x-auto">
                    <table className={tableClass}>
                        <thead>
                            <tr>
                                <th scope="col" className={thClass}>
                                    Question type
                                </th>
                                <th scope="col" className={thClass}>
                                    Number of lines
                                </th>
                                <th scope="col" className={thClass}>
                                    Line spacing
                                </th>
                                <th scope="col" className={thClass}>
                                    Show lines
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {types.map(({ id, name }, index) => (
                                <tr key={id}>
                                    <th
                                        scope="row"
                                        className={`${tdClass} text-left font-semibold`}
                                    >
                                        {name}
                                    </th>
                                    <td className={tdClass}>
                                        <Input
                                            type="number"
                                            min={0}
                                            max={30}
                                            required
                                            className="w-24"
                                            aria-label={`Number of lines for ${name}`}
                                            value={
                                                form.data.types[index]
                                                    .line_count
                                            }
                                            onChange={(event) =>
                                                form.setData(
                                                    `types.${index}.line_count`,
                                                    event.target.value,
                                                )
                                            }
                                        />
                                    </td>
                                    <td className={tdClass}>
                                        <Input
                                            type="number"
                                            min={0.4}
                                            max={2}
                                            step={0.05}
                                            required
                                            className="w-24"
                                            aria-label={`Line spacing for ${name}`}
                                            value={
                                                form.data.types[index]
                                                    .line_spacing
                                            }
                                            onChange={(event) =>
                                                form.setData(
                                                    `types.${index}.line_spacing`,
                                                    event.target.value,
                                                )
                                            }
                                        />
                                    </td>
                                    <td className={tdClass}>
                                        <Switch
                                            aria-label={`Show lines for ${name}`}
                                            checked={
                                                form.data.types[index]
                                                    .show_lines
                                            }
                                            onCheckedChange={(checked) =>
                                                form.setData(
                                                    `types.${index}.show_lines`,
                                                    checked,
                                                )
                                            }
                                        />
                                    </td>
                                </tr>
                            ))}
                            {types.length === 0 && (
                                <tr>
                                    <td colSpan={4} className={tdClass}>
                                        This subject has no subjective question
                                        types.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>
        </form>
    );
}

export default function QatAnswerLinePage({
    types,
    settings,
    ...selection
}: HeadingScope & {
    types: QuestionType[];
    settings: QatAnswerLineSettings;
}) {
    const { scope } = selection;

    return (
        <div className="w-full min-w-0 space-y-5 p-4 md:p-6">
            <Head title="QAT Answer Lines" />
            <PageHeader
                title="QAT Answer Lines"
                meta="Applies to subjective questions on new papers for the selected subject across all months."
            />
            <HeadingScopePicker url={url} {...selection} />
            {scope.subject_id > 0 && (
                <AnswerLineForm
                    key={scope.subject_id}
                    subject={scope.subject_id}
                    types={types}
                    settings={settings}
                />
            )}
        </div>
    );
}

QatAnswerLinePage.layout = {
    breadcrumbs: [
        { title: 'Dashboard', href: '/dashboard' },
        { title: 'QAT Tests', href: '/superadmin/qat-catalogue' },
        { title: 'Answer Lines', href: url },
    ],
};
