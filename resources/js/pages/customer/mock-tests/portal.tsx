import { Head, Link } from '@inertiajs/react';
import { ArrowRightIcon, LockKeyholeIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { iconCardStyle } from '@/lib/icon-appearance';
import { cn } from '@/lib/utils';

import { PortalDashboard } from './portal-dashboard';
import type { DashboardProps } from './portal-dashboard';
import { TestDetails } from './test-history';
import type { TestDetailsProps } from './test-history';

const portals = {
    parent: {
        title: 'Parent Portal',
        description: 'Manage your children’s logins and mock tests.',
        unavailable: 'Not subscribed',
    },
    school: {
        title: 'School Portal',
        description: 'Manage students and create class tests.',
        unavailable: 'Not subscribed',
    },
} as const;

const colors = {
    parent: {
        accent: '#047857',
        scene: 'from-[#09b596] to-[#50e4bc]',
        locked: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200',
        entryButton:
            'bg-emerald-700 hover:bg-emerald-800 focus-visible:ring-emerald-500/50',
    },
    school: {
        accent: '#1447e6',
        scene: 'from-[#3585ff] to-[#6edaff]',
        locked: 'bg-brand-50 text-brand-800 dark:bg-brand-400/10 dark:text-brand-200',
        entryButton:
            'bg-brand-700 hover:bg-brand-800 focus-visible:ring-brand-500/50',
    },
} as const;

type Portal = keyof typeof portals;

type Props =
    | {
          view: 'home';
          archived: Portal[];
          portal_urls: Partial<Record<Portal, string>>;
      }
    | DashboardProps
    | TestDetailsProps;

function MockTestsBanner() {
    return (
        <header className="relative isolate flex items-center justify-between gap-2 overflow-hidden rounded-3xl bg-gradient-to-r from-[#123ec6] via-[#155dfc] to-[#5432d9] px-5 py-6 text-white sm:px-8 sm:py-4 xl:px-12">
            <svg
                aria-hidden="true"
                viewBox="0 0 1152 200"
                preserveAspectRatio="xMidYMid slice"
                className="absolute inset-0 -z-10 size-full"
                fill="none"
            >
                <path
                    d="M0 135Q175 70 364 200H0ZM710 0Q895 173 1152 86V0Z"
                    fill="white"
                    opacity=".06"
                />
                <circle
                    cx="945"
                    cy="254"
                    r="250"
                    stroke="white"
                    strokeWidth="56"
                    opacity=".06"
                />
                <path
                    d="m1093 124 4 12 12 4-12 4-4 12-4-12-12-4 12-4z"
                    fill="#ffdb50"
                />
                <path
                    d="m1091 44 10 10m0-10-10 10"
                    stroke="#67f9e0"
                    strokeWidth="4"
                    strokeLinecap="round"
                />
            </svg>
            <div className="max-w-[58%] shrink-0">
                <h1 className="text-2xl font-bold tracking-tight sm:text-4xl xl:text-5xl">
                    Mock{' '}
                    <span className="relative">
                        Tests
                        <svg
                            aria-hidden="true"
                            viewBox="0 0 130 11"
                            className="absolute -bottom-2 left-0 w-full fill-amber-300"
                        >
                            <path d="M2 7Q63-5 128 5Q131 6 127 8Q62 3 3 11Q-1 11 2 7" />
                        </svg>
                    </span>
                </h1>
                <p className="mt-4 max-w-sm text-sm font-medium leading-relaxed text-blue-50 sm:mt-5 sm:text-base">
                    Create practice tests for home or school.
                </p>
            </div>
            <svg
                aria-hidden="true"
                viewBox="365 30 345 140"
                className="hidden w-0 max-w-xs grow lg:block"
                fill="none"
            >
                <path
                    d="M425 163c98-6 124-86 82-79s-3 111 122-15"
                    stroke="white"
                    strokeOpacity=".6"
                    strokeWidth="2"
                    strokeDasharray="5 7"
                    strokeLinecap="round"
                />
                <path d="m625 55 47-15-23 43-6-19z" fill="white" />
                <path d="m643 64 29-24-34 20-4 15z" fill="#8bdfff" />
                <path d="m379 35 3 9 9 3-9 3-3 9-3-9-9-3 9-3z" fill="#ffdb50" />
                <path
                    d="M698 130v16m-8-8h16"
                    stroke="#67f9e0"
                    strokeWidth="4"
                    strokeLinecap="round"
                />
            </svg>
            <img
                src="/images/mock-tests/banner.webp"
                alt=""
                width={840}
                height={382}
                className="w-[38%] max-w-[360px] shrink-0 select-none drop-shadow-lg xl:mr-9"
            />
        </header>
    );
}

function PortalEntryCard({
    portal,
    href,
    archived,
}: {
    archived: boolean;
    portal: Portal;
    href: string | null;
}) {
    const { title, description, unavailable } = portals[portal];
    const theme = colors[portal];
    const headingId = `mock-tests-entry-${portal}`;
    const openLabel = archived ? 'View previous results' : `Open ${title}`;

    return (
        <article
            aria-labelledby={headingId}
            style={iconCardStyle(theme.accent)}
            className="flex flex-col overflow-hidden rounded-3xl bg-white shadow-[0_8px_26px_-12px_rgba(var(--tm-accent-rgb),0.25)] ring-1 ring-slate-200/80 dark:bg-slate-900 dark:ring-slate-800"
        >
            <div
                className={cn(
                    'relative isolate flex h-36 items-end justify-center bg-gradient-to-br sm:h-44 xl:h-52',
                    theme.scene,
                )}
            >
                <svg
                    aria-hidden="true"
                    viewBox="0 0 560 210"
                    preserveAspectRatio="none"
                    className="absolute inset-0 -z-10 size-full fill-white"
                >
                    <circle cx="280" cy="238" r="222" opacity=".12" />
                    <circle cx="280" cy="238" r="183" opacity=".13" />
                    <path d="m72 58 4 13 13 4-13 4-4 13-4-13-13-4 13-4zm389-29 3 9 9 3-9 3-3 9-3-9-9-3 9-3z" />
                    <path
                        d="M30 130h14m-7-7v14m459-37 12 12m0-12-12 12M144 28v12m-6-6h12"
                        stroke="white"
                        strokeOpacity=".65"
                        strokeWidth="3"
                        strokeLinecap="round"
                    />
                    <path
                        d="M0 156Q280 225 560 156V210H0Z"
                        className="dark:fill-slate-900"
                    />
                </svg>
                <img
                    src={`/images/mock-tests/${portal}.webp`}
                    alt=""
                    width={720}
                    height={portal === 'parent' ? 400 : 399}
                    className="h-[88%] w-[78%] select-none object-contain object-bottom drop-shadow-md"
                />
            </div>
            <div className="flex grow flex-col p-5 sm:p-6 xl:px-8 xl:pb-8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2
                        id={headingId}
                        className="text-xl font-bold tracking-tight text-brand-950 dark:text-white xl:text-2xl"
                    >
                        {title}
                    </h2>
                    {!href && (
                        <span
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
                                theme.locked,
                            )}
                        >
                            <LockKeyholeIcon
                                aria-hidden="true"
                                className="size-3.5 shrink-0"
                            />
                            {unavailable}
                        </span>
                    )}
                </div>
                <p className="mb-6 mt-2 grow text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {archived
                        ? 'Your previous test results are still available.'
                        : description}
                </p>
                {href ? (
                    <Button
                        asChild
                        className={cn(
                            'group h-12 w-full rounded-xl font-bold text-white shadow-md',
                            theme.entryButton,
                        )}
                    >
                        <Link href={href}>
                            {openLabel}
                            <ArrowRightIcon
                                aria-hidden="true"
                                className="size-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-1"
                            />
                        </Link>
                    </Button>
                ) : (
                    <Button
                        type="button"
                        disabled
                        className={cn(
                            'h-12 w-full rounded-xl font-semibold shadow-none disabled:opacity-100',
                            theme.locked,
                        )}
                    >
                        {openLabel}
                    </Button>
                )}
            </div>
        </article>
    );
}

export default function MockTestPortal(props: Props) {
    if (props.view === 'test') {
        return <TestDetails {...props} />;
    }

    if (props.view === 'portal') {
        return <PortalDashboard key={props.portal} {...props} />;
    }

    return (
        <div className="mx-auto max-w-6xl space-y-6 pb-8">
            <Head title="Mock Tests" />
            <MockTestsBanner />
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-6">
                {(['parent', 'school'] as const).map((option) => (
                    <PortalEntryCard
                        key={option}
                        portal={option}
                        archived={props.archived.includes(option)}
                        href={props.portal_urls[option] ?? null}
                    />
                ))}
            </div>
        </div>
    );
}
