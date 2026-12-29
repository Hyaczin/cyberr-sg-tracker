// The "where attacks may have come from" map: lines from a country to an office in Singapore.
import { CAT, counted, el, fmt, link, load } from './common.js';
import * as maplibregl from './vendor/maplibre-gl.mjs';
const $ = id => document.getElementById(id);
const COLOR = { server: '#338ced', group: '#e76624' };
const VIEW = [[-6, -14], [134, 62]], STEPS = 120, TRAIL = 16, LAP = 7000;
const rad = Math.PI / 180;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const short = n => n.replace(/ \(.*|, including.*/, '');

const mx = lon => lon * rad, my = lat => Math.log(Math.tan(Math.PI / 4 + lat * rad / 2));
// A great-circle route. `bend` pushes it sideways so routes between the same two places stay apart.
function route(a, b, bend) {
  const v = p => [Math.cos(p.lat * rad) * Math.cos(p.lon * rad), Math.cos(p.lat * rad) * Math.sin(p.lon * rad), Math.sin(p.lat * rad)];
  const A = v(a), B = v(b), w = Math.acos(A[0] * B[0] + A[1] * B[1] + A[2] * B[2]);
  const dx = b.lon - a.lon, dy = b.lat - a.lat, len = Math.hypot(dx, dy);
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = i / STEPS, p = Math.sin((1 - t) * w) / Math.sin(w), q = Math.sin(t * w) / Math.sin(w), [x, y, z] = A.map((n, k) => p * n + q * B[k]);
    const off = bend * Math.sin(Math.PI * t);
    return [Math.atan2(y, x) / rad - dy / len * off, Math.atan2(z, Math.hypot(x, y)) / rad + dx / len * off];
  });
}

const db = await load();
const sources = [
  ...db.incidents.filter(r => r.origin && r.location).map(r => ({ key: r.id, name: short(r.organisation), date: r.dates.disclosed, kind: counted(r) ? CAT[r.category] : r.category === 'claim' ? CAT.claim : `${CAT[r.category]}, needs review`, to: r.location, origin: r.origin, summary: r.summary, page: `incident/${r.slug}.html` })),
  ...(db.campaigns ?? []).map(c => ({ key: c.slug, name: c.short, date: c.date, early: true, kind: `${c.kind}, not counted`, to: c.location, origin: c.origin, summary: `${c.target}. ${c.summary}` })),
].sort((a, b) => Boolean(a.early) - Boolean(b.early) || (a.origin.basis === 'server' ? 0 : 1) - (b.origin.basis === 'server' ? 0 : 1) || b.date.localeCompare(a.date));
const fromCountry = Map.groupBy(sources.flatMap(s => s.origin.places.map(p => ({ s, p }))), x => x.p.country);
const flights = [...fromCountry.values()].flatMap(xs => xs.map(({ s, p }, i) => ({ s, p, path: route(p, s.to, (i - (xs.length - 1) / 2) * Math.min(7, 36 / xs.length)) })));

let map, picked = null, playing = !calm, clock = 0.55 * LAP, last = null;
const fc = features => ({ type: 'FeatureCollection', features });
const feature = (type, coordinates, properties) => ({ type: 'Feature', geometry: { type, coordinates }, properties });
const shown = () => flights.filter(f => !picked || f.s.key === picked);

function plane() {
  const c = Object.assign(document.createElement('canvas'), { width: 44, height: 44 }), g = c.getContext('2d');
  g.beginPath(); g.moveTo(22, 3); g.lineTo(36, 39); g.lineTo(22, 31); g.lineTo(8, 39); g.closePath();
  g.fillStyle = '#fff'; g.strokeStyle = '#101112'; g.lineWidth = 3; g.stroke(); g.fill();
  return g.getImageData(0, 0, 44, 44);
}
function move() {
  const heads = [], tails = [];
  shown().forEach((f, i) => {
    const at = (clock / LAP + i * 0.37) % 1 * STEPS, n = Math.min(STEPS - 1, Math.floor(at)), k = at - n, a = f.path[n], b = f.path[n + 1];
    const here = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    heads.push(feature('Point', here, { turn: Math.atan2(mx(b[0]) - mx(a[0]), my(b[1]) - my(a[1])) / rad }));
    const tail = [...f.path.slice(Math.max(0, n - TRAIL), n + 1), here];
    tails.push(feature('LineString', tail, { color: COLOR[f.s.origin.basis] }));
  });
  map.getSource('heads').setData(fc(heads)); map.getSource('tails').setData(fc(tails));
}
function tick(now) {
  if (playing && !document.hidden) { if (last !== null) clock += Math.min(now - last, 100); move(); }
  last = now; requestAnimationFrame(tick);
}
function paint() {
  if (!map?.getSource('routes')) return;
  const on = shown();
  map.getSource('routes').setData(fc(flights.map(f => feature('LineString', f.path, { basis: f.s.origin.basis, dim: on.includes(f) ? 1 : 0.15 }))));
  const spots = new Map();
  for (const f of on) { spots.set(f.p.country, feature('Point', [f.p.lon, f.p.lat], { name: f.p.country, from: 1 })); spots.set(f.s.key, feature('Point', [f.s.to.lon, f.s.to.lat], { name: f.s.name, from: 0 })); }
  map.getSource('spots').setData(fc([...spots.values()]));
  move();
}

function initMap() {
  map = new maplibregl.Map({ container: 'world', style: 'https://tiles.openfreemap.org/styles/dark', bounds: VIEW, fitBoundsOptions: { padding: 12 },
    renderWorldCopies: false, cooperativeGestures: true, dragRotate: false, attributionControl: { compact: true } });
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.on('style.load', () => {
    for (const l of map.getStyle().layers) if (l.type === 'symbol') map.setLayerZoomRange(l.id, Math.max(8, l.minzoom ?? 0), 24);
    map.setPaintProperty('water', 'fill-color', '#1c2c3a');
    map.addImage('plane', plane(), { pixelRatio: 2 });
    for (const id of ['routes', 'tails', 'heads', 'spots']) map.addSource(id, { type: 'geojson', data: fc([]) });
    for (const basis of ['server', 'group']) map.addLayer({ id: 'route-' + basis, type: 'line', source: 'routes', filter: ['==', ['get', 'basis'], basis],
      paint: { 'line-color': COLOR[basis], 'line-width': 2, 'line-opacity': ['*', 0.7, ['get', 'dim']], ...(basis === 'group' ? { 'line-dasharray': [3, 2] } : {}) } });
    map.addLayer({ id: 'tails', type: 'line', source: 'tails', layout: { 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 5, 'line-blur': 2 } });
    map.addLayer({ id: 'spots', type: 'circle', source: 'spots', paint: { 'circle-radius': 5, 'circle-color': ['case', ['==', ['get', 'from'], 1], '#101112', '#ffffff'], 'circle-stroke-color': ['case', ['==', ['get', 'from'], 1], '#ffffff', '#101112'], 'circle-stroke-width': 2 } });
    map.addLayer({ id: 'heads', type: 'symbol', source: 'heads', layout: { 'icon-image': 'plane', 'icon-rotate': ['get', 'turn'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
    const text = { 'text-font': ['Noto Sans Regular'], 'text-size': 13, 'text-variable-anchor': ['top', 'left', 'right', 'bottom'], 'text-radial-offset': 0.9 };
    const ink = { 'text-color': '#efefef', 'text-halo-color': '#101112', 'text-halo-width': 1.5 };
    map.addLayer({ id: 'countries', type: 'symbol', source: 'spots', filter: ['==', ['get', 'from'], 1], layout: { ...text, 'text-field': ['get', 'name'], 'text-allow-overlap': true }, paint: ink });
    map.addLayer({ id: 'offices', type: 'symbol', source: 'spots', minzoom: 8, filter: ['==', ['get', 'from'], 0], layout: { ...text, 'text-field': ['get', 'name'] }, paint: ink });
    map.addSource('sg', { type: 'geojson', data: feature('Point', [103.82, 1.35], {}) });
    map.addLayer({ id: 'sg', type: 'symbol', source: 'sg', maxzoom: 8, layout: { ...text, 'text-size': 15, 'text-field': 'Singapore', 'text-allow-overlap': true }, paint: ink });
    paint(); requestAnimationFrame(tick);
  });
}

function pick(key) {
  picked = picked === key ? null : key;
  for (const b of document.querySelectorAll('.flight')) { const on = b.dataset.key === picked; b.setAttribute('aria-expanded', String(on)); b.nextElementSibling.hidden = !on; }
  $('all').hidden = !picked;
  paint();
  const box = new maplibregl.LngLatBounds();
  if (picked) shown().forEach(f => f.path.forEach(p => box.extend(p)));
  map?.fitBounds(picked ? box : VIEW, { padding: picked ? { top: 50, left: 50, right: 50, bottom: 95 } : 12, animate: !calm });
}

let early = false;
for (const s of sources) {
  if (s.early && !early) { early = true; $('flights').append(el('h3', { textContent: 'Before July 2026' })); }
  const o = s.origin, b = el('button', { type: 'button', className: `flight ${o.basis}` },
    el('strong', { textContent: `${o.places.map(p => p.country).join(' and ')} → ${s.name}` }),
    el('small', { textContent: `${o.basis === 'server' ? 'Attacker’s servers' : `Suspected base of ${o.actor}`} · ${s.early ? fmt(s.date, { month: 'short', year: 'numeric' }) : fmt(s.date)}` }), el('small', { textContent: s.kind }));
  b.dataset.key = s.key; b.setAttribute('aria-expanded', 'false'); b.addEventListener('click', () => pick(s.key));
  const src = el('p', {}, 'Sources: '); o.sources.forEach((x, i) => src.append(i ? ', ' : '', link(x)));
  $('flights').append(el('div', { className: 'leg' }, b, el('div', { className: 'more', hidden: true }, el('p', { textContent: o.note }), el('p', { textContent: s.summary }), src,
    s.page ? el('p', {}, el('a', { href: s.page, textContent: 'Full record' })) : null)));
}
const all = db.incidents.filter(counted), none = all.filter(r => !r.origin).length;
$('n-origin').textContent = `${none} of ${all.length} confirmed incidents have no published origin. On 27 December, police and CSA said attackers in recent breaches were believed to be overseas, but named no country.`;
$('all').hidden = true; $('all').addEventListener('click', () => pick(picked));
const label = () => { $('motion').textContent = playing ? 'Pause' : 'Play'; };
$('motion').addEventListener('click', () => { playing = !playing; label(); }); label();
$('origins').hidden = !sources.length;
try { initMap(); } catch (e) {
  console.error(e); map = null; $('motion').hidden = true;
  $('world').append(el('p', { className: 'fallback', textContent: 'The map needs WebGL, which this browser has turned off. The list still works.' }));
}
