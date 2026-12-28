import { CAUSE, counted, el, load } from './common.js';
const $ = id => document.getElementById(id);
for (const a of document.querySelectorAll('a[data-id]')) a.href = `incident/${a.dataset.id}.html`;

function bars(box, data) {
  const max = Math.max(...data.map(d => d[1]));
  box.append(...data.map(([name, n, muted]) => {
    const bar = el('i', { className: muted ? 'muted' : '' }); bar.style.width = `${n / max * 85}%`;
    return el('div', { className: 'hbar still' }, el('span', { textContent: name }), el('span', {}, bar, String(n)));
  }));
}

try {
  const rows = (await load()).incidents.filter(counted), n = rows.length;
  const of = c => rows.filter(r => r.cause === c).length;
  const lags = rows.filter(r => r.dates.detected).map(r => (Date.parse(r.dates.disclosed) - Date.parse(r.dates.detected)) / 864e5).sort((a, b) => a - b);
  const mid = lags.length / 2, median = lags.length % 2 ? lags[Math.floor(mid)] : (lags[mid - 1] + lags[mid]) / 2;
  $('stats').append(...[
    [`${of('not_disclosed')} of ${n}`, 'have not said publicly how the attacker got in'],
    [`${rows.filter(r => r.supplier).length} of ${n}`, 'involved a supplier or vendor'],
    [`${median} days`, 'typical (median) time from detecting a breach to it going public'],
  ].map(([b, t]) => el('div', {}, el('b', { textContent: b }), el('span', { textContent: t }))));
  bars($('causes'), Object.entries(CAUSE).filter(([k]) => k !== 'human_error').map(([k, t]) => [t, of(k), k === 'not_disclosed']).sort((a, b) => !!a[2] - !!b[2] || b[1] - a[1]));
  const band = (lo, hi) => lags.filter(d => d >= lo && d <= hi).length;
  bars($('delays'), [['0–3 days', band(0, 3)], ['4–7 days', band(4, 7)], ['8–14 days', band(8, 14)], ['15–30 days', band(15, 30)], ['Over 30 days', band(31, Infinity)]]);
  $('delay-note').textContent = `Based on the ${lags.length} incidents with a known detection date. The longest took ${lags.at(-1)} days.`;
} catch (e) {
  console.error(e);
  $('stats').append(el('div', { textContent: 'The figures could not be loaded. Refresh the page to try again.' }));
}
