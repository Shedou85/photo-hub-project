import { api } from './api';

const MAX_REPORTS = 5; // Per page load
const reported = new Set();

/** Tell the server about an error, so that the site owner hears of it. Development errors stay local. */
export function reportError(error) {
  const message = String(error?.message || error);
  if (!import.meta.env.PROD || reported.size >= MAX_REPORTS || reported.has(message)) return;
  reported.add(message);
  api.post('/client-errors', {
    message: `${error?.name || 'Error'}: ${message}`,
    page: window.location.pathname,
    stack: String(error?.stack || '').split('\n').slice(0, 6).join('\n'),
  });
}

/** Errors that come from the site's own code, not from browser extensions or other scripts. */
export function isOwnError(error) {
  return error?.name !== 'AbortError' && String(error?.stack || '').includes(`${window.location.origin}/assets/`);
}

/** Report the errors that no code handled. ErrorBoundary reports the ones that React catches. */
export function watchErrors() {
  const report = (error) => {
    if (isOwnError(error)) reportError(error);
  };
  window.addEventListener('error', (event) => report(event.error));
  window.addEventListener('unhandledrejection', (event) => report(event.reason));
}
