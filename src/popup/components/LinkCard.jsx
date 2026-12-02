import { useState } from 'react';
import { highlightLinkOnPage } from '../chromeApi.js';
import { linkHealth, statusText } from '../../utils/links.js';

const TYPE_LABEL = {
  http: null,
  anchor: 'Anchor (#)',
  placeholder: 'Placeholder',
  empty: 'Empty href',
  'no-href': 'No href',
  javascript: 'javascript:',
  mailto: 'mailto:',
  tel: 'tel:',
  invalid: 'Invalid URL',
  other: 'Other scheme',
};

const STATUS_HINT = {
  restricted: 'The server refused our automated check (login required, blocked bots or rate limit). The link may work fine in a browser.',
  redirect: 'The URL redirects. It works, but you may want to link the final address directly.',
};

export default function LinkCard({ link }) {
  const [highlight, setHighlight] = useState('');
  const health = linkHealth(link);
  const typeLabel = TYPE_LABEL[link.type];
  const target = link.url || link.rawHref;

  async function handleShow() {
    setHighlight('');
    try {
      const { found, visible } = await highlightLinkOnPage(link.elementIndexes);
      if (found === 0) setHighlight('Element is gone. Rescan.');
      else if (visible === 0) setHighlight('Link is hidden on the page.');
    } catch (error) {
      setHighlight(error.message);
    }
  }

  return (
    <li className={`card card--link card--${health}`}>
      <div className="card__body">
        <div className="link__top">
          <span className={`badge badge--status badge--${health}`} title={STATUS_HINT[link.status] || ''}>{statusText(link)}</span>
          <span className="link__text">{link.text || <em>(no text)</em>}</span>
        </div>
        <div className="link__url" title={target}>{link.rawHref == null ? '<a> without href' : target || '(empty)'}</div>
        {link.finalUrl && <div className="link__redirect" title={link.finalUrl}>→ {link.finalUrl}</div>}
        <div className="badges">
          {link.kind !== 'special' && <span className="badge">{link.kind === 'internal' ? 'Internal' : 'External'}</span>}
          {typeLabel && <span className="badge">{typeLabel}</span>}
          {link.occurrences > 1 && <span className="badge">×{link.occurrences}</span>}
          {link.issues.map((i) => (
            <span key={i.code} className={`badge badge--${i.severity === 'error' ? 'bad' : i.severity === 'warning' ? 'warn' : 'plain'}`}>
              {i.message}
            </span>
          ))}
        </div>
        <div className="card__actions">
          <button type="button" className="btn btn--small" onClick={handleShow}>Show on page</button>
          {link.type === 'http' && (
            <a className="btn btn--small btn--ghost link__open" href={link.url} target="_blank" rel="noreferrer">Open</a>
          )}
          {target && (
            <button type="button" className="btn btn--small btn--ghost" onClick={() => navigator.clipboard.writeText(target)}>Copy</button>
          )}
          {highlight && <span className="card__error">{highlight}</span>}
        </div>
      </div>
    </li>
  );
}
