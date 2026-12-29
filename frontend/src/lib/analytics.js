const GA_ID = import.meta.env.VITE_GA_MEASUREMENT_ID;
let initialized = false;

/**
 * What Google Analytics may know about the page. By default it takes the full address and the
 * title, and those hold gallery links, reset tokens, email addresses and clients' names.
 */
export function pageForAnalytics({ origin, pathname, search }) {
  const path = pathname.replace(/^\/(share|deliver|collection)\/.*/, '/$1');
  const campaign = new URLSearchParams([...new URLSearchParams(search)].filter(([name]) => name.startsWith('utm_'))).toString();
  return {
    page_location: `${origin}${path}${campaign && `?${campaign}`}`,
    page_title: path,
  };
}

export function initGA() {
  if (!GA_ID || initialized) return;
  const script = document.createElement('script');
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  script.async = true;
  document.head.appendChild(script);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('set', pageForAnalytics(window.location));
  window.gtag('config', GA_ID, { send_page_view: false });
  initialized = true;
}

export function trackPageView() {
  if (!window.gtag || !GA_ID) return;
  const page = pageForAnalytics(window.location);
  // Also for the events that Google Analytics sends by itself, such as scrolling
  window.gtag('set', page);
  window.gtag('event', 'page_view', page);
}

/** Sends nothing if the visitor has not accepted analytics cookies. */
export function trackEvent(name, params = {}) {
  if (!window.gtag) return;
  window.gtag('event', name, { ...pageForAnalytics(window.location), ...params });
}
