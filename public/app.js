const $ = id => document.getElementById(id);
// All text goes through textContent, so data can never inject HTML.
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };
const CAT = { breach: 'Data breach', incident: 'Security incident', accidental: 'Accidental disclosure', claim: 'Unverified claim', enforcement: 'Court case' };
const fmt = (d, o = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(d + 'T00:00Z').toLocaleDateString('en-SG', { ...o, timeZone: 'UTC' });
const num = n => n.toLocaleString('en-SG');
const affected = a => a ? `${a.qualifier === 'exact' ? '' : a.qualifier[0].toUpperCase() + a.qualifier.slice(1) + ' '}${num(a.count)} ${a.unit}` : 'Number not given';
const counted = r => (r.category === 'breach' || r.category === 'incident') && !r.needs_review;
const tally = xs => [...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

function tooltip(node, text) {
  const tip = $('tip');
  const show = () => {
    tip.textContent = text; tip.hidden = false;
    const b = node.getBoundingClientRect(), t = tip.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(innerWidth - t.width - 8, b.left + b.width / 2 - t.width / 2)) + 'px';
    tip.style.top = Math.max(8, b.top - t.height - 6) + 'px';
  };
  const hide = () => { tip.hidden = true; };
  node.addEventListener('pointerenter', show); node.addEventListener('focus', show);
  node.addEventListener('pointerleave', hide); node.addEventListener('blur', hide);
}

function stats(rows) {
  const latest = rows.map(r => r.dates.disclosed).sort().at(-1).slice(0, 7);
  const top = rows.filter(r => r.affected).sort((a, b) => b.affected.count - a.affected.count)[0];
  const items = [
    [rows.length, 'confirmed breaches and security incidents'],
    [rows.filter(r => r.dates.disclosed.startsWith(latest)).length, `of those made public in ${fmt(latest + '-01', { month: 'long' })}`],
    [`${rows.filter(r => r.affected).length} of ${rows.length}`, 'said how many people or records were affected'],
    [num(top.affected.count), `${top.affected.unit} in the largest, ${top.organisation}`],
  ];
  $('stats').append(...items.map(([n, t]) => el('div', {}, el('b', { textContent: n }), el('span', { textContent: t }))));
}

function weekly(rows, from, asOf) {
  const DAY = 864e5, iso = t => new Date(t).toISOString().slice(0, 10);
  let t = Date.parse(from); t -= ((new Date(t).getUTCDay() + 6) % 7) * DAY; // back to Monday
  const weeks = [];
  for (; t <= Date.parse(asOf); t += 7 * DAY) weeks.push({ start: iso(t), end: iso(t + 6 * DAY), rows: [] });
  for (const r of rows) weeks.find(w => r.dates.disclosed >= w.start && r.dates.disclosed <= w.end)?.rows.push(r);
  const max = Math.max(...weeks.map(w => w.rows.length));
  const cols = el('div', { className: 'cols' }), months = el('div', { className: 'months', ariaHidden: 'true' });
  let seen = '';
  for (const w of weeks) {
    const names = w.rows.map(r => r.organisation);
    const label = `Week of ${fmt(w.start)}: ${names.length}`;
    const bar = el('i'); bar.style.height = `${names.length / max * 88}%`;
    const b = el('button', { type: 'button', ariaLabel: `${label}. ${names.join(', ')}` }, names.length === max ? String(max) : null, names.length ? bar : null);
    tooltip(b, [label, ...names].join('\n')); cols.append(b);
    const m = fmt(w.end < asOf ? w.end : asOf, { month: 'short' });
    months.append(el('span', { textContent: m === seen ? '' : m })); seen = m;
  }
  $('weekly').append(cols, months);
}

function sectors(rows) {
  const data = tally(rows.map(r => r.sector)), max = data[0][1];
  for (const [name, n] of data) {
    const bar = el('i'); bar.style.width = `${n / max * 85}%`;
    const b = el('button', { type: 'button', className: 'hbar', ariaLabel: `${name}: ${n}. Filter the list` }, el('span', { textContent: name }), el('span', {}, bar, String(n)));
    tooltip(b, [`${name}: ${n}`, ...rows.filter(r => r.sector === name).map(r => r.organisation)].join('\n'));
    b.addEventListener('click', () => { $('sector').value = name; $('cat').value = 'counted'; $('q').value = ''; render(); $('filters').scrollIntoView({ behavior: 'smooth' }); });
    $('sectors').append(b);
  }
}

const link = s => el('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer', textContent: s.publisher ?? s.title });

function row(r) {
  const d = r.dates, facts = [
    ['Happened', d.incident && (d.incident_end ? `${fmt(d.incident)} to ${fmt(d.incident_end)}` : fmt(d.incident))],
    ['Detected', d.detected && fmt(d.detected)],
    ['Data involved', r.data_types.join(', ')],
    ['Supplier', r.supplier],
    ['Needs review', r.review_note],
  ].filter(f => f[1]);
  const src = el('dd');
  r.sources.forEach((s, i) => src.append(i ? ', ' : '', link(s), s.checked ? '' : ' (not machine-checked)'));
  const hist = el('dd'); r.history.forEach(h => hist.append(el('div', { textContent: `${fmt(h.date)}: ${h.note}` })));
  return el('details', { id: r.id },
    el('summary', {},
      el('span', { textContent: fmt(d.disclosed, { day: 'numeric', month: 'short' }) }),
      el('strong', { textContent: r.organisation }, r.needs_review ? el('span', { className: 'review', textContent: 'Needs review' }) : null),
      el('span', { textContent: CAT[r.category] }),
      el('span', { textContent: affected(r.affected) })),
    el('div', { className: 'body' }, el('p', { textContent: r.summary }),
      el('dl', {}, ...facts.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })]),
        el('dt', { textContent: 'Updates' }), hist, el('dt', { textContent: 'Sources' }), src,
        el('dt', { textContent: 'Record' }), el('dd', {}, el('a', { href: '#' + r.id, textContent: r.id })))));
}

let db;
function render() {
  const q = $('q').value.trim().toLowerCase(), cat = $('cat').value, sec = $('sector').value;
  const by = {
    new: (a, b) => b.dates.disclosed.localeCompare(a.dates.disclosed) || b.id.localeCompare(a.id),
    old: (a, b) => a.dates.disclosed.localeCompare(b.dates.disclosed) || a.id.localeCompare(b.id),
    big: (a, b) => (b.affected?.count ?? 0) - (a.affected?.count ?? 0),
    az: (a, b) => a.organisation.localeCompare(b.organisation),
  }[$('sort').value];
  const rows = db.incidents.filter(r =>
    (!cat || (cat === 'counted' ? counted(r) : r.category === cat)) && (!sec || r.sector === sec) &&
    (!q || [r.organisation, r.summary, r.supplier, r.sector, r.id, ...r.data_types].join(' ').toLowerCase().includes(q))).sort(by);
  $('count').textContent = `${rows.length} of ${db.incidents.length} records`;
  $('list').replaceChildren(...(rows.length ? rows.map(row) : [el('p', { textContent: 'No records match. Try clearing the search or filters.' })]));
}

function openFromHash() {
  const id = location.hash.slice(1);
  if (!/^SG-\d{4}-\d{3}$/.test(id)) return;
  if (!$(id)) { $('q').value = $('cat').value = $('sector').value = ''; render(); }
  const n = $(id); if (n) { n.open = true; n.scrollIntoView({ block: 'center' }); }
}

function start() {
  const main = db.incidents.filter(counted);
  $('asof').textContent = `Last updated ${fmt(db.as_of)}.`;
  stats(main); weekly(main, db.period.from, db.as_of); sectors(main);
  $('cat').append(new Option('All types', ''), new Option('Confirmed incidents', 'counted'), ...Object.entries(CAT).map(([v, t]) => new Option(t, v)));
  $('sector').append(new Option('All sectors', ''), ...[...new Set(db.incidents.map(r => r.sector))].sort().map(s => new Option(s, s)));
  const sup = Map.groupBy(db.incidents.filter(r => r.supplier && counted(r)), r => r.supplier);
  $('suppliers').append(...[...sup].sort((a, b) => /^Unnamed/.test(a[0]) - /^Unnamed/.test(b[0]) || b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .map(([s, rs]) => { const li = el('li', {}, s), sm = el('small'); rs.forEach((r, i) => sm.append(i ? ', ' : '', el('a', { href: '#' + r.id, textContent: r.organisation }))); li.append(sm); return li; }));
  $('alerts').append(...db.national_alerts.toReversed().map(a => el('li', {}, link({ url: a.url, title: a.title }), el('small', { textContent: `${a.issuer}, ${fmt(a.date)}` }))));
  for (const id of ['q', 'cat', 'sector', 'sort']) $(id).addEventListener('input', render);
  render(); openFromHash(); addEventListener('hashchange', openFromHash);
}

try {
  const res = await fetch('data/incidents.json');
  if (!res.ok) throw new Error(res.status);
  db = await res.json();
  start();
} catch (e) {
  console.error(e);
  $('list').replaceChildren(el('p', { textContent: 'The incident data could not be loaded. Refresh the page to try again.' }));
}
