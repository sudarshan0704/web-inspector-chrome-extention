import { useMemo, useState } from 'react';
import { useImageScan } from './useImageScan.js';
import { filterImages, sortImages, countByFormat, summarize } from '../utils/filters.js';
import Header from './components/Header.jsx';
import Summary from './components/Summary.jsx';
import Toolbar from './components/Toolbar.jsx';
import ImageList from './components/ImageList.jsx';

export default function ImagesPanel() {
  const { status, images, page, error, enriching, rescan } = useImageScan();
  const [filters, setFilters] = useState({ format: 'all', onlyLarge: false, onlyFailed: false, query: '' });
  const [sortKey, setSortKey] = useState('page');

  const visible = useMemo(() => sortImages(filterImages(images, filters), sortKey), [images, filters, sortKey]);
  const formatCounts = useMemo(() => countByFormat(images), [images]);
  const summary = useMemo(() => summarize(images), [images]);

  return (
    <>
      <Header
        title="Images"
        page={page}
        note={enriching ? 'refining sizes…' : ''}
        onRescan={rescan}
        busy={status === 'scanning'}
      />
      {status === 'scanning' && <p className="state">Scanning page…</p>}
      {status === 'error' && <p className="state state--error">{error}</p>}
      {status === 'done' && (
        <>
          <Summary summary={summary} />
          <Toolbar
            filters={filters}
            onFiltersChange={setFilters}
            sortKey={sortKey}
            onSortChange={setSortKey}
            formatCounts={formatCounts}
            total={images.length}
          />
          <ImageList images={visible} totalCount={images.length} />
        </>
      )}
    </>
  );
}
