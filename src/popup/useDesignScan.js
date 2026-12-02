import { useCallback, useEffect, useRef, useState } from 'react';
import { scanActiveTabDesign } from './chromeApi.js';

const INITIAL = { status: 'scanning', snapshot: null, error: null };

/** One-phase scan: the content script returns a snapshot; analysis happens in the popup. */
export function useDesignScan() {
  const [state, setState] = useState(INITIAL);
  const runId = useRef(0);

  const scan = useCallback(async () => {
    const id = ++runId.current;
    setState(INITIAL);
    try {
      const snapshot = await scanActiveTabDesign();
      if (id === runId.current) setState({ status: 'done', snapshot, error: null });
    } catch (error) {
      if (id === runId.current) setState({ status: 'error', snapshot: null, error: error.message });
    }
  }, []);

  useEffect(() => {
    scan();
    return () => {
      runId.current += 1; // ignore a late answer after unmount or rescan
    };
  }, [scan]);

  return { ...state, rescan: scan };
}
