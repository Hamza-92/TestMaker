import { Head, Link } from '@inertiajs/react';
import {
    ArrowLeftIcon,
    ArrowRightIcon,
    ClipboardListIcon,
    LockKeyholeIcon,
    SchoolIcon,
    TargetIcon,
    UserRoundIcon,
    UsersRoundIcon,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { iconCardStyle } from '@/lib/icon-appearance';
import { cn } from '@/lib/utils';

const portals = {
    parent: {
        title: 'Parent Portal',
        description: 'Manage your child’s login and mock tests.',
        unavailable: 'For parent accounts',
        icon: UserRoundIcon,
        roster: 'My Child',
    },
    school: {
        title: 'School Portal',
        description: 'Manage students and create class tests.',
        unavailable: 'For school accounts',
        icon: SchoolIcon,
        roster: 'Students',
    },
} as const;

const colors = {
    parent: {
        accent: '#047857',
        surface: 'bg-emerald-700',
        detail: 'border-emerald-200/30 bg-teal-300/10',
        entryIcon:
            'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200',
        entryButton:
            'bg-emerald-700 hover:bg-emerald-800 focus-visible:ring-emerald-500/50',
    },
    school: {
        accent: '#1447e6',
        surface: 'bg-brand-700',
        detail: 'border-sky-200/30 bg-sky-300/10',
        entryIcon:
            'bg-brand-100 text-brand-800 dark:bg-brand-400/15 dark:text-brand-200',
        entryButton:
            'bg-brand-700 hover:bg-brand-800 focus-visible:ring-brand-500/50',
    },
} as const;

type Portal = keyof typeof portals;

type Props =
    | { view: 'home'; portal: Portal; portal_url: string }
    | {
          view: 'portal';
          portal: Portal;
          home_url: string;
          students_url: string | null;
          tests_url: string | null;
      };

function PortalEntryCard({
    portal,
    href,
}: {
    portal: Portal;
    href: string | null;
}) {
    const { title, description, unavailable, icon: Icon } = portals[portal];
    const theme = colors[portal];
    const headingId = `mock-tests-entry-${portal}`;
    const openLabel = `Open ${title}`;

    return (
        <article
            aria-labelledby={headingId}
            style={iconCardStyle(theme.accent)}
            className="flex min-h-64 flex-col rounded-2xl border border-t-4 border-t-[var(--tm-accent)] bg-card p-6 shadow-sm sm:p-8"
        >
            <div className="mb-5 flex items-start justify-between gap-3">
                <span
                    className={cn(
                        'grid size-14 shrink-0 place-items-center rounded-2xl',
                        theme.entryIcon,
                    )}
                >
                    <Icon aria-hidden="true" className="size-7" />
                </span>
                {!href && (
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                        <LockKeyholeIcon
                            aria-hidden="true"
                            className="size-3.5 shrink-0"
                        />
                        {unavailable}
                    </span>
                )}
            </div>
            <h2
                id={headingId}
                className="text-2xl font-semibold tracking-tight"
            >
                {title}
            </h2>
            <p className="mb-6 mt-2 grow text-sm leading-relaxed text-muted-foreground">
                {description}
            </p>
            {href ? (
                <Button
                    asChild
                    className={cn(
                        'relative h-12 w-full rounded-xl font-semibold text-white',
                        theme.entryButton,
                    )}
                >
                    <Link href={href}>
                        {openLabel}
                        <ArrowRightIcon
                            aria-hidden="true"
                            className="absolute right-4 size-4"
                        />
                    </Link>
                </Button>
            ) : (
                <Button
                    type="button"
                    disabled
                    variant="outline"
                    className="h-12 w-full rounded-xl bg-muted text-muted-foreground disabled:opacity-100"
                >
                    {openLabel}
                </Button>
            )}
        </article>
    );
}

function PortalCard({
    title,
    description,
    href,
    color,
    icon: Icon,
}: {
    title: string;
    description: string;
    href: string;
    color: Portal;
    icon: LucideIcon;
}) {
    const theme = colors[color];

    return (
        <Link
            href={href}
            style={iconCardStyle(theme.accent)}
            className={cn(
                'group relative isolate flex min-h-56 flex-col overflow-hidden rounded-2xl p-6 text-white shadow-sm transition-shadow hover:shadow-[0_12px_28px_-10px_rgba(var(--tm-accent-rgb),0.35)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tm-accent)] sm:p-8',
                theme.surface,
            )}
        >
            <span
                aria-hidden="true"
                className={cn(
                    'absolute -bottom-36 -right-12 -z-10 size-80 rounded-full border',
                    theme.detail,
                )}
            />
            <span
                aria-hidden="true"
                className="absolute -bottom-48 -right-16 -z-10 size-96 rounded-full border border-white/20"
            />
            <span className="mb-7 flex items-start justify-between gap-4">
                <span className="grid size-14 shrink-0 place-items-center rounded-2xl border border-white/20 bg-white/15">
                    <Icon aria-hidden="true" className="size-6" />
                </span>
                <ArrowRightIcon
                    aria-hidden="true"
                    className="mt-1 size-5 motion-safe:transition-transform motion-safe:group-hover:translate-x-1"
                />
            </span>
            <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
            <p className="mt-1 max-w-xs text-sm leading-relaxed text-white/90">
                {description}
            </p>
        </Link>
    );
}

export default function MockTestPortal(props: Props) {
    const { portal } = props;
    const title = props.view === 'home' ? 'Mock Tests' : portals[portal].title;

    return (
        <div className="mx-auto max-w-6xl space-y-6 pb-8">
            <Head title={title} />
            {props.view === 'home' ? (
                <>
                    <header className="relative isolate overflow-hidden rounded-3xl bg-brand-950 px-6 py-8 text-white shadow-sm sm:px-9 sm:py-10">
                        <div
                            aria-hidden="true"
                            className="absolute inset-y-0 right-0 -z-10 w-1/2 opacity-30 [background-image:radial-gradient(circle,white_1px,transparent_1px)] [background-size:16px_16px] [mask-image:linear-gradient(to_left,black,transparent)]"
                        />
                        <TargetIcon
                            aria-hidden="true"
                            className="absolute right-8 top-1/2 size-12 -translate-y-1/2 text-sky-100/80 sm:right-12"
                        />
                        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                            Mock Tests
                        </h1>
                    </header>
                    <div className="grid gap-4 sm:grid-cols-2">
                        {(['parent', 'school'] as const).map((option) => (
                            <PortalEntryCard
                                key={option}
                                portal={option}
                                href={
                                    option === portal ? props.portal_url : null
                                }
                            />
                        ))}
                    </div>
                </>
            ) : (
                <>
                    <header className="space-y-2">
                        <Link
                            href={props.home_url}
                            className="flex min-h-10 w-fit items-center gap-2 rounded-md text-sm font-medium text-blue-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-blue-200"
                        >
                            <ArrowLeftIcon
                                className="size-4"
                                aria-hidden="true"
                            />
                            Back to Mock Tests
                        </Link>
                        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                            {title}
                        </h1>
                    </header>
                    <div className="grid gap-4 sm:grid-cols-2">
                        {props.students_url && (
                            <PortalCard
                                title={portals[portal].roster}
                                description={
                                    portal === 'parent'
                                        ? 'Create or update your child’s login.'
                                        : 'Add students and manage their logins.'
                                }
                                href={props.students_url}
                                color="parent"
                                icon={
                                    portal === 'parent'
                                        ? UserRoundIcon
                                        : UsersRoundIcon
                                }
                            />
                        )}
                        {props.tests_url && (
                            <PortalCard
                                title="Tests"
                                description="Choose a curriculum and set up a chapter test."
                                href={props.tests_url}
                                color="school"
                                icon={ClipboardListIcon}
                            />
                        )}
                    </div>
                </>
            )}
        </div>
    );
}
