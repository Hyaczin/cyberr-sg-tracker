// Decides whether an automatic update may go live. Run: node guard.mjs <base-ref> <head-ref>
// It replaces a human reviewer, so when in doubt it refuses.
import { execFileSync } from 'node:child_process';
const [base, head] = process.argv.slice(2);
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 64e6 });
const DATA = 'public/data/incidents.json', LOG = 'CHANGELOG.md', MAX_NEW = 8;
const errors = [];

const files = git('diff', '--name-only', base, head).split('\n').filter(Boolean);
for (const f of files) if (f !== DATA && f !== LOG) errors.push(`${f} may not be changed automatically`);

const read = ref => JSON.parse(git('show', `${ref}:${DATA}`));
const before = read(base), after = read(head);
// Set only when the owner asked for a correction that removes something.
const ownerAsked = /^Owner-Correction: yes$/m.test(git('log', '--format=%B', `${base}..${head}`));
const old = new Map(before.incidents.map(r => [r.id, r])), now = new Map(after.incidents.map(r => [r.id, r]));
const counted = r => (r.category === 'breach' || r.category === 'incident') && !r.needs_review;

const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
if (after.as_of < before.as_of || after.as_of > tomorrow) errors.push(`as_of ${after.as_of} goes backwards or is in the future`);
if (after.period.from !== before.period.from) errors.push('the tracked period may not change');

const added = after.incidents.filter(r => !old.has(r.id));
if (added.length > MAX_NEW) errors.push(`${added.length} new records at once (limit ${MAX_NEW})`);
for (const id of old.keys()) if (!now.has(id) && !ownerAsked) errors.push(`${id} was removed`);

for (const r of after.incidents) {
  const o = old.get(r.id), bad = m => errors.push(`${r.id} ${r.organisation}: ${m}`);
  if (counted(r) && !(o && counted(o)) && !r.sources.some(s => s.checked && (s.type === 'official' || s.type === 'news')))
    bad('counted without a checked official or news source');
  if (!o) continue;
  if (ownerAsked) continue;
  if (o.affected && !r.affected) bad('a known number was removed');
  if (o.origin && !r.origin) bad('a known origin was removed');
  if (o.location && !r.location) bad('a known location was removed');
  if (r.slug !== o.slug) bad('the page address was changed');
  if (r.sources.length < o.sources.length) bad('a source was removed');
  if (r.history.length < o.history.length) bad('update history was removed');
}
const strip = d => JSON.stringify({ i: d.incidents, a: d.national_alerts, c: d.campaigns });
if (strip(before) !== strip(after) && !files.includes(LOG)) errors.push(`records changed without an entry in ${LOG}`);
if (after.national_alerts.length < before.national_alerts.length && !ownerAsked) errors.push('a national alert was removed');

if (errors.length) { console.error(errors.join('\n')); console.error(`REFUSED: ${errors.length} problem(s)`); process.exit(1); }
console.log(`ALLOWED: ${added.length} new record(s), ${files.length} file(s) changed`);
