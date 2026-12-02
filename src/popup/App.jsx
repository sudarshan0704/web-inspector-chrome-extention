import { useState } from 'react';
import Tabs from './components/Tabs.jsx';
import ImagesPanel from './ImagesPanel.jsx';
import LinksPanel from './LinksPanel.jsx';
import DesignPanel from './DesignPanel.jsx';

const TABS = [
  { id: 'images', label: 'Images' },
  { id: 'links', label: 'Links' },
  { id: 'design', label: 'Design' },
];

export default function App() {
  const [active, setActive] = useState('images');
  // Links and Design mount the first time their tab opens (that is when their scan starts,
  // so we don't do the work unless the user asks), then stay mounted so switching tabs
  // doesn't lose results.
  const [opened, setOpened] = useState({ links: false, design: false });

  function handleTabChange(id) {
    setActive(id);
    setOpened((prev) => (prev[id] === false ? { ...prev, [id]: true } : prev));
  }

  return (
    <div className="app">
      <Tabs tabs={TABS} active={active} onChange={handleTabChange} />
      <div hidden={active !== 'images'}>
        <ImagesPanel />
      </div>
      {opened.links && (
        <div hidden={active !== 'links'}>
          <LinksPanel />
        </div>
      )}
      {opened.design && (
        <div hidden={active !== 'design'}>
          <DesignPanel />
        </div>
      )}
    </div>
  );
}
