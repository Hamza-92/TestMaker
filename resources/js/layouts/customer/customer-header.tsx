import { Link, router, usePage } from '@inertiajs/react';
import {
    BellIcon,
    ChevronDownIcon,
    ExternalLinkIcon,
    HeadsetIcon,
    LogOutIcon,
    MailIcon,
    MenuIcon,
    MessageCircleIcon,
    MonitorIcon,
    MoonIcon,
    PanelLeftCloseIcon,
    PanelLeftOpenIcon,
    PhoneIcon,
    SearchIcon,
    SettingsIcon,
    SunIcon,
    UserIcon,
} from 'lucide-react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAppearance } from '@/hooks/use-appearance';
import type { Appearance } from '@/hooks/use-appearance';
import { CONTACT_EMAIL, PUBLIC_CONTACT_PHONES } from '@/lib/contact';
import { useCustomerSidebar } from './customer-layout';

function greeting(): string {
    const h = new Date().getHours();

    if (h < 12) {
        return 'Good morning';
    }

    if (h < 17) {
        return 'Good afternoon';
    }

    return 'Good evening';
}

const iconButtonClasses =
    'flex size-8 cursor-pointer items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100';

function SidebarToggle() {
    const { collapsed, toggleCollapsed, setMobileOpen } = useCustomerSidebar();

    return (
        <>
            {/* Mobile: open the drawer */}
            <button
                onClick={() => setMobileOpen(true)}
                className={`${iconButtonClasses} md:hidden`}
                aria-label="Open menu"
            >
                <MenuIcon className="size-4" />
            </button>

            {/* Desktop: collapse / expand */}
            <button
                onClick={toggleCollapsed}
                className={`${iconButtonClasses} hidden md:flex`}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
                {collapsed ? (
                    <PanelLeftOpenIcon className="size-4" />
                ) : (
                    <PanelLeftCloseIcon className="size-4" />
                )}
            </button>
        </>
    );
}

function AppearanceToggle() {
    const { appearance, updateAppearance } = useAppearance();
    const cycle: Appearance[] = ['light', 'dark', 'system'];
    const next = cycle[(cycle.indexOf(appearance) + 1) % cycle.length];

    const Icon =
        appearance === 'dark'
            ? MoonIcon
            : appearance === 'light'
              ? SunIcon
              : MonitorIcon;

    return (
        <button
            onClick={() => updateAppearance(next)}
            className={iconButtonClasses}
            title={`Switch to ${next} mode`}
        >
            <Icon className="size-4" />
        </button>
    );
}

function NotificationBell() {
    const count = 0;

    return (
        <button className={`${iconButtonClasses} relative`}>
            <BellIcon className="size-4" />
            {count > 0 && (
                <span className="absolute right-1.5 top-1.5 flex size-2 items-center justify-center rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900" />
            )}
        </button>
    );
}

function LogoutMenuItem() {
    return (
        <form action="/logout" method="post">
            <input
                type="hidden"
                name="_token"
                value={
                    (
                        document.querySelector(
                            'meta[name=csrf-token]',
                        ) as HTMLMetaElement
                    )?.content ?? ''
                }
            />
            <DropdownMenuItem asChild variant="destructive">
                <button
                    type="submit"
                    className="w-full cursor-pointer !text-rose-700 hover:!text-rose-800"
                >
                    <LogOutIcon className="!text-rose-700" />
                    Log out
                </button>
            </DropdownMenuItem>
        </form>
    );
}

function SupportMenu() {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                aria-label="Need help?"
                title="Contact TestMaker"
                className="mr-1 flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-brand-50 px-2.5 text-xs font-semibold text-brand-700 hover:bg-brand-100 data-[state=open]:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-200 dark:hover:bg-brand-500/25"
            >
                <HeadsetIcon className="size-4" />
                <span className="hidden sm:inline">Need help?</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="end"
                sideOffset={8}
                collisionPadding={10}
                className="max-h-[var(--radix-dropdown-menu-content-available-height)] w-72 max-w-[calc(100vw-20px)] overflow-y-auto rounded-xl p-2 shadow-lg"
            >
                <DropdownMenuLabel className="px-2 py-2 text-sm font-semibold">
                    Contact TestMaker
                </DropdownMenuLabel>
                <DropdownMenuItem asChild>
                    <a
                        href={`mailto:${CONTACT_EMAIL}`}
                        className="min-h-10 cursor-pointer rounded-lg text-[13px] font-medium"
                    >
                        <MailIcon className="text-brand-600 dark:text-brand-300" />
                        {CONTACT_EMAIL}
                    </a>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {PUBLIC_CONTACT_PHONES.map((phone) => (
                    <div
                        key={phone.tel}
                        className="flex items-center gap-1 py-0.5"
                    >
                        <DropdownMenuItem asChild>
                            <a
                                href={`tel:${phone.tel}`}
                                aria-label={`Call ${phone.display}`}
                                className="min-h-10 flex-1 cursor-pointer rounded-lg text-[13px] font-medium tabular-nums"
                            >
                                <PhoneIcon className="text-brand-600 dark:text-brand-300" />
                                {phone.display}
                            </a>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                            <a
                                href={`https://wa.me/${phone.whatsapp}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`WhatsApp ${phone.display} (opens in a new tab)`}
                                className="min-h-10 cursor-pointer rounded-lg text-xs font-semibold text-emerald-700 focus:bg-emerald-50 focus:text-emerald-800 dark:text-emerald-300 dark:focus:bg-emerald-950 dark:focus:text-emerald-200"
                            >
                                <MessageCircleIcon className="text-current" />
                                WhatsApp
                            </a>
                        </DropdownMenuItem>
                    </div>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function UserMenu({ showSettings }: { showSettings: boolean }) {
    const page = usePage<{ auth: { user: Record<string, unknown> } }>();
    const user = page.props.auth.user;
    const name = user.name as string;
    const schoolName = (user.school_name as string | null) ?? '';
    const initials = name
        .split(' ')
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase();

    return (
        <DropdownMenu>
            <DropdownMenuTrigger className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 outline-none transition-colors hover:bg-slate-100 data-[state=open]:bg-slate-100 dark:hover:bg-slate-800 dark:data-[state=open]:bg-slate-800">
                <div className="flex size-7 items-center justify-center rounded-full bg-brand-600 text-[11px] font-semibold text-white">
                    {initials}
                </div>
                <div className="hidden text-left sm:block">
                    <p className="text-[13px] font-medium leading-none text-slate-800 dark:text-slate-100">
                        {name}
                    </p>
                    {schoolName && (
                        <p className="mt-0.5 text-[11px] leading-none text-slate-500 dark:text-slate-400">
                            {schoolName}
                        </p>
                    )}
                </div>
                <ChevronDownIcon className="size-3.5 text-slate-400" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                    <p className="text-sm font-medium">{name}</p>
                    <p className="truncate text-xs font-normal text-muted-foreground">
                        {user.email as string}
                    </p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                    <Link href="/customer/profile" className="cursor-pointer">
                        <UserIcon />
                        Profile
                    </Link>
                </DropdownMenuItem>
                {showSettings && (
                    <DropdownMenuItem asChild>
                        <Link
                            href="/customer/settings"
                            className="cursor-pointer"
                        >
                            <SettingsIcon />
                            Settings
                        </Link>
                    </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <LogoutMenuItem />
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

export function CustomerHeader({ mockOnly }: { mockOnly: boolean }) {
    const page = usePage<{
        auth: {
            user: Record<string, unknown>;
            is_impersonating?: boolean;
            is_teacher_impersonating?: boolean;
            school_context?: { qat_only?: boolean } | null;
        };
        legacyWebsiteUrl: string | null;
    }>();
    const user = page.props.auth.user;
    const qatOnly = page.props.auth.school_context?.qat_only ?? false;
    const isImpersonating = Boolean(page.props.auth.is_impersonating);
    const isTeacherImpersonating = Boolean(
        page.props.auth.is_teacher_impersonating,
    );
    const schoolName =
        (user.school_name as string | null) ?? (user.name as string);

    return (
        <header
            data-customer-header
            className="flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-3 dark:border-slate-800 dark:bg-slate-900 md:px-5"
        >
            {mockOnly ? (
                <Link
                    href="/mock-tests"
                    aria-label="TestMaker Mock Tests home"
                    className="flex shrink-0 items-center gap-2 rounded-lg text-sm font-bold text-slate-900 dark:text-white"
                >
                    <span className="grid size-8 place-items-center rounded-lg bg-brand-600 text-white">
                        T
                    </span>
                    <span
                        className={
                            isImpersonating || isTeacherImpersonating
                                ? 'hidden sm:inline'
                                : undefined
                        }
                    >
                        TestMaker
                    </span>
                </Link>
            ) : (
                <SidebarToggle />
            )}

            {/* ── Greeting ───────────────────────────────────────────────────── */}
            <p className="hidden min-w-0 flex-1 truncate text-sm text-slate-500 dark:text-slate-400 lg:block">
                {greeting()},{' '}
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                    {schoolName}
                </span>
            </p>

            {!mockOnly && !qatOnly && page.props.legacyWebsiteUrl && (
                <a
                    href="/site-switch/to-old"
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Visit Old Website"
                    aria-label="Visit Old Website (opens in a new tab)"
                    className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-brand-700 bg-brand-600 px-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-brand-400 dark:bg-brand-500 dark:hover:bg-brand-600"
                >
                    <ExternalLinkIcon className="size-4 shrink-0" />
                    <span className="hidden sm:inline">
                        <span className="hidden lg:inline">Visit </span>
                        Old Website
                    </span>
                </a>
            )}

            {/* ── Search ─────────────────────────────────────────────────────── */}
            {qatOnly || mockOnly ? (
                <div className="flex-1 lg:hidden" />
            ) : (
                <div className="relative min-w-0 flex-1 lg:max-w-xs">
                    <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                    <input
                        type="search"
                        placeholder="Search papers, questions…"
                        className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-3 text-[13px] text-slate-800 outline-none transition-colors placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-brand-400 dark:focus:bg-slate-900 dark:focus:ring-brand-400/20"
                    />
                </div>
            )}

            {/* ── Actions ────────────────────────────────────────────────────── */}
            <div className="flex items-center gap-0.5">
                {isImpersonating && (
                    <button
                        type="button"
                        onClick={() => router.post('/impersonation/stop')}
                        className="mr-1 rounded-md px-2 py-1.5 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-50"
                    >
                        Return to Superadmin
                    </button>
                )}
                {isTeacherImpersonating && (
                    <button
                        type="button"
                        onClick={() =>
                            router.post('/teacher-impersonation/stop')
                        }
                        className="mr-1 rounded-md px-2 py-1.5 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-50"
                    >
                        Return to School
                    </button>
                )}
                {mockOnly && <SupportMenu />}
                {!mockOnly && !qatOnly && <NotificationBell />}
                <AppearanceToggle />
                <div className="mx-1.5 h-5 w-px bg-slate-200 dark:bg-slate-700" />
                <UserMenu showSettings={!qatOnly && !mockOnly} />
            </div>
        </header>
    );
}
