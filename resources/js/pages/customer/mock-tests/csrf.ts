// Student sign-in rotates the session token without a full Inertia page load.
export function csrfHeaders(): Record<string, string> {
    const token = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/)?.[1];

    return token
        ? { 'X-XSRF-TOKEN': decodeURIComponent(token) }
        : {
              'X-CSRF-TOKEN':
                  document.querySelector<HTMLMetaElement>(
                      'meta[name="csrf-token"]',
                  )?.content ?? '',
          };
}
