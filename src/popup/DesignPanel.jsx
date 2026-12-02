import { useMemo } from 'react';
import { useDesignScan } from './useDesignScan.js';
import { analyzeDesign } from '../utils/design/analyze.js';
import { buildDesignMd } from '../utils/design/markdown.js';
import { downloadTextFile } from './downloadFile.js';
import Header from './components/Header.jsx';
import Section from './components/design/Section.jsx';
import FindingList from './components/design/FindingList.jsx';
import TypographySection from './components/design/TypographySection.jsx';
import ColorsSection from './components/design/ColorsSection.jsx';
import SpacingSection from './components/design/SpacingSection.jsx';

export default function DesignPanel() {
  const { status, snapshot, error, rescan } = useDesignScan();
  const report = useMemo(() => (snapshot ? analyzeDesign(snapshot) : null), [snapshot]);
  const meta = snapshot?.meta;

  function handleDownload() {
    downloadTextFile('Design.md', buildDesignMd(report), 'text/markdown;charset=utf-8');
  }

  return (
    <>
      <Header
        title="Design"
        page={meta ? { title: meta.title, url: meta.url } : null}
        note={meta ? `analysed in ${meta.durationMs} ms` : ''}
        onRescan={rescan}
        busy={status === 'scanning'}
      />
      {status === 'scanning' && <p className="state">Analysing page…</p>}
      {status === 'error' && <p className="state state--error">{error}</p>}
      {status === 'done' && report && (
        <>
          <section className="summary" aria-label="Design summary">
            <div className="stat"><span className="stat__value">{report.typography.families.filter((f) => !f.isIcon).length}</span><span className="stat__label">Font families</span></div>
            <div className="stat"><span className="stat__value">{report.colors.distinct}</span><span className="stat__label">Colors</span></div>
            <div className="stat"><span className="stat__value">{report.spacing.rows.length}</span><span className="stat__label">Spacing values</span></div>
            <div className={`stat${report.counts.warning ? ' stat--warn' : ''}`}><span className="stat__value">{report.findings.length}</span><span className="stat__label">Findings</span></div>
          </section>

          <button type="button" className="btn ds-download" onClick={handleDownload}>Download Design.md</button>

          <Section title="Design checks" badge={report.findings.length} defaultOpen>
            <FindingList findings={report.findings} />
          </Section>
          <Section title="Typography and hierarchy" badge={`${report.typography.roles.length} roles`}>
            <TypographySection typography={report.typography} />
          </Section>
          <Section title="Colors" badge={report.colors.distinct}>
            <ColorsSection colors={report.colors} />
          </Section>
          <Section title="Spacing" badge={report.spacing.rows.length}>
            <SpacingSection spacing={report.spacing} />
          </Section>

          <p className="ds-note">
            Analysed {meta.elementsInspected} rendered elements ({meta.elementsHidden} hidden skipped
            {meta.sampled ? `; sample of ${meta.elementsTotal}` : ''}). Iframes ({meta.iframes}) and closed shadow DOM are not
            scanned. Checks are automated heuristics, not a design-quality score.
          </p>
        </>
      )}
    </>
  );
}
