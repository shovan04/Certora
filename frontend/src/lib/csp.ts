/**
 * Content-Security-Policy for the static pages.
 *
 * In dev, Vite's React plugin injects the refresh preamble as a blob: URL
 * script, so dev adds blob: to script-src. Production builds only use static
 * module URLs and keep the strict policy.
 */
export function csp(dev: boolean): string {
  return [
    "default-src 'self'",
    dev
      ? "script-src 'self' 'unsafe-inline' blob:"
      : "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "connect-src 'self' ws://localhost:* ws://127.0.0.1:*",
    "object-src 'none'",
    "base-uri 'self'",
  ].join("; ");
}
