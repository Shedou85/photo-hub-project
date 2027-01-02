import { useEffect } from 'react';

/** Asks before the page is closed or left through a link while `isActive`. */
export function useLeaveWarning(isActive, message) {
  useEffect(() => {
    if (!isActive) return undefined;
    const warn = (e) => e.preventDefault();
    // Links inside the app do not trigger beforeunload
    const confirmLink = (e) => {
      const link = e.target.closest?.('a[href]');
      const leaves = link && link.target !== '_blank' && !link.hasAttribute('download');
      if (leaves && !window.confirm(message)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', warn);
    document.addEventListener('click', confirmLink, true);
    return () => {
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('click', confirmLink, true);
    };
  }, [isActive, message]);
}
