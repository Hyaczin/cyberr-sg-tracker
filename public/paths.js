import { CAUSE, counted, el, load } from './common.js';
const $ = id => document.getElementById(id);
const ORDER = ['flaw', 'stolen_access', 'ransomware', 'human_error', 'not_disclosed'];
const wayName = c => c === 'not_disclosed' ? 'Method not disclosed' : CAUSE[c];
const page = r => `incident/${r.slug}.html`;
const plural = n => `${n} ${n === 1 ? 'organisation' : 'organisations'}`;
const HINT = 'Select a way in or a supplier to trace its paths.';

let nodes = [], lines = [], pinned = null;

// Highlights every record in `ids` and fades the rest. `null` shows everything.
function show(ids) {
  for (const x of [...nodes, ...lines]) x.node.classList.toggle('off', Boolean(ids) && !x.ids.some(i => ids.has(i)));
}
function pin(p) {
  pinned = p;
  for (const n of nodes) if (n.pick) n.node.setAttribute('aria-pressed', String(Boolean(p) && n.pick.key === p.key));
  $('trace').textContent = p ? `${p.name}: ${plural(p.rows.length)}. ${p.rows.map(r => r.organisation).join(', ')}` : HINT;
  $('clear').hidden = !p;
  show(p && new Set(p.rows.map(r => r.id)));
}
function add(node, rows, pick) {
  const ids = rows.map(r => r.id);
  nodes.push({ node, ids, pick });
  node.addEventListener('pointerenter', () => show(new Set((pick?.rows ?? rows).map(r => r.id))));
  node.addEventListener('pointerleave', () => show(pinned && new Set(pinned.rows.map(r => r.id))));
  if (pick) node.addEventListener('click', () => pin(pinned?.key === pick.key ? null : pick));
  return node;
}

function draw() {
  const box = $('flow').getBoundingClientRect();
  if (!box.width) return;
  for (const l of lines) {
    const a = l.from.getBoundingClientRect(), b = l.to.getBoundingClientRect();
    const x1 = a.right - box.left, y1 = a.top + a.height / 2 - box.top, x2 = b.left - box.left, y2 = b.top + b.height / 2 - box.top, m = (x1 + x2) / 2;
    l.node.setAttribute('d', `M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}`);
  }
}
function connect(from, to, cause, rows) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  node.setAttribute('class', cause); node.style.stroke = `var(--${cause}, var(--not_disclosed))`;
  $('lines').append(node); lines.push({ node, from, to, ids: rows.map(r => r.id) });
}

function start(all) {
  const rows = all.filter(r => r.supplier || r.cause !== 'not_disclosed'), rest = all.filter(r => !rows.includes(r));
  $('n-known').textContent = `${rows.length} of ${all.length}`;
  $('n-unknown').textContent = `${rest.length} of ${all.length}`;

  for (const cause of ORDER) {
    const inWay = rows.filter(r => r.cause === cause);
    if (!inWay.length) continue;
    const way = add(el('button', { type: 'button', className: `stop start ${cause}` }, wayName(cause), el('small', { textContent: plural(inWay.length) })),
      inWay, { key: 'way:' + cause, name: wayName(cause), rows: inWay });
    const vias = el('div', { className: 'vias' });
    // Named suppliers first, largest first, then unnamed ones, then incidents with no supplier.
    const rank = s => !s ? 2 : /^Unnamed/.test(s) ? 1 : 0;
    const groups = [...Map.groupBy(inWay, r => r.supplier ?? '')].sort((a, b) => rank(a[0]) - rank(b[0]) || b[1].length - a[1].length || a[0].localeCompare(b[0]));
    for (const [supplier, rs] of groups) {
      // "Unnamed" labels describe separate companies, so only a named supplier is traced across ways in.
      const same = rank(supplier) === 0 ? rows.filter(r => r.supplier === supplier) : rs;
      const via = supplier
        ? add(el('button', { type: 'button', className: 'stop', textContent: supplier }), rs, { key: rank(supplier) === 0 ? 'via:' + supplier : `via:${cause}:${supplier}`, name: supplier, rows: same })
        : add(el('div', { className: 'stop none', textContent: 'No supplier mentioned' }), rs);
      const orgs = el('div', { className: 'orgs' });
      connect(way, via, cause, rs);
      for (const r of rs) {
        const org = add(el('a', { className: 'stop', href: page(r), textContent: r.organisation }), [r]);
        orgs.append(org); connect(via, org, cause, [r]);
        $('rows').append(el('tr', {}, el('td', { textContent: wayName(cause) }), el('td', { textContent: supplier || 'None mentioned' }), el('td', {}, el('a', { href: page(r), textContent: r.organisation }))));
      }
      vias.append(el('div', { className: 'via' }, via, orgs));
    }
    $('flow').append(el('div', { className: 'way' }, way, vias));
  }
  $('unknown-list').append(...rest.toSorted((a, b) => a.organisation.localeCompare(b.organisation)).map(r => el('li', {}, el('a', { href: page(r), textContent: r.organisation }))));

  $('clear').addEventListener('click', () => pin(null));
  addEventListener('keydown', e => { if (e.key === 'Escape') pin(null); });
  // Small screens get the table instead of the diagram.
  const small = matchMedia('(max-width:760px)'), swap = () => { $('as-table').open = small.matches; };
  small.addEventListener('change', swap); swap();
  $('view').hidden = false; $('unknown').hidden = !rest.length;
  pin(null); new ResizeObserver(draw).observe($('flow'));
}

try {
  start((await load()).incidents.filter(counted));
} catch (e) {
  console.error(e);
  $('problem').hidden = false;
}
