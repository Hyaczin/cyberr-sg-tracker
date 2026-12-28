import { CAUSE, counted, el, fmt, load } from './common.js';
const $ = id => document.getElementById(id);
for (const a of document.querySelectorAll('a[data-id]')) a.href = `incident/${a.dataset.id}.html`;

// One square per incident; it links to that incident's page.
const square = (r, note, cls = '') => {
  const label = `${r.organisation}: ${note}`;
  const a = el('a', { className: `sq ${cls}`, href: `incident/${r.slug}.html`, title: label });
  a.setAttribute('aria-label', label);
  return a;
};
const GROUPS = {
  'Names': ['Names', 'Student names'],
  'Contact details': ['Contact details', 'Phone numbers', 'Email addresses', 'Addresses'],
  'NRIC or other ID': ['NRIC/FIN', 'ID numbers'],
  'Dates of birth': ['Dates of birth'],
  'Passport or travel': ['Passport details', 'Travel document details'],
  'Bank or card': ['Bank account details', 'Partial card details', 'Full card numbers'],
};

try {
  const rows = (await load()).incidents.filter(counted), n = rows.length;

  const causes = Object.keys(CAUSE).map(k => [k, rows.filter(r => r.cause === k)]).filter(c => c[1].length)
    .sort((a, b) => (a[0] === 'not_disclosed') - (b[0] === 'not_disclosed') || b[1].length - a[1].length);
  $('n-cause').textContent = `${rows.filter(r => r.cause === 'not_disclosed').length} of ${n}`;
  for (const [k, rs] of causes) {
    $('causes').append(...rs.map(r => square(r, CAUSE[k], k)));
    $('cause-key').append(el('li', {}, el('span', { className: `sq ${k}` }), `${CAUSE[k]}: ${rs.length}`));
  }

  const lags = rows.filter(r => r.dates.detected).map(r => [(Date.parse(r.dates.disclosed) - Date.parse(r.dates.detected)) / 864e5, r]).sort((a, b) => a[0] - b[0]);
  const mid = lags.length / 2, median = lags.length % 2 ? lags[Math.floor(mid)][0] : (lags[mid - 1][0] + lags[mid][0]) / 2;
  $('n-delay').textContent = `${median} days`;
  for (const [t, lo, hi] of [['0–3', 0, 3], ['4–7', 4, 7], ['8–14', 8, 14], ['15–30', 15, 30], ['Over 30', 31, Infinity]]) {
    const xs = lags.filter(([d]) => d >= lo && d <= hi);
    $('delays').append(el('div', {}, el('b', { textContent: xs.length }),
      el('div', { className: 'pile' }, ...xs.map(([d, r]) => square(r, `${d} ${d === 1 ? 'day' : 'days'}, public on ${fmt(r.dates.disclosed)}`))),
      el('span', { className: 'label', textContent: t })));
  }
  $('delay-note').textContent = `Days taken, for the ${lags.length} incidents with a known detection date. The longest took ${lags.at(-1)[0]} days.`;

  $('n-supplier').textContent = `${rows.filter(r => r.supplier).length} of ${n}`;

  const data = Object.entries(GROUPS).map(([t, types]) => [t, rows.filter(r => r.data_types.some(x => types.includes(x))).length]);
  $('n-id').textContent = `${data.find(d => d[0] === 'NRIC or other ID')[1]} of ${n}`;
  const max = Math.max(...data.map(d => d[1]));
  $('data').append(...data.sort((a, b) => b[1] - a[1]).map(([t, c]) => {
    const bar = el('i'); bar.style.width = `${c / max * 85}%`;
    return el('div', { className: 'hbar' }, el('span', { textContent: t }), el('span', {}, bar, String(c)));
  }));
} catch (e) {
  console.error(e);
  $('problem').hidden = false;
}
