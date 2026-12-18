import { BookOpenIcon, SchoolIcon, UsersIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ComponentProps } from 'react';
import { HierarchicalAccessControl } from '@/components/subscription-access-control';
import { Modal } from '@/components/tm/modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import type { SubscriptionAccessScope } from '@/lib/subscription-access';
import { cn } from '@/lib/utils';

type Portal = 'parent' | 'school';
type Config = {
    limit: number | null;
    inherit: boolean;
    scope: SubscriptionAccessScope | null;
    chapters: Record<string, number[]>;
};
export type PortalSettings = Partial<Record<Portal, Config>>;
type Catalog = Pick<
    ComponentProps<typeof HierarchicalAccessControl>,
    'patterns' | 'classes' | 'subjects' | 'patternClassMap' | 'classSubjectMap'
>;

type Chapter = { id: number; name: string | null; name_ur: string | null };

function ChapterPicker({
    customerId,
    subject,
    selection,
    close,
    save,
}: {
    customerId: number;
    subject: string;
    selection?: number[];
    close: () => void;
    save: (ids: number[] | null) => void;
}) {
    const [rows, setRows] = useState<Chapter[]>();
    const [failed, setFailed] = useState(false);
    const [selected, setSelected] = useState<number[] | null>(
        selection ?? null,
    );
    useEffect(() => {
        const controller = new AbortController();
        const [pattern_id, class_id, subject_id] = subject.split(':');
        const query = new URLSearchParams({ pattern_id, class_id, subject_id });
        fetch(
            '/superadmin/customers/' +
                customerId +
                '/subscriptions/mock-chapters?' +
                query,
            {
                signal: controller.signal,
                headers: { Accept: 'application/json' },
            },
        )
            .then((response) => {
                if (!response.ok) {
                    throw new Error();
                }

                return response.json();
            })
            .then(setRows)
            .catch(() => {
                if (!controller.signal.aborted) {
                    setFailed(true);
                }
            });

        return () => controller.abort();
    }, [customerId, subject]);
    const ids = rows?.map((row) => row.id) ?? [];

    return (
        <Modal
            open
            onOpenChange={close}
            title="Chapter access"
            footer={
                <>
                    <Button type="button" variant="outline" onClick={close}>
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        disabled={!rows || selected?.length === 0}
                        onClick={() => save(selected)}
                    >
                        Apply
                    </Button>
                </>
            }
        >
            {failed ? (
                <p role="alert">Could not load chapters. Reopen to retry.</p>
            ) : !rows ? (
                'Loading chapters…'
            ) : (
                <>
                    <label className="flex items-center gap-3 border-b pb-3 text-sm font-semibold">
                        <input
                            type="checkbox"
                            checked={selected === null}
                            onChange={(e) =>
                                setSelected(e.target.checked ? null : [])
                            }
                        />
                        All chapters, including future chapters
                    </label>
                    {rows.map((row) => (
                        <label
                            className="flex cursor-pointer items-center gap-3 border-b py-3 text-sm"
                            key={row.id}
                        >
                            <input
                                type="checkbox"
                                checked={
                                    selected === null ||
                                    selected.includes(row.id)
                                }
                                onChange={(e) =>
                                    setSelected(
                                        e.target.checked
                                            ? [...(selected ?? []), row.id]
                                            : (selected ?? ids).filter(
                                                  (id) => id !== row.id,
                                              ),
                                    )
                                }
                            />
                            <span dir="auto">
                                {row.name || row.name_ur || '#' + row.id}
                            </span>
                        </label>
                    ))}
                    {!rows.length && (
                        <p className="mt-3 text-sm">No active chapters yet.</p>
                    )}
                </>
            )}
        </Modal>
    );
}

export function MockPortalAccess({
    customerId,
    standalone,
    value,
    onChange,
    error,
    catalog,
    standardScope,
}: {
    customerId: number;
    standalone: boolean;
    value: string;
    onChange: (value: string) => void;
    error?: string;
    catalog: Catalog;
    standardScope: Config['scope'];
}) {
    const plans: PortalSettings = JSON.parse(value);
    const [subject, setSubject] = useState<{ portal: Portal; key: string }>();
    function update(portal: Portal, config?: Config) {
        onChange(JSON.stringify({ ...plans, [portal]: config }));
    }

    return (
        <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-semibold">
                <BookOpenIcon className="size-5 text-violet-600" />
                Mock Tests
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
                {(['parent', 'school'] as const).map((portal) => {
                    const config = plans[portal];
                    const parent = portal === 'parent';
                    const Icon = parent ? UsersIcon : SchoolIcon;
                    const title = parent ? 'Parent Portal' : 'School Portal';
                    const limitLabel = parent
                        ? 'Maximum children'
                        : 'Maximum students';

                    return (
                        <div
                            key={portal}
                            className={cn(
                                'rounded-xl border border-t-4 p-4',
                                parent
                                    ? 'border-t-emerald-500'
                                    : 'border-t-blue-600',
                            )}
                        >
                            <div className="flex items-center gap-3">
                                <div
                                    className={cn(
                                        'rounded-xl p-2.5 text-white',
                                        parent
                                            ? 'bg-emerald-600'
                                            : 'bg-blue-600',
                                    )}
                                >
                                    <Icon className="size-5" />
                                </div>
                                <span className="flex-1 font-semibold">
                                    {title}
                                </span>
                                <Switch
                                    aria-label={title}
                                    checked={!!config}
                                    onCheckedChange={(enabled) =>
                                        update(
                                            portal,
                                            enabled
                                                ? {
                                                      limit: null,
                                                      inherit:
                                                          !standalone &&
                                                          (standardScope ===
                                                              null ||
                                                              Object.keys(
                                                                  standardScope,
                                                              ).length > 0),
                                                      scope: null,
                                                      chapters: {},
                                                  }
                                                : undefined,
                                        )
                                    }
                                />
                            </div>
                            {config && (
                                <div className="mt-5 space-y-4 text-sm">
                                    <div className="flex flex-wrap items-end gap-4">
                                        <label className="flex-1 space-y-2 font-medium">
                                            <span>{limitLabel}</span>
                                            <Input
                                                type="number"
                                                required
                                                min={1}
                                                max={1000000}
                                                disabled={config.limit === null}
                                                placeholder="Unlimited"
                                                value={config.limit || ''}
                                                onChange={(e) =>
                                                    update(portal, {
                                                        ...config,
                                                        limit: Number(
                                                            e.target.value,
                                                        ),
                                                    })
                                                }
                                            />
                                        </label>
                                        <label className="flex h-9 items-center gap-2">
                                            <input
                                                type="checkbox"
                                                checked={config.limit === null}
                                                onChange={(e) =>
                                                    update(portal, {
                                                        ...config,
                                                        limit: e.target.checked
                                                            ? null
                                                            : 1,
                                                    })
                                                }
                                            />
                                            Unlimited
                                        </label>
                                    </div>
                                    {!standalone && (
                                        <label className="flex items-center gap-2">
                                            <input
                                                type="checkbox"
                                                checked={config.inherit}
                                                onChange={(e) =>
                                                    update(portal, {
                                                        ...config,
                                                        inherit:
                                                            e.target.checked,
                                                        scope: config.inherit
                                                            ? standardScope
                                                            : config.scope,
                                                        chapters: {},
                                                    })
                                                }
                                            />
                                            Use Standard Paper access
                                        </label>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
            {error && (
                <p role="alert" className="text-sm text-red-600">
                    {error}
                </p>
            )}
            {(['parent', 'school'] as const).map((portal) => {
                const config = plans[portal];

                if (!config || config.inherit) {
                    return null;
                }

                return (
                    <div key={portal} className="space-y-3 pt-2">
                        <h3 className="text-sm font-semibold">
                            {portal === 'parent' ? 'Parent' : 'School'} Portal
                            curriculum
                        </h3>
                        <HierarchicalAccessControl
                            {...catalog}
                            value={config.scope}
                            onChange={(scope) =>
                                update(portal, { ...config, scope })
                            }
                            subjectAction={(board, grade, id) => {
                                const key = [board, grade, id].join(':');
                                const count = config.chapters[key]?.length;

                                return (
                                    <button
                                        type="button"
                                        className="rounded-lg bg-violet-100 px-2 py-1 text-xs font-medium text-violet-800 hover:bg-violet-200"
                                        onClick={(event) => {
                                            event.stopPropagation();
                                            setSubject({ portal, key });
                                        }}
                                    >
                                        {count
                                            ? count + ' selected'
                                            : 'Chapters'}
                                    </button>
                                );
                            }}
                        />
                        {subject?.portal === portal && (
                            <ChapterPicker
                                customerId={customerId}
                                subject={subject.key}
                                selection={config.chapters[subject.key]}
                                close={() => setSubject(undefined)}
                                save={(ids) => {
                                    const chapters = { ...config.chapters };

                                    if (ids) {
                                        chapters[subject.key] = ids;
                                    } else {
                                        delete chapters[subject.key];
                                    }

                                    update(portal, { ...config, chapters });
                                    setSubject(undefined);
                                }}
                            />
                        )}
                    </div>
                );
            })}
        </section>
    );
}
