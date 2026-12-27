import { useState, useEffect } from 'react';
import { api } from '../lib/api';

/**
 * Load a public profile endpoint.
 * @param {string} path - e.g. '/u/jonas'
 * @returns {{state: 'loading'|'ready'|'notFound'|'error', data: any}}
 */
export function usePublicData(path) {
  const [result, setResult] = useState({ path: null, state: 'loading', data: null });

  useEffect(() => {
    const controller = new AbortController();
    api.get(path, { signal: controller.signal }).then(({ data, status }) => {
      if (controller.signal.aborted) return;
      const state = status === 200 && data ? 'ready' : status === 404 ? 'notFound' : 'error';
      setResult({ path, state, data });
    });
    return () => controller.abort();
  }, [path]);

  // Data of the previous address must not flash on the next one
  return result.path === path ? result : { path, state: 'loading', data: null };
}
