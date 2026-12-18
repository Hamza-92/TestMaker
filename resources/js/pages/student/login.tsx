import { Head, useForm } from '@inertiajs/react';
import {
    ArrowRightIcon,
    LockKeyholeIcon,
    SquareCheckBigIcon,
    UserRoundIcon,
} from 'lucide-react';
import type { FormEvent } from 'react';
import PasswordInput from '@/components/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';

const inputClass =
    'h-12 rounded-xl border-brand-100 bg-brand-50/60 pl-11 shadow-none focus-visible:border-brand-500 focus-visible:ring-brand-500/20 dark:border-white/10 dark:bg-white/5';

export default function StudentLogin() {
    const form = useForm({ username: '', password: '' });
    const error = form.errors.username ?? form.errors.password;

    function signIn(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.post('/student/login', { onFinish: () => form.reset('password') });
    }

    return (
        <main className="relative isolate grid min-h-dvh place-items-center bg-gradient-to-br from-cyan-50 via-indigo-50 to-violet-100 px-4 py-8 dark:from-slate-950 dark:via-indigo-950 dark:to-violet-950">
            <Head title="Student sign-in" />
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
            >
                <div className="absolute -left-40 -top-52 size-[36rem] rounded-full bg-gradient-to-br from-cyan-200 via-sky-300 to-brand-400 opacity-80 dark:opacity-35 sm:-left-36 sm:-top-72 sm:size-[47rem]" />
                <div className="absolute -left-20 -top-[7.5rem] size-[36rem] rounded-full border border-white/55 dark:border-sky-300/25 sm:-left-10 sm:-top-48 sm:size-[47rem]" />
                <div className="absolute -bottom-[15.75rem] -right-[11.5rem] size-[38rem] rounded-full bg-gradient-to-tl from-fuchsia-300 via-violet-300 to-indigo-300 opacity-90 dark:opacity-35 sm:-bottom-[22.75rem] sm:-right-[9.25rem] sm:size-[53rem]" />
                <div className="absolute -bottom-[15.75rem] -right-[6.5rem] size-[38rem] rounded-full border border-white/60 dark:border-violet-300/25 sm:-bottom-[20.25rem] sm:-right-20 sm:size-[53rem]" />
                <div className="absolute right-[13%] top-[13%] hidden h-24 w-32 opacity-45 [background-image:radial-gradient(#818cf8_1.5px,transparent_1.5px)] [background-size:13px_13px] md:block" />
            </div>
            <section
                aria-labelledby="student-sign-in-title"
                className="relative w-full max-w-md overflow-hidden rounded-[1.75rem] border border-white/80 bg-card shadow-[0_28px_90px_-30px_rgba(49,46,129,0.4)] dark:border-white/15"
            >
                <div
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-cyan-400 via-brand-500 to-violet-500"
                />
                <div className="px-6 py-9 sm:px-10 sm:py-11">
                    <header className="mb-8">
                        <div className="mb-5 flex items-center gap-2.5 text-base font-bold tracking-tight">
                            <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-sky-500 via-brand-600 to-indigo-600 text-white shadow-md shadow-brand-600/25">
                                <SquareCheckBigIcon
                                    aria-hidden="true"
                                    className="size-5"
                                />
                            </span>
                            TestMaker
                        </div>
                        <h1
                            id="student-sign-in-title"
                            className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl"
                        >
                            Student sign-in
                        </h1>
                    </header>
                    <form onSubmit={signIn} className="space-y-5">
                        <div className="space-y-2">
                            <Label htmlFor="student-username">Username</Label>
                            <div className="relative">
                                <UserRoundIcon
                                    aria-hidden="true"
                                    className="pointer-events-none absolute left-4 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground"
                                />
                                <Input
                                    id="student-username"
                                    name="username"
                                    className={inputClass}
                                    value={form.data.username}
                                    onChange={(event) =>
                                        form.setData(
                                            'username',
                                            event.target.value,
                                        )
                                    }
                                    autoComplete="username"
                                    autoCapitalize="none"
                                    spellCheck={false}
                                    maxLength={40}
                                    required
                                    aria-invalid={Boolean(form.errors.username)}
                                    aria-describedby={
                                        form.errors.username
                                            ? 'student-sign-in-error'
                                            : undefined
                                    }
                                />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="student-password">Password</Label>
                            <div className="relative">
                                <LockKeyholeIcon
                                    aria-hidden="true"
                                    className="pointer-events-none absolute left-4 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground"
                                />
                                <PasswordInput
                                    id="student-password"
                                    name="password"
                                    appearance="customer"
                                    className={inputClass}
                                    value={form.data.password}
                                    onChange={(event) =>
                                        form.setData(
                                            'password',
                                            event.target.value,
                                        )
                                    }
                                    autoComplete="current-password"
                                    required
                                    aria-invalid={Boolean(form.errors.password)}
                                    aria-describedby={
                                        form.errors.password
                                            ? 'student-sign-in-error'
                                            : undefined
                                    }
                                />
                            </div>
                        </div>
                        {error && (
                            <p
                                id="student-sign-in-error"
                                role="alert"
                                className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive"
                            >
                                {error}
                            </p>
                        )}
                        <Button
                            type="submit"
                            className="relative h-12 w-full rounded-xl bg-gradient-to-r from-brand-600 to-indigo-600 font-semibold text-white shadow-lg shadow-indigo-600/25 hover:from-brand-700 hover:to-indigo-700 focus-visible:ring-brand-500/40"
                            disabled={form.processing}
                        >
                            {form.processing ? 'Signing in…' : 'Sign in'}
                            {form.processing ? (
                                <Spinner className="absolute right-4" />
                            ) : (
                                <ArrowRightIcon
                                    aria-hidden="true"
                                    className="absolute right-4"
                                />
                            )}
                        </Button>
                    </form>
                </div>
            </section>
        </main>
    );
}
