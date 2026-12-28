import { CAT, affected, counted, detail, el, fmt, link, load } from './common.js';
import * as maplibregl from './vendor/maplibre-gl.mjs';

const $ = id => document.getElementById(id);
const DAY = 864e5;
const HOME = [[103.6, 1.21], [104.1, 1.47]];
const KINDS = {
  breach: { label: 'Data breaches', color: '#e76624' },
  incident: { label: 'Security incidents', color: '#338ced' },
  other: { label: 'Not counted: claims, accidents, court cases', color: '#00a888' },
};
const kindOf = r => counted(r) ? r.category : 'other';
const iso = t => new Date(t).toISOString().slice(0, 10);
const short = n => n.replace(/ \(.*|, including.*/, '');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const db = await load().catch(e => {
  console.error(e);
  $('panel').append(el('p', { className: 'detail', textContent: 'The incident data could not be loaded. Refresh the page to try again.' }));
  throw e;
});
const start = Date.parse(db.period.from), lastDay = Math.round((Date.parse(db.as_of) - start) / DAY);
const state = { day: lastDay, selected: null, timer: null };
const today = () => iso(start + state.day * DAY);

/* ---------- filtering ---------- */
const matches = r => {
  const q = $('q').value.trim().toLowerCase();
  return $('k-' + kindOf(r)).checked && (!$('sector').value || r.sector === $('sector').value) &&
    (!$('supplier').checked || r.supplier) &&
    (!q || [r.organisation, r.summary, r.supplier, r.sector, ...r.data_types].join(' ').toLowerCase().includes(q));
};
const upToNow = r => r.dates.disclosed <= today();

/* ---------- map ---------- */
let map, ready = false;
// Offices in the same building would hide each other, so spread them slightly.
const spots = Map.groupBy(db.incidents.filter(r => r.location), r => `${r.location.lat.toFixed(3)},${r.location.lon.toFixed(3)}`);
const position = r => {
  const same = spots.get(`${r.location.lat.toFixed(3)},${r.location.lon.toFixed(3)}`), a = same.indexOf(r) / same.length * 2 * Math.PI;
  const off = same.length > 1 ? 0.0006 : 0;
  return [r.location.lon + off * Math.cos(a), r.location.lat + off * Math.sin(a)];
};
const features = rows => ({ type: 'FeatureCollection', features: rows.filter(r => r.location).map(r => ({
  type: 'Feature', geometry: { type: 'Point', coordinates: position(r) },
  properties: { id: r.id, name: short(r.organisation), color: KINDS[kindOf(r)].color, n: r.affected?.count ?? 0,
    radius: r.affected ? 5 + Math.log10(r.affected.count) ** 1.55 : 6.5 } })) });

function initMap() {
  map = new maplibregl.Map({
    container: 'map', style: 'https://tiles.openfreemap.org/styles/dark', bounds: HOME, fitBoundsOptions: { padding: 16 },
    maxBounds: [[103.3, 0.95], [104.35, 1.75]], maxPitch: 65, attributionControl: { compact: true },
  });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  map.on('style.load', () => {
    const source = Object.entries(map.getStyle().sources).find(([, s]) => s.type === 'vector')?.[0];
    if (source) map.addLayer({ id: 'towers', type: 'fill-extrusion', source, 'source-layer': 'building', minzoom: 12.5,
      layout: { visibility: $('tilt').checked ? 'visible' : 'none' },
      paint: { 'fill-extrusion-color': '#3a3f46', 'fill-extrusion-opacity': 0.75, 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0] } });
    map.addSource('incidents', { type: 'geojson', data: features([]) });
    const given = ['>', ['get', 'n'], 0], picked = ['==', ['get', 'id'], ['literal', '']];
    map.addLayer({ id: 'dots', type: 'circle', source: 'incidents', layout: { 'circle-sort-key': ['-', ['get', 'radius']] }, paint: {
      'circle-radius': ['get', 'radius'], 'circle-color': ['get', 'color'],
      'circle-opacity': ['case', given, 0.75, 0.15], 'circle-stroke-color': ['case', picked, '#ffffff', given, '#101112', ['get', 'color']], 'circle-stroke-width': 2 } });
    map.addLayer({ id: 'names', type: 'symbol', source: 'incidents', layout: {
      'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-anchor': 'left',
      'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 1.3, 'symbol-sort-key': ['-', ['get', 'n']], 'text-optional': true },
      paint: { 'text-color': '#efefef', 'text-halo-color': '#101112', 'text-halo-width': 1.5 } });
    ready = true; render();
    if (state.selected) focusMap(state.selected);
  });
  map.on('click', 'dots', e => {
    const ids = [...new Set(e.features.map(f => f.properties.id))];
    if (ids.length === 1) select(ids[0]);
    else if (map.getZoom() < 14.5) map.easeTo({ center: e.lngLat, zoom: map.getZoom() + 2.5 });
    else select(ids[0]);
  });
  map.on('mousemove', 'dots', e => {
    map.getCanvas().style.cursor = 'pointer';
    const names = [...new Set(e.features.map(f => f.properties.id))].map(id => byId(id));
    const box = map.getContainer().getBoundingClientRect();
    tip(names.map(r => `${short(r.organisation)}: ${affected(r.affected).toLowerCase()}`).join('\n'), box.left + e.point.x, box.top + e.point.y);
  });
  map.on('mouseleave', 'dots', () => { map.getCanvas().style.cursor = ''; $('tip').hidden = true; });
}
const byId = id => db.incidents.find(r => r.id === id);

function tip(text, x, y) {
  const t = $('tip'); t.textContent = text; t.hidden = false;
  const b = t.getBoundingClientRect();
  t.style.left = Math.max(6, Math.min(innerWidth - b.width - 6, x - b.width / 2)) + 'px';
  t.style.top = Math.max(6, y - b.height - 14) + 'px';
}

function ping(r) {
  if (!ready || !r.location || calm) return;
  const node = el('div', { className: 'ping' }); node.style.setProperty('--c', KINDS[kindOf(r)].color);
  const m = new maplibregl.Marker({ element: node }).setLngLat(position(r)).addTo(map);
  setTimeout(() => m.remove(), 1300);
}
const focusMap = r => { if (ready && r.location) map.flyTo({ center: position(r), zoom: 15, pitch: $('tilt').checked ? 55 : 0, animate: !calm, duration: 1800 }); };
const goHome = () => map?.fitBounds(HOME, { padding: 16, pitch: 0, bearing: 0, animate: !calm });

/* ---------- side panel ---------- */
const dot = kind => { const d = el('span', { className: 'dot' }); d.style.setProperty('--c', kind === 'alert' ? '#fbb315' : KINDS[kind].color); return d; };

function feed() {
  const rows = db.incidents.filter(r => upToNow(r) && matches(r));
  const alerts = $('k-alert').checked ? db.national_alerts.filter(a => a.date <= today()) : [];
  const items = [...rows.map(r => ({ date: r.dates.disclosed, r })), ...alerts.map(a => ({ date: a.date, a }))].sort((x, y) => y.date.localeCompare(x.date) || (y.r?.id ?? 'z').localeCompare(x.r?.id ?? 'z'));
  const off = rows.filter(r => !r.location).length;
  $('panel').replaceChildren(
    el('div', { className: 'feed-head' }, el('h2', { textContent: `Feed to ${fmt(today())}` }),
      el('p', { textContent: `${rows.length} record${rows.length === 1 ? '' : 's'}${off ? `, ${off} not on the map (no confirmed address)` : ''}` })),
    ...items.map(({ date, r, a }) => {
      const day = fmt(date, { day: 'numeric', month: 'short' });
      if (a) return el('div', { className: 'item alert', style: 'cursor:default' }, dot('alert'), el('span', {}, el('strong', {}, link(a)), el('small', { textContent: `${day} · National alert, ${a.issuer}` })));
      const b = el('button', { type: 'button', className: 'item' }, dot(kindOf(r)),
        el('span', {}, el('strong', { textContent: short(r.organisation) }), el('small', { textContent: `${day} · ${CAT[r.category]}${r.needs_review ? ' (needs review)' : ''} · ${affected(r.affected)}` })));
      b.addEventListener('click', () => select(r.id)); return b;
    }),
    items.length ? '' : el('p', { className: 'detail', textContent: 'Nothing matches up to this date. Move the timeline forward or clear the filters.' }));
}

function card(r) {
  const back = el('button', { type: 'button', textContent: 'Back to feed' }); back.addEventListener('click', () => select(null));
  const same = r.supplier_incident_id ? db.incidents.filter(o => o !== r && o.supplier_incident_id === r.supplier_incident_id) : [];
  $('panel').replaceChildren(el('div', { className: 'detail' }, back,
    el('h2', { textContent: r.organisation }),
    el('p', { className: 'kind' }, dot(kindOf(r)), `${CAT[r.category]} · ${r.sector}${r.needs_review ? ' · Needs review' : ''}`),
    el('p', { className: 'big', textContent: affected(r.affected) }), ...detail(r),
    same.length ? el('div', { className: 'same' }, `Also hit through ${r.supplier}:`, el('br'), ...same.map(o => { const b = el('button', { type: 'button', textContent: short(o.organisation) }); b.addEventListener('click', () => select(o.id)); return b; })) : null));
  $('panel').scrollTop = 0;
}

function select(id) {
  const r = id ? byId(id) : null;
  state.selected = r; if (r) { stop(); if (!upToNow(r)) setDay(Math.round((Date.parse(r.dates.disclosed) - start) / DAY)); }
  history.replaceState(null, '', r ? '#' + r.id : location.pathname);
  $('tip').hidden = true; render(); if (r) { focusMap(r); if (innerWidth <= 760) $('panel').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); }
}

/* ---------- timeline ---------- */
function drawBars() {
  const days = Array.from({ length: lastDay + 1 }, () => []);
  for (const r of db.incidents.filter(matches)) days[Math.round((Date.parse(r.dates.disclosed) - start) / DAY)]?.push(r);
  const max = Math.max(4, ...days.map(d => d.length)), order = Object.keys(KINDS);
  $('bars').replaceChildren(...days.map(rows => el('div', {}, ...rows.sort((a, b) => order.indexOf(kindOf(a)) - order.indexOf(kindOf(b))).map(r => {
    const i = el('i'); i.style.cssText = `--c:${KINDS[kindOf(r)].color};height:${92 / max}%`; return i; }))));
  state.days = days;
}
function setDay(d) { state.day = Math.max(0, Math.min(lastDay, d)); }
function stop() { clearInterval(state.timer); state.timer = null; $('play').textContent = 'Play'; }
function play() {
  if (state.timer) return stop();
  if (state.selected) { state.selected = null; history.replaceState(null, '', location.pathname); goHome(); }
  if (state.day >= lastDay) state.day = 0;
  $('play').textContent = 'Pause';
  state.timer = setInterval(() => {
    setDay(state.day + 1); render(); state.days[state.day].forEach(ping);
    if (state.day >= lastDay) stop();
  }, 200 / $('speed').value);
  render();
}

/* ---------- render ---------- */
function render() {
  const main = db.incidents.filter(r => counted(r) && upToNow(r)), monthAgo = iso(start + (state.day - 30) * DAY);
  $('r-total').textContent = main.length;
  $('r-month').textContent = main.filter(r => r.dates.disclosed > monthAgo).length;
  const level = db.national_alerts.findLast(a => a.threat_level && a.date <= today());
  $('r-level').textContent = level?.threat_level ?? 'Not raised'; $('r-level').classList.toggle('up', !!level);
  $('date').textContent = fmt(today()); $('range').value = state.day; $('range').ariaValueText = fmt(today());
  $('head').style.left = `${(state.day + 0.5) / (lastDay + 1) * 100}%`;
  [...$('bars').children].forEach((b, i) => b.classList.toggle('future', i > state.day));
  $('marks').hidden = !$('k-alert').checked;
  if (ready) {
    map.getSource('incidents').setData(features(db.incidents.filter(r => upToNow(r) && (matches(r) || r === state.selected))));
    map.setPaintProperty('dots', 'circle-stroke-color', ['case', ['==', ['get', 'id'], state.selected?.id ?? ''], '#ffffff', ['>', ['get', 'n'], 0], '#101112', ['get', 'color']]);
  }
  state.selected ? card(state.selected) : feed();
}

/* ---------- set-up ---------- */
const counts = Object.groupBy(db.incidents, kindOf);
for (const [k, label, n] of [...Object.entries(KINDS).map(([k, v]) => [k, v.label, counts[k]?.length ?? 0]), ['alert', 'National alerts', db.national_alerts.length]])
  $('kinds').append(el('label', { className: 'check' + (k === 'alert' ? ' alert' : '') }, el('input', { type: 'checkbox', id: 'k-' + k, checked: true }), dot(k), el('span', { textContent: label }), el('b', { textContent: n })));
$('sector').append(new Option('All sectors', ''), ...[...new Set(db.incidents.map(r => r.sector))].sort().map(s => new Option(s, s)));
$('range').max = lastDay;
for (const a of db.national_alerts) {
  const i = el('i', { title: `${fmt(a.date)}: ${a.title} (${a.issuer})` }); i.style.left = `${((Date.parse(a.date) - start) / DAY + 0.5) / (lastDay + 1) * 100}%`; $('marks').append(i);
}
for (let d = 0; d <= lastDay; d++) { const t = iso(start + d * DAY); if (t.endsWith('-01')) { const s = el('span', { textContent: fmt(t, { month: 'short' }) }); s.style.left = `${d / (lastDay + 1) * 100}%`; $('months').append(s); } }

for (const id of ['q', 'sector', 'supplier', 'k-breach', 'k-incident', 'k-other', 'k-alert']) $(id).addEventListener('input', () => { state.selected = null; drawBars(); render(); });
$('tilt').addEventListener('input', () => { if (!ready) return; const on = $('tilt').checked; if (map.getLayer('towers')) map.setLayoutProperty('towers', 'visibility', on ? 'visible' : 'none'); map.easeTo({ pitch: on && map.getZoom() > 12 ? 55 : 0 }); });
$('reset').addEventListener('click', goHome);
$('play').addEventListener('click', play);
$('speed').addEventListener('input', () => { if (state.timer) { stop(); play(); } });
$('latest').addEventListener('click', () => { stop(); setDay(lastDay); render(); });
$('range').addEventListener('input', () => { stop(); state.selected = null; setDay(+$('range').value); render(); });
const dayAt = e => { const b = $('track').getBoundingClientRect(); return Math.floor((e.clientX - b.left) / b.width * (lastDay + 1)); };
const scrub = e => { stop(); state.selected = null; setDay(dayAt(e)); render(); };
$('track').addEventListener('pointerdown', e => { $('track').setPointerCapture(e.pointerId); scrub(e); });
$('track').addEventListener('pointermove', e => {
  if (e.buttons) scrub(e);
  const d = Math.max(0, Math.min(lastDay, dayAt(e))), day = iso(start + d * DAY);
  const lines = [...state.days[d].map(r => short(r.organisation)), ...db.national_alerts.filter(a => a.date === day).map(a => `Alert: ${a.title}`)];
  if (lines.length) tip([fmt(day), ...lines].join('\n'), e.clientX, $('track').getBoundingClientRect().top); else $('tip').hidden = true;
});
$('track').addEventListener('pointerleave', () => { $('tip').hidden = true; });

drawBars();
const fromHash = () => { const r = byId(location.hash.slice(1)); if (r) select(r.id); };
fromHash(); addEventListener('hashchange', fromHash);
render();
try { initMap(); } catch (e) {
  console.error(e);
  $('map').append(el('p', { className: 'fallback', textContent: 'The map needs WebGL, which this browser has turned off. The feed and timeline still work.' }));
}
