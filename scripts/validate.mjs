// Checks public/data/incidents.json. Run: node scripts/validate.mjs
import fs from 'node:fs';
const file = process.argv[2] ?? 'public/data/incidents.json';
const db = JSON.parse(fs.readFileSync(file, 'utf8'));
const errors = [];
const CATEGORIES = ['breach', 'incident', 'accidental', 'claim', 'enforcement'];
const QUALIFIERS = ['about', 'up to', 'more than', 'exact'];
const CAUSES = ['flaw', 'stolen_access', 'ransomware', 'human_error', 'not_disclosed'];
const slugs = new Set();
const isDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
const isUrl = u => { try { return new URL(u).protocol === 'https:'; } catch { return false; } };
const ids = new Set(), names = new Set();

// Where an attack came from. Optional: leave it out unless a source that was opened says so.
const checkOrigin = (o, bad) => {
  if (!['server', 'group'].includes(o.basis)) bad('origin basis must be server or group');
  if (o.basis === 'group' && !o.actor) bad('a group origin must name the group');
  if (!o.note?.trim()) bad('origin needs a note');
  if (!o.places?.length || o.places.some(p => !p.country || !(Math.abs(p.lat) <= 90) || !(Math.abs(p.lon) <= 180))) bad('origin needs places with a country and coordinates');
  if (!o.sources?.length || o.sources.some(s => !isUrl(s.url) || !s.publisher || !s.checked)) bad('every origin source must be a checked link');
};

if (!isDate(db.as_of)) errors.push('as_of is not a date');
for (const r of db.incidents) {
  const bad = m => errors.push(`${r.id ?? '?'} ${r.organisation ?? '?'}: ${m}`);
  if (!/^SG-\d{4}-\d{3}$/.test(r.id)) bad('bad id');
  if (ids.has(r.id)) bad('duplicate id'); ids.add(r.id);
  const key = `${r.organisation?.toLowerCase()}|${r.dates?.disclosed}`;
  if (names.has(key)) bad('possible duplicate'); names.add(key);
  for (const f of ['organisation', 'sector', 'summary']) if (!r[f]?.trim()) bad(`missing ${f}`);
  if (!CATEGORIES.includes(r.category)) bad(`unknown category ${r.category}`);
  if (!/^[a-z0-9-]+-\d{4}$/.test(r.slug ?? '')) bad('bad slug');
  if (slugs.has(r.slug)) bad('duplicate slug, add something to tell them apart'); slugs.add(r.slug);
  const noCause = r.category === 'claim' || r.category === 'enforcement';
  if (noCause ? r.cause !== null : !CAUSES.includes(r.cause)) bad('bad cause');
  if (r.cause && r.cause !== 'not_disclosed' && !r.cause_note) bad('a known cause needs a cause_note');
  const d = r.dates ?? {};
  if (!d.disclosed) bad('missing disclosed date');
  for (const [k, v] of Object.entries(d)) if (v !== null) {
    if (!isDate(v)) bad(`${k} is not a valid date`);
    else if (v > db.as_of) bad(`${k} is in the future`);
  }
  if (d.disclosed < db.period.from) bad('disclosed before the tracked period');
  if (r.id?.slice(3, 7) !== d.disclosed?.slice(0, 4)) bad('id year must match the year disclosed');
  if (d.incident && d.detected && d.incident > d.detected) bad('detected before it happened');
  if (d.detected && d.detected > d.disclosed) bad('disclosed before it was detected');
  if (d.incident && d.incident > d.disclosed) bad('disclosed before it happened');
  if (d.updated && d.updated < d.disclosed) bad('updated before it was disclosed');
  if (r.affected && (!Number.isInteger(r.affected.count) || r.affected.count < 1 || !QUALIFIERS.includes(r.affected.qualifier) || !r.affected.unit)) bad('bad affected');
  const l = r.location;
  if (l === undefined) bad('location must be set, or null if unknown');
  if (l && (!l.address || !(l.lat > 1.15 && l.lat < 1.48) || !(l.lon > 103.6 && l.lon < 104.1))) bad('location is outside Singapore or has no address');
  if (r.origin) checkOrigin(r.origin, bad);
  if (!r.sources?.length) bad('no sources');
  for (const s of r.sources ?? []) if (!isUrl(s.url) || !s.publisher) bad(`bad source ${s.url}`);
  if (!r.sources?.some(s => s.checked)) bad('no source has been checked');
  if (r.category === 'claim' && !r.needs_review) bad('claims must be marked needs_review');
  if (r.needs_review !== Boolean(r.review_note)) bad('needs_review and review_note disagree');
  for (const h of r.history ?? []) if (!isDate(h.date) || !h.note) bad('bad history entry');
}
for (const c of db.campaigns ?? []) {
  const bad = m => errors.push(`campaign ${c.slug}: ${m}`);
  if (!c.slug || !c.target || !c.short || !c.kind || !c.summary || !isDate(c.date) || !c.location || !c.origin) bad('missing a field'); else checkOrigin(c.origin, bad);
}
for (const a of db.national_alerts) if (!isDate(a.date) || !isUrl(a.url) || !a.title) errors.push(`bad national alert ${a.title}`);

if (errors.length) { console.error(errors.join('\n')); console.error(`FAILED: ${errors.length} problem(s)`); process.exit(1); }
console.log(`OK: ${db.incidents.length} records, ${db.national_alerts.length} national alerts`);
