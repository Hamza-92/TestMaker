import { Head, Link } from '@inertiajs/react';
import { ClipboardListIcon, LogOutIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function StudentTests({
    student_name,
}: {
    student_name: string;
}) {
    return (
        <main className="min-h-dvh bg-muted/40 px-4 py-8 sm:py-12">
            <Head title="My Tests" />
            <div className="mx-auto max-w-3xl space-y-6">
                <header className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <p className="text-sm text-muted-foreground">
                            {student_name}
                        </p>
                        <h1 className="text-2xl font-semibold">My Tests</h1>
                    </div>
                    <Button variant="outline" asChild>
                        <Link href="/student/logout" method="post" as="button">
                            <LogOutIcon aria-hidden="true" /> Sign out
                        </Link>
                    </Button>
                </header>
                <div className="rounded-2xl border bg-card p-8 text-center shadow-sm">
                    <ClipboardListIcon
                        aria-hidden="true"
                        className="mx-auto mb-3 size-8 text-muted-foreground"
                    />
                    <p className="font-medium">No assigned tests yet</p>
                </div>
            </div>
        </main>
    );
}
