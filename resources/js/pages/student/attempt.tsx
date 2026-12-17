import { Link } from '@inertiajs/react';
import { ArrowLeftIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import MockTestAttempt from '@/pages/customer/mock-tests/attempt';

export default function AssignedTest(
    props: ComponentProps<typeof MockTestAttempt>,
) {
    return (
        <main className="mx-auto min-h-dvh max-w-6xl p-4 sm:p-8">
            <Link
                href="/student/tests"
                className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-brand-700 dark:text-sky-300"
            >
                <ArrowLeftIcon className="size-4" /> My tests
            </Link>
            <MockTestAttempt {...props} />
        </main>
    );
}
