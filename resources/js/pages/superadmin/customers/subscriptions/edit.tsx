import { Head, Link, useForm } from '@inertiajs/react';
import {
    ArrowLeftIcon,
    CalendarIcon,
    ClipboardListIcon,
    FileTextIcon,
    HashIcon,
    SaveIcon,
    SchoolIcon,
    UsersIcon,
} from 'lucide-react';
import { useRef } from 'react';
import { MockPortalAccess  } from '@/components/mock-portal-access';
import type {PortalSettings} from '@/components/mock-portal-access';
import { HierarchicalAccessControl } from '@/components/subscription-access-control';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import type {
    AccessClass,
    AccessPattern,
    AccessSubject,
    ClassSubjectMap,
    PatternClassMap,
    SubscriptionAccessScope,
} from '@/lib/subscription-access';

interface Customer {
    id: number;
    name: string;
    email: string;
    school_name: string | null;
}

interface SubscriptionData {
    id: number;
    name: string;
    amount: string;
    allowed_questions: number | null;
    remaining_questions: number | null;
    started_at: string | null;
    expired_at: string | null;
    payment_due_date: string | null;
    status: string;
    allow_teachers: boolean;
    allow_online_mcq_tests: boolean;
    mock_only: boolean;
    mock_portals: PortalSettings;
    allow_qat_tests: boolean;
    allow_subjective_answers: boolean;
    max_teachers: number | null;
    is_question_based: boolean;
    access_scope: SubscriptionAccessScope | null;
}

interface Props {
    customer: Customer;
    subscription: SubscriptionData;
    planNames: string[];
    patterns: AccessPattern[];
    classes: AccessClass[];
    subjects: AccessSubject[];
    patternClassMap: PatternClassMap;
    classSubjectMap: ClassSubjectMap;
}

interface FormData {
    name: string;
    amount: string;
    is_question_based: boolean;
    allowed_questions: string;
    remaining_questions: string | null;
    started_at: string;
    expired_at: string;
    payment_due_date: string;
    status: string;
    access_scope: SubscriptionAccessScope | null;
    allow_teachers: boolean;
    allow_online_mcq_tests: boolean;
    mock_only: boolean;
    mock_portals: string;
    allow_qat_tests: boolean;
    allow_subjective_answers: boolean;
    max_teachers: string;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionHeader({ icon, title, description }: { icon: React.ReactNode; title: string; description?: string }) {
    return (
        <div className="flex min-w-0 items-start gap-3">
            <div className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
                {icon}
            </div>
            <div className="min-w-0">
                <p className="text-sm font-medium">{title}</p>
                {description && <p className="text-muted-foreground text-xs">{description}</p>}
            </div>
        </div>
    );
}

function Field({
    label,
    htmlFor,
    required,
    error,
    hint,
    children,
}: {
    label: string;
    htmlFor?: string;
    required?: boolean;
    error?: string;
    hint?: string;
    children: React.ReactNode;
}) {
    return (
        <div className="min-w-0 space-y-1.5">
            <Label htmlFor={htmlFor} className="flex items-center gap-1">
                {label}
                {required && <span className="text-destructive text-xs">*</span>}
            </Label>
            {children}
            {hint && !error && <p className="text-muted-foreground text-xs">{hint}</p>}
            {error && <p className="text-destructive text-xs">{error}</p>}
        </div>
    );
}

function InputWithIcon({ icon, ...props }: React.ComponentProps<'input'> & { icon: React.ReactNode }) {
    return (
        <div className="relative min-w-0">
            <div className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 [&_svg]:size-4">
                {icon}
            </div>
            <Input className="pl-9" {...props} />
        </div>
    );
}

function ToggleField({ icon, label, checked, onCheckedChange }: {
    icon: React.ReactNode;
    label: string;
    checked: boolean;
    onCheckedChange: (checked: boolean) => void;
}) {
    return (
        <div className="min-w-0 space-y-1.5">
            <Label>{label}</Label>
            <div className="border-input flex h-9 items-center gap-2 rounded-md border px-3">
                <span className="text-muted-foreground [&_svg]:size-4">{icon}</span>
                <span className="text-muted-foreground flex-1 text-sm">{checked ? 'Yes' : 'No'}</span>
                <Switch checked={checked} onCheckedChange={onCheckedChange} />
            </div>
        </div>
    );
}

function CompletionRing({ percent }: { percent: number }) {
    const r      = 20;
    const circ   = 2 * Math.PI * r;
    const offset = circ - (percent / 100) * circ;
    const color  = percent === 100 ? '#10b981' : percent >= 60 ? '#f59e0b' : '#6366f1';
    return (
        <div className="flex shrink-0 items-center gap-2">
            <div className="relative size-12">
                <svg className="size-full -rotate-90" viewBox="0 0 48 48">
                    <circle cx="24" cy="24" r={r} fill="none" strokeWidth="4" className="stroke-muted" />
                    <circle cx="24" cy="24" r={r} fill="none" strokeWidth="4" stroke={color}
                        strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round"
                        style={{ transition: 'stroke-dashoffset 0.3s ease' }}
                    />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold" style={{ color }}>
                    {percent}%
                </span>
            </div>
            <div className="hidden text-right sm:block">
                <p className="text-xs font-medium">Subscription</p>
                <p className="text-muted-foreground text-xs">{percent === 100 ? 'Complete' : 'In progress'}</p>
            </div>
        </div>
    );
}

function DateInput({ className, ...props }: Omit<React.ComponentProps<'input'>, 'type'>) {
    const ref = useRef<HTMLInputElement>(null);
    return (
        <div className="relative">
            <Input
                ref={ref}
                type="date"
                className={`pr-9${className ? ` ${className}` : ''}`}
                {...props}
            />
            <button
                type="button"
                tabIndex={-1}
                onClick={() => ref.current?.showPicker?.()}
                className="text-muted-foreground absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer"
            >
                <CalendarIcon className="size-4" />
            </button>
        </div>
    );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function EditCustomerSubscription({ customer, subscription, planNames, patterns, classes, subjects, patternClassMap, classSubjectMap }: Props) {
    const initialAllowedQuestions =
        subscription.allowed_questions ??
        (subscription.is_question_based ? 0 : null);
    const { data, setData, put, processing, errors } = useForm<FormData>({
        name: subscription.name,
        amount: subscription.amount,
        is_question_based: subscription.is_question_based,
        allowed_questions: initialAllowedQuestions?.toString() ?? '',
        remaining_questions: null,
        started_at: subscription.started_at ?? '',
        expired_at: subscription.expired_at ?? '',
        payment_due_date: subscription.payment_due_date ?? '',
        status: subscription.status,
        access_scope: subscription.access_scope,
        allow_teachers: subscription.allow_teachers,
        allow_online_mcq_tests: subscription.allow_online_mcq_tests,
        mock_only: subscription.mock_only,
        mock_portals: JSON.stringify({...subscription.mock_portals}),
        allow_qat_tests: subscription.allow_qat_tests,
        allow_subjective_answers: subscription.allow_subjective_answers,
        max_teachers: subscription.max_teachers != null ? String(subscription.max_teachers) : '',
    });

    const allowedQuestions = initialAllowedQuestions ?? 0;
    const usedQuestions = subscription.is_question_based
        ? allowedQuestions -
          (subscription.remaining_questions ?? allowedQuestions)
        : 0;
    const automaticBalance =
        data.allowed_questions === ''
            ? ''
            : String(
                  Math.max(0, Number(data.allowed_questions) - usedQuestions),
              );

    const completionPercent = Math.round(
        [
            data.name,
            data.amount,
            data.expired_at,
            !data.is_question_based || Boolean(data.allowed_questions),
            !data.allow_teachers || Boolean(data.max_teachers),
        ].filter(Boolean).length / 5 * 100,
    );

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        put(`/superadmin/customers/${customer.id}/subscriptions/${subscription.id}`);
    };

    return (
        <>
            <Head title={`Edit Subscription — ${subscription.name}`} />

            <div className="w-full min-w-0 space-y-6 p-4 md:p-6">
                <div className="flex min-w-0 items-center gap-4">
                    <Link
                        href={`/superadmin/customers/${customer.id}/subscriptions/${subscription.id}`}
                        className="hover:bg-accent border-input flex size-9 shrink-0 items-center justify-center rounded-lg border transition-colors"
                    >
                        <ArrowLeftIcon className="size-4" />
                    </Link>
                    <div className="flex-1">
                        <h1 className="h1-semibold">Edit Subscription</h1>
                    </div>
                    <CompletionRing percent={completionPercent} />
                </div>

                <div className="w-full min-w-0 rounded-xl border p-5 shadow-sm">
                    <SectionHeader
                        icon={<SchoolIcon className="size-4" />}
                        title={customer.name}
                        description={customer.school_name ?? customer.email}
                    />
                </div>

                <form onSubmit={handleSubmit} className="w-full min-w-0 space-y-5">

                    {/* ── Subscription Details ───────────────────────────────── */}
                    <div className="w-full min-w-0 space-y-5 rounded-xl border p-5 shadow-sm">
                        <SectionHeader icon={<FileTextIcon className="size-4" />} title="Subscription" />
                        <Separator />

                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                            <Field label="Plan Name" required error={errors.name}>
                                {data.mock_only ? (
                                    <Input value={data.name} required maxLength={255} onChange={(e) => setData('name', e.target.value)} />
                                ) : (
                                <Select value={data.name} onValueChange={(value) => setData('name', value)}>
                                    <SelectTrigger className="w-full">
                                        <SelectValue placeholder="Select plan name" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {subscription.name && !planNames.includes(subscription.name) && (
                                            <SelectItem value={subscription.name}>{subscription.name}</SelectItem>
                                        )}
                                        {planNames.map((name) => (
                                            <SelectItem key={name} value={name}>{name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                )}
                            </Field>

                            <Field label="Amount" required error={errors.amount}>
                                <div className="relative">
                                    <div className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm font-medium">
                                        Rs.
                                    </div>
                                    <Input
                                        type="number"
                                        min="0"
                                        step="1"
                                        onKeyDown={(e) => ['e', 'E', '+', '-', '.'].includes(e.key) && e.preventDefault()}
                                        className="pl-11"
                                        value={data.amount}
                                        onChange={(e) => setData('amount', e.target.value)}
                                    />
                                </div>
                            </Field>

                            <Field label="Start Date" required error={errors.started_at}>
                                <DateInput
                                    value={data.started_at}
                                    onChange={(e) => setData('started_at', e.target.value)}
                                />
                            </Field>

                            <Field label="Expiry Date" required error={errors.expired_at}>
                                <DateInput
                                    min={data.started_at || undefined}
                                    value={data.expired_at}
                                    onChange={(e) => setData('expired_at', e.target.value)}
                                />
                            </Field>

                            <Field
                                label="Payment Due Date"
                                error={errors.payment_due_date}
                            >
                                <DateInput
                                    min={data.started_at || undefined}
                                    max={data.expired_at || undefined}
                                    value={data.payment_due_date}
                                    onChange={(e) => setData('payment_due_date', e.target.value)}
                                />
                            </Field>

                            <Field label="Duration (days)">
                                <Input
                                    type="number"
                                    disabled
                                    value={(() => {
                                        if (!data.started_at || !data.expired_at) return '';
                                        const diff = Math.round(
                                            (new Date(data.expired_at).getTime() - new Date(data.started_at).getTime()) /
                                            86_400_000,
                                        );
                                        return diff > 0 ? String(diff) : '';
                                    })()}
                                    placeholder="—"
                                    className="bg-muted/40 text-muted-foreground cursor-default"
                                />
                            </Field>

                            <Field label="Status" required error={errors.status}>
                                <Select value={data.status} onValueChange={(value) => setData('status', value)}>
                                    <SelectTrigger className="w-full">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="active">Active</SelectItem>
                                        <SelectItem value="expired">Expired</SelectItem>
                                        <SelectItem value="cancelled">Cancelled</SelectItem>
                                    </SelectContent>
                                </Select>
                            </Field>

                            {!data.mock_only && <>
                            <ToggleField
                                icon={<ClipboardListIcon />}
                                label="Question Based"
                                checked={data.is_question_based}
                                onCheckedChange={(checked) => {
                                    setData('is_question_based', checked);

                                    if (!checked) {
                                        setData('allowed_questions', '');
                                        setData('remaining_questions', null);
                                    }
                                }}
                            />

                            {data.is_question_based && (
                                <Field label="Allowed Questions" required error={errors.allowed_questions}>
                                    <InputWithIcon
                                        icon={<HashIcon />}
                                        type="number"
                                        min="0"
                                        value={data.allowed_questions}
                                        onChange={(e) => setData('allowed_questions', e.target.value)}
                                    />
                                </Field>
                            )}

                            {data.is_question_based && (
                                <Field
                                    label="Remaining Questions"
                                    htmlFor="remaining_questions"
                                    error={errors.remaining_questions}
                                >
                                    <InputWithIcon
                                        icon={<HashIcon />}
                                        id="remaining_questions"
                                        type="number"
                                        min="0"
                                        max={
                                            data.allowed_questions || undefined
                                        }
                                        step="1"
                                        required
                                        aria-invalid={Boolean(
                                            errors.remaining_questions,
                                        )}
                                        value={
                                            data.remaining_questions ??
                                            automaticBalance
                                        }
                                        onChange={(e) => {
                                            const value = e.target.value;

                                            setData(
                                                'remaining_questions',
                                                value === automaticBalance
                                                    ? null
                                                    : value,
                                            );
                                        }}
                                    />
                                </Field>
                            )}

                            <ToggleField
                                icon={<UsersIcon />}
                                label="Allow Teachers"
                                checked={data.allow_teachers}
                                onCheckedChange={(checked) => {
                                    setData('allow_teachers', checked);
                                    if (!checked) setData('max_teachers', '');
                                }}
                            />

                            {data.allow_teachers && (
                                <Field label="Max Teachers" error={errors.max_teachers}>
                                    <InputWithIcon
                                        icon={<UsersIcon />}
                                        type="number"
                                        min="1"
                                        value={data.max_teachers}
                                        onChange={(e) => setData('max_teachers', e.target.value)}
                                    />
                                </Field>
                            )}

                            <ToggleField
                                icon={<ClipboardListIcon />}
                                label="Online MCQ Tests"
                                checked={data.allow_online_mcq_tests}
                                onCheckedChange={(checked) => setData('allow_online_mcq_tests', checked)}
                            />

                            <ToggleField
                                icon={<ClipboardListIcon />}
                                label="Subjective Answers"
                                checked={data.allow_subjective_answers}
                                onCheckedChange={(checked) => setData('allow_subjective_answers', checked)}
                            />
                            <ToggleField
                                icon={<ClipboardListIcon />}
                                label="QAT Tests"
                                checked={data.allow_qat_tests}
                                onCheckedChange={(checked) => setData('allow_qat_tests', checked)}
                            />
                            </>}
                        </div>
                    </div>

                    {/* ── Access Control ─────────────────────────────────────── */}
                    {!data.mock_only && <HierarchicalAccessControl
                        patterns={patterns}
                        classes={classes}
                        subjects={subjects}
                        patternClassMap={patternClassMap}
                        classSubjectMap={classSubjectMap}
                        value={data.access_scope}
                        onChange={(val) => setData('access_scope', val)}
                        error={errors.access_scope}
                    />}

                    <MockPortalAccess
                        customerId={customer.id}
                        standalone={data.mock_only}
                        standardScope={data.access_scope}
                        value={data.mock_portals}
                        onChange={(value) => setData('mock_portals', value)}
                        error={errors.mock_portals}
                        catalog={{ patterns, classes, subjects, patternClassMap, classSubjectMap }}
                    />

                    {/* ── Actions ──────────────────────────────────────────────── */}
                    <div className="flex items-center justify-end gap-3 pb-2">
                        <Link
                            href={`/superadmin/customers/${customer.id}/subscriptions/${subscription.id}`}
                            className="border-input hover:bg-accent flex h-9 items-center gap-2 rounded-lg border px-4 text-sm font-medium transition-colors"
                        >
                            Cancel
                        </Link>
                        <button
                            type="submit"
                            disabled={processing}
                            className="bg-primary text-primary-foreground hover:bg-primary/90 flex h-9 items-center gap-2 rounded-lg px-5 text-sm font-medium shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            <SaveIcon className="size-4" />
                            {processing ? 'Saving...' : 'Save Changes'}
                        </button>
                    </div>
                </form>
            </div>
        </>
    );
}

EditCustomerSubscription.layout = {
    breadcrumbs: [
        { title: 'Dashboard', href: '/dashboard' },
        { title: 'Customers', href: '/superadmin/customers' },
        { title: 'Edit Subscription' },
    ],
};
