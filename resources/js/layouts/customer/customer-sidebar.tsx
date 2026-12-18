import { Link, usePage } from '@inertiajs/react';
import {
    ActivityIcon,
    BookmarkIcon,
    FilePlusIcon,
    HeadsetIcon,
    HomeIcon,
    LayoutDashboardIcon,
    LayoutTemplateIcon,
    LockKeyholeIcon,
    PenLineIcon,
    SettingsIcon,
    SparklesIcon,
    TargetIcon,
    ClipboardListIcon,
    UsersIcon,
    XIcon,
    ZapIcon,
} from 'lucide-react';
import { useQatTrial } from '@/components/qat/trial-status';
import { CONTACT_EMAIL, PUBLIC_CONTACT_PHONES } from '@/lib/contact';
import { useCustomerSidebar } from './customer-layout';

interface NavItem {
    label: string;
    href: string;
    icon: React.ElementType;
    requires?: string;
    requiresAny?: string[];
}

interface NavGroup {
    title: string;
    items: NavItem[];
    ownerOnly?: boolean;
}

interface SchoolContext {
    school_name: string | null;
    is_owner: boolean;
    allow_teachers: boolean;
    allow_online_mcq_tests: boolean;
    allow_mock_tests: boolean;
    mock_test_parent?: boolean;
    allow_qat_tests: boolean;
    qat_only?: boolean;
    max_teachers: number | null;
    teachers_used: number;
    has_subscription: boolean;
    can_submit_questions?: boolean;
}

interface AuthPageProps {
    qatSavedPaperCount?: number | null;
    auth: {
        user: Record<string, unknown>;
        teacher_permissions?: string[];
        school_context?: SchoolContext | null;
    };
    [key: string]: unknown;
}

const NAV_GROUPS: NavGroup[] = [
    {
        title: 'Paper Generation',
        items: [
            {
                label: 'Generate Paper',
                href: '/papers/generate',
                icon: FilePlusIcon,
                requires: 'generate_papers',
            },

            {
                label: 'Saved Papers',
                href: '/papers',
                icon: BookmarkIcon,
                requiresAny: ['manage_own_papers', 'view_school_papers'],
            },
            {
                label: 'My Templates',
                href: '/templates',
                icon: LayoutTemplateIcon,
                requires: 'manage_own_papers',
            },
            {
                label: 'Online Tests',
                href: '/online-tests',
                icon: SparklesIcon,
                requires: 'manage_online_tests',
            },
            {
                label: 'Mock Tests',
                href: '/mock-tests',
                icon: TargetIcon,
                requiresAny: ['use_mock_tests', 'manage_mock_test_students'],
            },
            {
                label: 'QAT Tests',
                href: '/qa-tests',
                icon: ClipboardListIcon,
                requires: 'generate_papers',
            },
        ],
    },
    {
        title: 'Management',
        ownerOnly: true,
        items: [
            { label: 'My Questions', href: '/my-questions', icon: PenLineIcon },
            { label: 'Teachers', href: '/teachers', icon: UsersIcon },

            {
                label: 'Paper Defaults',
                href: '/customer/settings',
                icon: SettingsIcon,
            },
        ],
    },
    {
        title: 'Analytics',
        ownerOnly: true,
        items: [
            {
                label: 'Activity Log',
                href: '/customer/activity',
                icon: ActivityIcon,
            },
        ],
    },
];

const QAT_NAV: NavItem[] = [
    { label: 'Home', href: '/qa-tests', icon: HomeIcon },
    {
        label: 'Automatic Paper',
        href: '/qa-tests/create/auto',
        icon: ZapIcon,
    },
    {
        label: 'Manual Paper',
        href: '/qa-tests/create/manual',
        icon: PenLineIcon,
    },
    { label: 'My Papers', href: '/qa-tests/papers', icon: BookmarkIcon },
];

function NavLink({
    href,
    icon: Icon,
    label,
    collapsed,
    active,
    count,
    onNavigate,
}: {
    href: string;
    icon: React.ElementType;
    label: string;
    collapsed: boolean;
    active: boolean;
    count?: number | null;
    onNavigate?: () => void;
}) {
    const accessibleLabel = count == null ? label : `${label} (${count})`;

    return (
        <Link
            href={href}
            onClick={onNavigate}
            aria-label={
                collapsed || count != null ? accessibleLabel : undefined
            }
            title={collapsed ? accessibleLabel : undefined}
            className={[
                'group flex items-center gap-2.5 rounded-md text-[13px] font-medium transition-colors duration-150',
                collapsed ? 'justify-center px-0 py-2' : 'px-2.5 py-[7px]',
                active
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-brand-100/70 hover:bg-white/[0.06] hover:text-white',
            ].join(' ')}
        >
            <Icon
                className={[
                    'size-4 shrink-0 transition-colors',
                    active
                        ? 'text-white'
                        : 'text-brand-200/60 group-hover:text-white',
                ].join(' ')}
            />
            {!collapsed && <span className="truncate">{label}</span>}
            {!collapsed && count != null && (
                <span
                    aria-hidden="true"
                    className="ml-auto min-w-5 shrink-0 rounded-full bg-white/15 px-1.5 text-center text-[10px] font-semibold tabular-nums leading-4 text-white"
                >
                    {count}
                </span>
            )}
        </Link>
    );
}

/** Pick the single best-matching nav item for the current url. */
function resolveActiveHref(url: string, hrefs: string[]): string | null {
    // Strip query/hash, then normalize trailing slash.
    const path = url.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';

    let best: string | null = null;

    for (const href of hrefs) {
        const candidate = href.replace(/\/+$/, '') || '/';
        const matches =
            path === candidate ||
            (candidate !== '/' && path.startsWith(candidate + '/'));

        if (matches && (best === null || candidate.length > best.length)) {
            best = candidate;
        }
    }

    return best;
}

function SidebarContent({
    collapsed,
    onNavigate,
}: {
    collapsed: boolean;
    onNavigate?: () => void;
}) {
    const { url } = usePage();
    const page = usePage<AuthPageProps>();
    const user = page.props.auth.user;
    const teacherPermissions = page.props.auth.teacher_permissions ?? [];
    const schoolContext = page.props.auth.school_context ?? null;
    const isOwner = schoolContext?.is_owner ?? false;
    const qatOnly = schoolContext?.qat_only ?? false;
    const mockTestParent = schoolContext?.mock_test_parent ?? false;
    const trialLocked = useQatTrial()?.locked ?? false;
    const qatItems =
        isOwner || teacherPermissions.includes('generate_papers')
            ? QAT_NAV
            : [];
    const schoolName =
        schoolContext?.school_name ??
        (user.school_name as string | null) ??
        (user.name as string);

    const visibleGroups = NAV_GROUPS.map((group) => {
        if (group.ownerOnly && !isOwner) {
            return null;
        }

        const items = group.items.filter((item) => {
            if (mockTestParent && item.href !== '/mock-tests') {
                return false;
            }

            if (item.href === '/my-questions') {
                return schoolContext?.can_submit_questions === true;
            }

            if (
                item.href === '/online-tests' &&
                !schoolContext?.allow_online_mcq_tests
            ) {
                return false;
            }

            if (item.href === '/qa-tests' && !schoolContext?.allow_qat_tests) {
                return false;
            }

            if (
                item.href === '/mock-tests' &&
                !schoolContext?.allow_mock_tests
            ) {
                return false;
            }

            if (isOwner) {
                return true;
            }

            if (item.requiresAny) {
                return item.requiresAny.some((permission) =>
                    teacherPermissions.includes(permission),
                );
            }

            if (!item.requires) {
                return false;
            }

            return teacherPermissions.includes(item.requires);
        });

        return items.length > 0 ? { ...group, items } : null;
    }).filter((g): g is NavGroup => g !== null);

    const qatNavigation = [
        ...qatItems,
        ...visibleGroups.flatMap((group) =>
            group.items.filter((item) => item.href === '/mock-tests'),
        ),
    ];
    const allHrefs = qatOnly
        ? trialLocked
            ? ['/qa-tests/upgrade']
            : qatNavigation.map((item) => item.href)
        : [
              '/dashboard',
              ...visibleGroups.flatMap((g) => g.items.map((i) => i.href)),
          ];
    const activeHref = resolveActiveHref(url, allHrefs);
    const isTeacherAccessPage = /^\/teachers\/\d+\/permissions\/?$/.test(
        url.split('?')[0],
    );

    return (
        <>
            {/* ── Brand ──────────────────────────────────────────────────────── */}
            <div
                className={[
                    'flex h-14 shrink-0 items-center gap-2.5 overflow-hidden border-b border-white/10',
                    collapsed ? 'justify-center px-0' : 'px-4',
                ].join(' ')}
            >
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white shadow-sm">
                    T
                </div>
                {!collapsed && (
                    <div className="min-w-0">
                        <p className="truncate text-sm font-semibold leading-tight text-white">
                            TestMaker
                        </p>
                        <p className="truncate text-[11px] leading-tight text-brand-200/60">
                            {schoolName}
                        </p>
                    </div>
                )}
            </div>

            {/* ── Nav ────────────────────────────────────────────────────────── */}
            <nav
                className={[
                    'flex-1 space-y-4 overflow-y-auto overflow-x-hidden pb-3 pt-3',
                    isTeacherAccessPage ? 'scrollbar-hidden' : 'scrollbar-slim',
                    collapsed ? 'px-2' : 'px-3',
                ].join(' ')}
            >
                {qatOnly ? (
                    <div className="space-y-0.5">
                        {qatNavigation.map((item) =>
                            trialLocked && item.href !== '/qa-tests' ? (
                                <span
                                    key={item.href}
                                    role="link"
                                    aria-disabled="true"
                                    aria-label={`${item.label} (locked)`}
                                    title={`${item.label} (locked)`}
                                    className={`flex items-center gap-2.5 rounded-md py-[7px] text-[13px] font-medium text-brand-200/45 ${collapsed ? 'justify-center' : 'px-2.5'}`}
                                >
                                    <item.icon
                                        aria-hidden="true"
                                        className="size-4 shrink-0"
                                    />
                                    {!collapsed && (
                                        <>
                                            <span className="truncate">
                                                {item.label}
                                            </span>
                                            <LockKeyholeIcon
                                                aria-hidden="true"
                                                className="ml-auto size-3 shrink-0"
                                            />
                                        </>
                                    )}
                                </span>
                            ) : (
                                <NavLink
                                    key={item.href}
                                    href={
                                        trialLocked
                                            ? '/qa-tests/upgrade'
                                            : item.href
                                    }
                                    icon={item.icon}
                                    label={item.label}
                                    collapsed={collapsed}
                                    active={
                                        activeHref ===
                                        (trialLocked
                                            ? '/qa-tests/upgrade'
                                            : item.href)
                                    }
                                    count={
                                        item.href === '/qa-tests/papers'
                                            ? page.props.qatSavedPaperCount
                                            : undefined
                                    }
                                    onNavigate={onNavigate}
                                />
                            ),
                        )}
                    </div>
                ) : !mockTestParent ? (
                    <NavLink
                        href="/dashboard"
                        icon={LayoutDashboardIcon}
                        label="Dashboard"
                        collapsed={collapsed}
                        active={activeHref === '/dashboard'}
                        onNavigate={onNavigate}
                    />
                ) : null}

                {/* Groups */}
                {!qatOnly &&
                    visibleGroups.map((group) => (
                        <div key={group.title}>
                            {collapsed ? (
                                <div className="mx-auto mb-2 h-px w-5 bg-white/10" />
                            ) : !mockTestParent ? (
                                <p className="mb-1 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-brand-200/50">
                                    {group.title}
                                </p>
                            ) : null}
                            <div className="space-y-0.5">
                                {group.items.map((item) => (
                                    <NavLink
                                        key={item.href}
                                        href={item.href}
                                        icon={item.icon}
                                        label={item.label}
                                        collapsed={collapsed}
                                        active={activeHref === item.href}
                                        onNavigate={onNavigate}
                                    />
                                ))}
                            </div>
                        </div>
                    ))}
            </nav>

            {/* ── Contact card ───────────────────────────────────────────────── */}
            {!collapsed && (
                <div className="mx-3 mb-3 rounded-xl border border-white/15 bg-gradient-to-br from-white/10 to-brand-800/40 p-3 shadow-sm">
                    <div className="mb-3 flex items-center gap-2.5">
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-400/20 text-brand-100">
                            <HeadsetIcon className="size-4" />
                        </div>
                        <div>
                            <p className="text-xs font-semibold text-white">
                                Need help?
                            </p>
                            <p className="text-[11px] text-brand-100/70">
                                Contact TestMaker
                            </p>
                        </div>
                    </div>
                    <div className="border-t border-white/10 pt-3">
                        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-brand-100/60">
                            Email
                        </p>
                        <a
                            href={`mailto:${CONTACT_EMAIL}`}
                            className="block whitespace-nowrap text-[13px] font-medium tracking-tight text-white hover:underline"
                        >
                            {CONTACT_EMAIL}
                        </a>
                        <p className="mb-1 mt-3 text-[10px] font-semibold uppercase tracking-wide text-brand-100/60">
                            Call / WhatsApp
                        </p>
                        <div className="space-y-1">
                            {PUBLIC_CONTACT_PHONES.map((phone) => (
                                <a
                                    key={phone.display}
                                    href={`tel:${phone.tel}`}
                                    className="block text-[13px] font-medium text-white hover:underline"
                                >
                                    {phone.display}
                                </a>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}

export function CustomerSidebar() {
    const { collapsed, mobileOpen, setMobileOpen } = useCustomerSidebar();

    return (
        <>
            {/* ── Desktop ────────────────────────────────────────────────────── */}
            <aside
                data-customer-sidebar
                className={[
                    'hidden h-screen shrink-0 flex-col overflow-hidden bg-brand-950 transition-[width] duration-200 md:flex',
                    collapsed ? 'w-16' : 'w-60',
                ].join(' ')}
            >
                <SidebarContent collapsed={collapsed} />
            </aside>

            {/* ── Mobile drawer ──────────────────────────────────────────────── */}
            {mobileOpen && (
                <div className="fixed inset-0 z-50 md:hidden">
                    <div
                        className="absolute inset-0 bg-slate-950/50"
                        onClick={() => setMobileOpen(false)}
                    />
                    <aside
                        data-customer-sidebar
                        className="absolute inset-y-0 left-0 flex w-60 flex-col overflow-hidden bg-brand-950 shadow-xl"
                    >
                        <button
                            onClick={() => setMobileOpen(false)}
                            className="absolute right-3 top-3.5 flex size-7 items-center justify-center rounded-md text-brand-200/70 transition-colors hover:bg-white/10 hover:text-white"
                            aria-label="Close menu"
                        >
                            <XIcon className="size-4" />
                        </button>
                        <SidebarContent
                            collapsed={false}
                            onNavigate={() => setMobileOpen(false)}
                        />
                    </aside>
                </div>
            )}
        </>
    );
}
