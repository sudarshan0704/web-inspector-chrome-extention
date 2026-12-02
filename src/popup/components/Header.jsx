export default function Header({ title, page, note, onRescan, busy }) {
  return (
    <header className="header">
      <div className="header__text">
        <h1>{title}</h1>
        <p className="header__page" title={page?.url}>
          {page ? page.title || page.url : ' '}
          {note ? ` · ${note}` : ''}
        </p>
      </div>
      <button type="button" className="btn" onClick={onRescan} disabled={busy}>
        {busy ? 'Working…' : 'Rescan'}
      </button>
    </header>
  );
}
