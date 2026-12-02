import { useState } from 'react';

/** Copies `value` to the clipboard and briefly shows "Copied". */
export default function CopyButton({ value, label = 'Copy', title }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy(event) {
    event.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      // clipboard blocked: nothing useful to do
    }
  }

  return (
    <button type="button" className="btn btn--small btn--ghost" onClick={handleCopy} title={title || `Copy ${value}`}>
      {copied ? 'Copied ✓' : label}
    </button>
  );
}
