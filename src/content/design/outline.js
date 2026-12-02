// Scroll to and briefly outline elements (used by "Show on page" in the Design tab).
const HIGHLIGHT_MS = 2500;

export function outlineElements(elements) {
  const live = elements.filter((el) => el && el.isConnected);
  const visible = live.filter((el) => {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });
  visible[0]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  for (const el of visible) {
    const previous = { outline: el.style.outline, offset: el.style.outlineOffset };
    el.style.setProperty('outline', '3px solid #f43f5e', 'important');
    el.style.setProperty('outline-offset', '2px', 'important');
    setTimeout(() => {
      el.style.outline = previous.outline;
      el.style.outlineOffset = previous.offset;
    }, HIGHLIGHT_MS);
  }
  return { found: live.length, visible: visible.length };
}
