import { useCallback, useEffect, useRef, useState } from 'react';
import { scanActiveTabLinks, checkLink } from './chromeApi.js';
import { applyCheck } from '../utils/links.js';
import { runPool } from '../utils/pool.js';

const MAX_CHECKED_LINKS = 300;
const CONCURRENCY = 8;
const INITIAL = { status: 'scanning', links: [], page: null, error: null, progress: { done: 0, total: 0 } };

/**
 * Two phases, like useImageScan:
 *  1. content script lists the links and classifies the ones it can judge locally (#, empty, mailto…)
 *  2. service worker requests each http(s) URL to learn its status code
 */
export function useLinkScan() {
  const [state, setState] = useState(INITIAL);
  const runId = useRef(0);

  const scan = useCallback(async () => {
    const id = ++runId.current;
    setState(INITIAL);
    try {
      const { links, page } = await scanActiveTabLinks();
      if (id !== runId.current) return;

      const httpLinks = links.filter((l) => l.type === 'http');
      const toCheck = httpLinks.slice(0, MAX_CHECKED_LINKS);
      const overLimit = new Set(httpLinks.slice(MAX_CHECKED_LINKS).map((l) => l.id));
      const prepared = links.map((l) => {
        if (overLimit.has(l.id)) return { ...l, status: 'skipped' };
        return l.type === 'http' ? { ...l, status: 'checking' } : l;
      });
      setState({ status: 'done', links: prepared, page, error: null, progress: { done: 0, total: toCheck.length } });

      let done = 0;
      await runPool(toCheck, CONCURRENCY, async (link) => {
        const result = await checkLink(link.url).catch(() => ({ ok: false, error: 'network' }));
        if (id !== runId.current) return;
        done += 1;
        setState((s) => ({
          ...s,
          links: s.links.map((l) => (l.id === link.id ? applyCheck(l, result) : l)),
          progress: { done, total: toCheck.length },
        }));
      });
    } catch (error) {
      if (id === runId.current) setState({ ...INITIAL, status: 'error', error: error.message });
    }
  }, []);

  useEffect(() => {
    scan();
    return () => {
      runId.current += 1; // ignore late answers after unmount or rescan
    };
  }, [scan]);

  return { ...state, rescan: scan };
}
