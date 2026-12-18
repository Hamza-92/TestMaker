import { useEffect } from 'react';
import type { ComponentProps } from 'react';
import MockTestAttempt from '@/pages/customer/mock-tests/attempt';
import { csrfHeaders } from '@/pages/customer/mock-tests/csrf';

const closedTests = new Set<string>();

export default function AssignedTest(
    props: ComponentProps<typeof MockTestAttempt>,
) {
    const url = props.attempt_url;

    useEffect(() => {
        // Inertia and the browser can restore an old page without issuing a GET.
        if (closedTests.has(url)) {
            window.location.replace('/student/tests');

            return;
        }

        function leave() {
            if (closedTests.has(url)) {
                return;
            }

            closedTests.add(url);
            // Mobile browsers may drop unload requests. The dashboard and
            // attempt controller also finalize a previously opened test.
            void fetch(url + '/submit', {
                method: 'POST',
                keepalive: true,
                headers: { Accept: 'application/json', ...csrfHeaders() },
            }).catch(() => {});
        }

        function restore(event: PageTransitionEvent) {
            if (event.persisted) {
                window.location.replace('/student/tests');
            }
        }

        window.addEventListener('pagehide', leave);
        window.addEventListener('popstate', leave);
        window.addEventListener('pageshow', restore);

        return () => {
            window.removeEventListener('pagehide', leave);
            window.removeEventListener('popstate', leave);
            window.removeEventListener('pageshow', restore);
        };
    }, [url]);

    return (
        <main className="min-h-dvh bg-slate-50 px-3 text-brand-950 dark:bg-slate-950 dark:text-slate-50 sm:px-6">
            <MockTestAttempt {...props} />
        </main>
    );
}
