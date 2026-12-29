// Helpers shared by the map and records pages.
export const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };
export const CAT = { breach: 'Data breach', incident: 'Security incident', accidental: 'Accidental disclosure', claim: 'Unverified claim', enforcement: 'Court case' };
export const CAUSE = { flaw: 'Security flaw or wrong setting', stolen_access: 'Stolen or misused login', ransomware: 'Ransomware', human_error: 'Human error', not_disclosed: 'Not disclosed' };
export const fmt = (d, o = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(d + 'T00:00Z').toLocaleDateString('en-SG', { ...o, timeZone: 'UTC' });
export const num = n => n.toLocaleString('en-SG');
export const affected = a => a ? `${a.qualifier === 'exact' ? '' : a.qualifier[0].toUpperCase() + a.qualifier.slice(1) + ' '}${num(a.count)} ${a.unit}` : 'Number not given';
export const counted = r => (r.category === 'breach' || r.category === 'incident') && !r.needs_review;
export const tally = xs => [...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

export const link = s => el('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer', textContent: s.publisher ?? s.title });

// Everything known about one record: summary, facts, updates and sources.
export function detail(r) {
  const d = r.dates, facts = [
    ['Happened', d.incident && (d.incident_end ? `${fmt(d.incident)} to ${fmt(d.incident_end)}` : fmt(d.incident))],
    ['Detected', d.detected && fmt(d.detected)],
    ['Made public', fmt(d.disclosed)],
    ['Data involved', r.data_types.join(', ')],
    ['How', r.cause && (r.cause_note ?? CAUSE[r.cause])],
    ['Supplier', r.supplier],
    ['Possible origin', r.origin?.note],
    ['Office', r.location ? r.location.address + (r.location.approximate ? ' (approximate position)' : '') : 'No confirmed address, so not on the map'],
    ['Needs review', r.review_note],
  ].filter(f => f[1]);
  const src = el('dd');
  r.sources.forEach((s, i) => src.append(i ? ', ' : '', link(s), s.checked ? '' : ' (not machine-checked)'));
  const hist = el('dd'); r.history.forEach(h => hist.append(el('div', { textContent: `${fmt(h.date)}: ${h.note}` })));
  return [el('p', { textContent: r.summary }),
    el('dl', {}, ...facts.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })]),
      el('dt', { textContent: 'Updates' }), hist, el('dt', { textContent: 'Sources' }), src),
    el('p', {}, el('a', { href: `incident/${r.slug}.html`, textContent: 'Page to share' }), ' · ',
      el('a', { href: `mailto:hello@hyaczin.com?subject=${encodeURIComponent(`Mistake in ${r.id} (${r.organisation})`)}`, textContent: 'Report a mistake' }))];
}

export async function load() {
  const res = await fetch('data/incidents.json');
  if (!res.ok) throw new Error(res.status);
  return res.json();
}
