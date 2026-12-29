// Generates one page per incident, plus the sitemap. Run: node scripts/build.mjs
import fs from 'node:fs';
const SITE = 'https://breachmap.hyaczin.com', CONTACT = 'hello@hyaczin.com';
const db = JSON.parse(fs.readFileSync('public/data/incidents.json', 'utf8'));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = d => new Date(d + 'T00:00Z').toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const KIND = { breach: 'data breach', incident: 'cyber incident', accidental: 'accidental data disclosure', claim: 'unverified attack claim', enforcement: 'court case' };
const CAUSE = { flaw: 'Security flaw or wrong setting', stolen_access: 'Stolen or misused login', ransomware: 'Ransomware', human_error: 'Human error', not_disclosed: 'Not disclosed' };
const people = a => a ? `${a.qualifier === 'exact' ? '' : a.qualifier[0].toUpperCase() + a.qualifier.slice(1) + ' '}${a.count.toLocaleString('en-SG')} ${a.unit}` : 'Number not given';
const short = n => n.replace(/ \(.*|, including.*/, '');

function page(r) {
  const d = r.dates, name = short(r.organisation), title = `${name} ${KIND[r.category]}, ${fmt(d.disclosed).split(' ').slice(1).join(' ')}`;
  const url = `${SITE}/incident/${r.slug}.html`;
  // Unproven or under-review records stay out of search results, to be fair to the organisations named.
  const hide = r.needs_review || r.category === 'claim' || r.category === 'enforcement';
  const facts = [
    ['Affected', people(r.affected)],
    ['Happened', d.incident && (d.incident_end ? `${fmt(d.incident)} to ${fmt(d.incident_end)}` : fmt(d.incident))],
    ['Detected', d.detected && fmt(d.detected)],
    ['Made public', fmt(d.disclosed)],
    ['Data involved', r.data_types.join(', ')],
    ['How', r.cause && (r.cause_note ?? CAUSE[r.cause])],
    ['Supplier', r.supplier],
    ['Possible origin', r.origin?.note],
    ['Sector', r.sector],
    ['Needs review', r.review_note],
  ].filter(f => f[1]);
  const same = r.supplier_incident_id ? db.incidents.filter(o => o !== r && o.supplier_incident_id === r.supplier_incident_id) : [];
  const mail = `mailto:${CONTACT}?subject=${encodeURIComponent(`Mistake in ${r.id} (${name})`)}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | SG Breach Map</title>
<meta name="description" content="${esc(r.summary)}">
<link rel="canonical" href="${url}">${hide ? '\n<meta name="robots" content="noindex">' : ''}
<meta property="og:type" content="article">
<meta property="og:site_name" content="SG Breach Map">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(r.summary)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/preview.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="A dark map of Singapore with dots marking organisations hit by cyber attacks and data breaches">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="../icon.svg">
<link rel="stylesheet" href="../records.css">
<link rel="stylesheet" href="../site.css">
</head>
<body>
<header class="site">
  <a class="brand" href="../index.html"><img src="../icon.svg" alt="">SG Breach Map</a>
  <nav aria-label="Main"><a href="../index.html">Map</a> <a href="../paths.html">Attack paths</a> <a href="../records.html">Records</a> <a href="../check.html">Was I affected?</a> <a href="../lessons.html">For businesses</a></nav>
</header>
<div class="intro">
  <h1>${esc(r.organisation)}</h1>
  <p class="lead">${esc(KIND[r.category][0].toUpperCase() + KIND[r.category].slice(1))}, made public ${fmt(d.disclosed)}</p>
</div>
<main class="article">
  <p class="summary">${esc(r.summary)}</p>
  <dl>${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
  ${r.category === 'claim' || r.category === 'enforcement' ? '' : '<p><a href="../check.html">Check whether this could affect you, and what to do</a></p>'}
  ${same.length ? `<h2>Also hit through ${esc(r.supplier)}</h2>\n  <ul>${same.map(o => `<li><a href="${o.slug}.html">${esc(o.organisation)}</a></li>`).join('')}</ul>` : ''}
  <h2>Updates</h2>
  <ul>${r.history.map(h => `<li>${fmt(h.date)}: ${esc(h.note)}</li>`).join('')}</ul>
  <h2>Sources</h2>
  <ul>${r.sources.map(s => `<li><a href="${esc(s.url)}" rel="noopener">${esc(s.publisher)}</a>${s.checked ? `, checked ${fmt(s.checked)}` : ', not machine-checked'}</li>`).join('')}</ul>
  ${r.origin ? `<h2>Sources for the possible origin</h2>\n  <ul>${r.origin.sources.map(s => `<li><a href="${esc(s.url)}" rel="noopener">${esc(s.publisher)}</a>, checked ${fmt(s.checked)}</li>`).join('')}</ul>` : ''}
  <p class="note-line">${r.location ? `<a href="../index.html#${r.id}">Show on the map</a> · ` : ''}<a href="${esc(mail)}">Report a mistake</a></p>
  <p class="note-line">Independent project, not affiliated with CSA or any government agency.</p>
</main>
</body>
</html>
`;
}

fs.rmSync('public/incident', { recursive: true, force: true });
fs.mkdirSync('public/incident', { recursive: true });
for (const r of db.incidents) fs.writeFileSync(`public/incident/${r.slug}.html`, page(r));
const listed = db.incidents.filter(r => !r.needs_review && r.category !== 'claim' && r.category !== 'enforcement');
const urls = [['', db.as_of], ['check.html', db.as_of], ['paths.html', db.as_of], ['lessons.html', db.as_of], ['records.html', db.as_of],
  ...listed.map(r => [`incident/${r.slug}.html`, r.history.at(-1).date])];
fs.writeFileSync('public/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, d]) => `<url><loc>${SITE}/${u}</loc><lastmod>${d}</lastmod></url>`).join('\n')}\n</urlset>\n`);
console.log(`Built ${db.incidents.length} incident pages; ${listed.length} listed for search engines`);
