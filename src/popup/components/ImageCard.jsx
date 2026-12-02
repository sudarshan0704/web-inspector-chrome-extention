import { useState } from 'react';
import { downloadImage } from '../chromeApi.js';
import { filenameFromUrl, formatBytes, formatDuration, isLarge } from '../../utils/format.js';

const SIZE_SOURCE_HINT = {
  timing: 'From Resource Timing (encoded body size)',
  transfer: 'From Resource Timing (transfer size, includes headers)',
  network: 'From response headers (Content-Length)',
  'data-uri': 'Computed from the inline data: URI',
};

const STATUS_LABEL = { failed: 'Failed', lazy: 'Lazy (not loaded)', loading: 'Loading' };

export default function ImageCard({ image }) {
  const [download, setDownload] = useState({ state: 'idle', error: '' });
  const large = isLarge(image.size);
  const failed = image.status === 'failed';
  const displayUrl = image.url.startsWith('data:') ? `${image.url.slice(0, 60)}…` : image.url;

  async function handleDownload() {
    setDownload({ state: 'busy', error: '' });
    try {
      const result = await downloadImage(image.url, filenameFromUrl(image.url, image.format));
      setDownload(result?.ok ? { state: 'done', error: '' } : { state: 'error', error: result?.error || 'Download failed' });
    } catch (error) {
      setDownload({ state: 'error', error: error.message });
    }
  }

  return (
    <li className={`card${large ? ' card--large' : ''}${failed ? ' card--failed' : ''}`}>
      <div className="card__thumb">
        {failed ? <span className="card__broken">✕</span> : <img src={image.url} alt={image.alt || ''} loading="lazy" />}
      </div>
      <div className="card__body">
        <a className="card__url" href={image.url} target="_blank" rel="noreferrer" title={image.url}>{displayUrl}</a>
        <div className="badges">
          <span className="badge badge--format">{image.format.toUpperCase()}</span>
          {image.kind === 'background' && <span className="badge">CSS bg</span>}
          {large && <span className="badge badge--warn">&gt; 500 KB</span>}
          {STATUS_LABEL[image.status] && (
            <span className={`badge ${failed ? 'badge--bad' : ''}`}>
              {STATUS_LABEL[image.status]}{failed && image.httpStatus ? ` · HTTP ${image.httpStatus}` : ''}
            </span>
          )}
          {image.cached && <span className="badge" title="Served from cache, so transfer size was 0">Cached</span>}
          {image.occurrences > 1 && <span className="badge">×{image.occurrences}</span>}
          {image.kind === 'img' && image.hasAlt === false && <span className="badge">No alt</span>}
        </div>
        <dl className="meta">
          <div><dt>Dimensions</dt><dd>{image.width ? `${image.width} × ${image.height}` : '—'}</dd></div>
          <div><dt>Size</dt><dd title={SIZE_SOURCE_HINT[image.sizeSource] || 'Size unavailable (cross-origin or no data)'}>{formatBytes(image.size)}</dd></div>
          <div><dt>Load time</dt><dd title="Resource Timing duration, not render time">{formatDuration(image.duration)}</dd></div>
        </dl>
        <div className="card__actions">
          <button type="button" className="btn btn--small" onClick={handleDownload} disabled={download.state === 'busy' || failed}>
            {download.state === 'busy' ? 'Downloading…' : download.state === 'done' ? 'Saved ✓' : 'Download'}
          </button>
          <button type="button" className="btn btn--small btn--ghost" onClick={() => navigator.clipboard.writeText(image.url)}>Copy URL</button>
          {download.state === 'error' && <span className="card__error">{download.error}</span>}
        </div>
      </div>
    </li>
  );
}
