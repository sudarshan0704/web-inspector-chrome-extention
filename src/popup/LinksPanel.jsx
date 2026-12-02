import { useMemo, useState } from 'react';
import { useLinkScan } from './useLinkScan.js';
import { filterLinks, sortLinks, summarizeLinks, linksToCsv } from '../utils/links.js';
import { downloadTextFile } from './downloadFile.js';
import Header from './components/Header.jsx';
import LinkSummary from './components/LinkSummary.jsx';
import LinkToolbar from './components/LinkToolbar.jsx';
import LinkCard from './components/LinkCard.jsx';

export default function LinksPanel() {
  const { status, links, page, error, progress, rescan } = useLinkScan();
  const [filters, setFilters] = useState({ health: 'all', scope: 'all', query: '' });
  const [sortKey, setSortKey] = useState('problems');

  const visible = useMemo(() => sortLinks(filterLinks(links, filters), sortKey), [links, filters, sortKey]);
  const summary = useMemo(() => summarizeLinks(links), [links]);
  const checking = status === 'done' && progress.done < progress.total;

  function exportCsv() {
    let host = 'page';
    try {
      host = new URL(page.url).hostname || host;
    } catch {
      // keep the default file name
    }
    downloadTextFile(`links-${host}.csv`, linksToCsv(sortLinks(links, 'problems')));
  }

  return (
    <>
      <Header
        title="Links"
        page={page}
        note={checking ? `checking ${progress.done}/${progress.total}…` : ''}
        onRescan={rescan}
        busy={status === 'scanning' || checking}
      />
      {status === 'scanning' && <p className="state">Scanning links…</p>}
      {status === 'error' && <p className="state state--error">{error}</p>}
      {status === 'done' && (
        <>
          <LinkSummary summary={summary} />
          <LinkToolbar
            filters={filters}
            onFiltersChange={setFilters}
            sortKey={sortKey}
            onSortChange={setSortKey}
            onExport={exportCsv}
            canExport={links.length > 0}
          />
          {links.length === 0 && <p className="state">No links found on this page.</p>}
          {links.length > 0 && visible.length === 0 && <p className="state">No links match the current filters.</p>}
          <ul className="list">
            {visible.map((link) => (
              <LinkCard key={link.id} link={link} />
            ))}
          </ul>
        </>
      )}
    </>
  );
}
