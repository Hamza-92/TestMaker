import { Head, Link, useForm } from '@inertiajs/react';
import { GripVerticalIcon } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Button, Card, PageHeader } from '@/components/tm';
import { HeadingScopePicker } from './qat-catalogue/heading-scope';
import type { HeadingScope } from './qat-catalogue/heading-scope';
import type { QuestionType } from './qat-catalogue/or-groups';

const settingsUrl = '/superadmin/qat-question-types';
const url = '/superadmin/qat-question-type-order';
const typeKinds = ['objective', 'subjective'] as const;
type TypeKind = (typeof typeKinds)[number];
type OrderBlocks = Record<TypeKind, number[][]>;

function SortableRows<T>({
    items,
    disabled,
    itemKey,
    label,
    onChange,
    children,
}: {
    items: T[];
    disabled: boolean;
    itemKey: (item: T) => number;
    label: (item: T) => string;
    onChange: (items: T[]) => void;
    children?: (item: T, index: number) => ReactNode;
}) {
    const [drag, setDrag] = useState<{ from: number; to?: number } | null>(
        null,
    );

    function move(from: number, to: number) {
        if (disabled || to === from || to < 0 || to >= items.length) {
            return;
        }

        const next = [...items];
        const [item] = next.splice(from, 1);

        next.splice(to, 0, item);
        onChange(next);
    }

    return (
        <ul className="divide-y">
            {items.map((item, index) => (
                <li
                    key={itemKey(item)}
                    className="data-[drop-target=true]:bg-primary/10"
                    data-drop-target={drag?.to === index && drag.from !== index}
                    onDragOver={(event) => {
                        if (!drag || disabled) {
                            return;
                        }

                        event.preventDefault();
                        event.stopPropagation();
                        event.dataTransfer.dropEffect = 'move';

                        if (drag.to !== index) {
                            setDrag({ ...drag, to: index });
                        }
                    }}
                    onDrop={(event) => {
                        if (!drag || disabled) {
                            return;
                        }

                        event.preventDefault();
                        event.stopPropagation();
                        move(drag.from, index);
                        setDrag(null);
                    }}
                >
                    <div className="flex min-h-11 items-center gap-2 px-3 py-1 text-sm">
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="shrink-0 cursor-grab active:cursor-grabbing"
                            aria-label={`Reorder ${label(item)}`}
                            disabled={disabled || items.length < 2}
                            draggable={!disabled && items.length > 1}
                            onDragStart={(event) => {
                                event.dataTransfer.effectAllowed = 'move';
                                event.dataTransfer.setData(
                                    'text/plain',
                                    String(itemKey(item)),
                                );
                                setDrag({ from: index });
                            }}
                            onDragEnd={() => setDrag(null)}
                            onKeyDown={(event) => {
                                if (
                                    event.key === 'ArrowUp' ||
                                    event.key === 'ArrowDown'
                                ) {
                                    event.preventDefault();
                                    move(
                                        index,
                                        index +
                                            (event.key === 'ArrowUp' ? -1 : 1),
                                    );
                                }
                            }}
                        >
                            <GripVerticalIcon aria-hidden="true" />
                        </Button>
                        <span>{label(item)}</span>
                    </div>
                    {children?.(item, index)}
                </li>
            ))}
        </ul>
    );
}

function TypeOrder({
    subject,
    types,
    blocks,
    hasCustomOrder,
}: {
    subject: number;
    types: QuestionType[];
    blocks: OrderBlocks;
    hasCustomOrder: boolean;
}) {
    const form = useForm(blocks);
    const names = new Map(types.map(({ id, name }) => [id, name]));
    const name = (id: number) => names.get(id) ?? String(id);

    function reorderMembers(
        kind: TypeKind,
        groupIndex: number,
        members: number[],
    ) {
        const next = [...form.data[kind]];

        next[groupIndex] = members;
        form.setData(kind, next);
    }

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                form.transform((data) => ({
                    type_order: typeKinds.flatMap((kind) => data[kind].flat()),
                }));
                form.put(`${settingsUrl}/${subject}/order`, {
                    preserveScroll: true,
                });
            }}
        >
            <Card className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <p className="max-w-2xl text-sm text-muted-foreground">
                        Drag a group to move it together, or drag a type within
                        its OR group to set the order of its choices. You can
                        also focus a handle and use the Up and Down arrow keys.
                    </p>
                    <Button
                        type="submit"
                        size="sm"
                        disabled={
                            form.processing || (hasCustomOrder && !form.isDirty)
                        }
                    >
                        {form.processing ? 'Saving…' : 'Save order'}
                    </Button>
                </div>
                {Object.entries(form.errors).map(([field, error]) => (
                    <p
                        key={field}
                        role="alert"
                        className="text-sm text-destructive"
                    >
                        {error}
                    </p>
                ))}
                <div className="divide-y overflow-hidden rounded-lg border">
                    {typeKinds.map((kind) => (
                        <section
                            key={kind}
                            aria-labelledby={`qat-order-${kind}`}
                        >
                            <h2
                                id={`qat-order-${kind}`}
                                className="border-b bg-muted/40 px-3 py-2 text-sm font-semibold capitalize"
                            >
                                {kind}
                            </h2>
                            {form.data[kind].length ? (
                                <SortableRows
                                    items={form.data[kind]}
                                    disabled={form.processing}
                                    itemKey={(ids) => Math.min(...ids)}
                                    label={(ids) =>
                                        ids.length > 1
                                            ? `OR group · ${ids.length} types`
                                            : name(ids[0])
                                    }
                                    onChange={(items) =>
                                        form.setData(kind, items)
                                    }
                                >
                                    {(ids, groupIndex) =>
                                        ids.length > 1 && (
                                            <div className="mb-2 me-3 ms-8 rounded-md border">
                                                <SortableRows
                                                    items={ids}
                                                    disabled={form.processing}
                                                    itemKey={(id) => id}
                                                    label={name}
                                                    onChange={(members) =>
                                                        reorderMembers(
                                                            kind,
                                                            groupIndex,
                                                            members,
                                                        )
                                                    }
                                                />
                                            </div>
                                        )
                                    }
                                </SortableRows>
                            ) : (
                                <p className="p-3 text-sm text-muted-foreground">
                                    No {kind} question types.
                                </p>
                            )}
                        </section>
                    ))}
                </div>
            </Card>
        </form>
    );
}

export default function QatQuestionTypeOrder({
    types,
    orderBlocks,
    hasCustomOrder,
    ...selection
}: HeadingScope & {
    types: QuestionType[];
    orderBlocks: OrderBlocks;
    hasCustomOrder: boolean;
}) {
    const { scope } = selection;

    return (
        <div className="w-full min-w-0 space-y-5 p-4 md:p-6">
            <Head title="QAT Question Type Order" />
            <PageHeader
                title="QAT Question Type Order"
                actions={
                    <Button asChild variant="secondary">
                        <Link href={settingsUrl} data={scope}>
                            Question types
                        </Link>
                    </Button>
                }
            />
            <HeadingScopePicker url={url} {...selection} />
            {types.length > 0 ? (
                <TypeOrder
                    key={`${scope.subject_id}-${JSON.stringify(orderBlocks)}`}
                    subject={scope.subject_id}
                    types={types}
                    blocks={orderBlocks}
                    hasCustomOrder={hasCustomOrder}
                />
            ) : (
                <Card className="text-center text-sm text-muted-foreground">
                    {scope.subject_id
                        ? 'This subject has no question types.'
                        : 'Select a subject to set its question type order.'}
                </Card>
            )}
        </div>
    );
}

QatQuestionTypeOrder.layout = {
    breadcrumbs: [
        { title: 'Dashboard', href: '/dashboard' },
        { title: 'QAT Tests', href: '/superadmin/qat-catalogue' },
        { title: 'Question Type Order', href: url },
    ],
};
