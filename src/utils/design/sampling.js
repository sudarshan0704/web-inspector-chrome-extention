// Pure helper: decide which elements to inspect when a page is too big to inspect them all.

/** Above this many candidate elements we sample instead of inspecting everything. */
export const MAX_ELEMENTS = 8000;

/**
 * Pick at most `budget` elements.
 *  - `priority` elements (headings, buttons, inputs, links, landmarks) are always kept first,
 *    because they carry the design decisions we care about.
 *  - `others` (plain divs/spans/paragraphs) are thinned out evenly (stride sampling), which
 *    keeps the sample spread across the whole document instead of just the top of the page.
 *
 * @returns {{ picked: any[], sampled: boolean }}
 */
export function selectSample(priority, others, budget = MAX_ELEMENTS) {
  if (priority.length + others.length <= budget) {
    return { picked: [...priority, ...others], sampled: false };
  }
  const evenly = (list, count) => {
    if (count <= 0) return [];
    if (list.length <= count) return list;
    const step = list.length / count;
    return Array.from({ length: count }, (_, i) => list[Math.floor(i * step)]);
  };
  if (priority.length >= budget) {
    return { picked: evenly(priority, budget), sampled: true };
  }
  return { picked: [...priority, ...evenly(others, budget - priority.length)], sampled: true };
}
