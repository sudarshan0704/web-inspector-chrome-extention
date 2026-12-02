import { useCallback, useEffect, useRef, useState } from 'react';
import { scanActiveTab, inspectUrl } from './chromeApi.js';
import { detectFormat } from '../utils/format.js';
import { runPool } from '../utils/pool.js';

const MAX_INSPECTED_IMAGES = 200;
const CONCURRENCY = 6;

/** Fold the service worker's header info into a scanned image. */
function mergeInspection(image, info) {
  if (!info?.ok) return image;
  const next = { ...image, httpStatus: info.status };
  if (info.mime && info.mime.startsWith('image/')) {
    next.mime = info.mime;
    next.format = detectFormat({ mime: info.mime, url: image.url });
  }
  if (next.size == null && info.size != null) {
    next.size = info.size;
    next.sizeSource = 'network';
  }
  return next;
}

export function useImageScan() {
  const [state, setState] = useState({ status: 'scanning', images: [], page: null, error: null, enriching: false });
  const runId = useRef(0);

  const scan = useCallback(async () => {
    const id = ++runId.current;
    setState({ status: 'scanning', images: [], page: null, error: null, enriching: false });
    try {
      const { images, page } = await scanActiveTab();
      if (id !== runId.current) return;
      const inspectable = images.filter((i) => /^https?:/i.test(i.url)).slice(0, MAX_INSPECTED_IMAGES);
      setState({ status: 'done', images, page, error: null, enriching: inspectable.length > 0 });

      // Phase 2: improve accuracy (real Content-Type, missing sizes, HTTP status).
      await runPool(inspectable, CONCURRENCY, async (image) => {
        const info = await inspectUrl(image.url).catch(() => null);
        if (id !== runId.current) return;
        setState((s) => ({ ...s, images: s.images.map((i) => (i.id === image.id ? mergeInspection(i, info) : i)) }));
      });
      if (id === runId.current) setState((s) => ({ ...s, enriching: false }));
    } catch (error) {
      if (id === runId.current) {
        setState({ status: 'error', images: [], page: null, error: error.message, enriching: false });
      }
    }
  }, []);

  useEffect(() => {
    scan();
    return () => {
      runId.current += 1; // cancel in-flight work when the popup unmounts
    };
  }, [scan]);

  return { ...state, rescan: scan };
}
