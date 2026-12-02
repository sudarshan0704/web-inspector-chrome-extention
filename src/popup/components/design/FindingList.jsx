import { useState } from 'react';
import { highlightDesign } from '../../chromeApi.js';

function Finding({ finding }) {
  const [message, setMessage] = useState('');
  const warn = finding.severity === 'warning';

  async function handleShow() {
    setMessage('');
    try {
      const { found, visible } = await highlightDesign(finding.indexes);
      if (found === 0) setMessage('Elements are gone. Rescan.');
      else if (visible === 0) setMessage('Elements are hidden on the page.');
    } catch (error) {
      setMessage(error.message);
    }
  }

  return (
    <li className={`ds-finding ds-finding--${finding.severity}`}>
      <span className="ds-finding__icon" aria-hidden="true">{warn ? '⚠' : 'ℹ'}</span>
      <div>
        <strong>{finding.title}</strong>
        <p>{finding.detail}</p>
        {finding.indexes?.length > 0 && (
          <button type="button" className="btn btn--small btn--ghost" onClick={handleShow}>Show on page</button>
        )}
        {message && <span className="card__error"> {message}</span>}
      </div>
    </li>
  );
}

export default function FindingList({ findings, empty = 'No issues found by these checks.' }) {
  if (findings.length === 0) return <p className="ds-empty">{empty}</p>;
  return (
    <ul className="ds-findings">
      {findings.map((f) => (
        <Finding key={f.id} finding={f} />
      ))}
    </ul>
  );
}
