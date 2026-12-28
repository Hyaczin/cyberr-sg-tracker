import { affected, detail, el, fmt, load } from './common.js';
const $ = id => document.getElementById(id);
const KEY = 'sgbreachmap.orgs';
const URLS = {
  scam: ['ScamShield', 'https://www.scamshield.gov.sg/'],
  kill: ['ScamShield: bank kill switch', 'https://www.scamshield.gov.sg/kill-switch/'],
  pass: ['CSA advisory on passwords', 'https://www.csa.gov.sg/alerts-and-advisories/advisories/ad-2025-014/'],
  nric: ['PDPC and CSA advisory on NRIC numbers', 'https://www.pdpc.gov.sg/news-and-events/announcements/2025/06/joint-advisory-against-using-nric-numbers-for-authentication-by-pdpc-and-csa'],
  pdpc: ['Report a concern to PDPC', 'https://www.pdpc.gov.sg/individuals/e-services/report-a-data-protection-concern'],
  ica: ['ICA', 'https://www.ica.gov.sg/'],
};
// Most urgent first. A step shows when any selected incident exposed a matching type of data.
const STEPS = [
  [/^Online banking|^Bank account|^Trading account|^Holdings|^Transaction history|^Full card/, 'Check your bank, card and investment accounts now', 'Look for transactions you don’t recognise and turn on alerts for every transaction. If something is wrong, call your bank using the number on your card or its official site. Its kill switch can freeze access straight away.', 'kill'],
  [/password/i, 'Change that password everywhere you used it', 'Start with your email and bank. Use a different password for each account and turn on two-factor authentication.', 'pass'],
  [/^NRIC|^ID numbers/, 'Don’t trust someone because they know your NRIC number', 'Banks, police and government officers can be impersonated using leaked details. Never use your NRIC number as a password.', 'nric'],
  [/^Passport|^Travel document/, 'Watch for travel and immigration scams', 'Be wary of messages about visas, refunds or problems with your passport. If you are worried about misuse, ask the authority that issued it. For Singapore passports, that is ICA.', 'ica'],
  [/^Partial card/, 'Don’t treat your last four card digits as proof', 'A scammer may quote them to sound like your bank or a shop. Never share a one-time password.', null],
  [/^Booking|^Flight booking|^Order history|^Purchase/, 'Be careful with messages about your bookings or orders', 'Scammers can quote real dates, hotels or purchases. Open the company’s own app or website instead of tapping a link.', null],
  [/^Health/, 'Be wary of calls about your health', 'Someone who knows about a condition or appointment may still be a scammer. Call the clinic or hospital back on its official number.', null],
  [/types not stated|^Personal data$|^App user/, 'Ask what was exposed', 'The organisation hasn’t said publicly. Contact its data protection officer and ask what it held about you and whether it was taken.', null],
];

const a = k => el('a', { href: URLS[k][1], target: '_blank', rel: 'noopener noreferrer', textContent: URLS[k][0] });
const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? []; } catch { return []; } };
const save = ids => { try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch { /* private browsing: the page still works */ } };

function step(title, text, links) {
  return el('li', {}, el('b', { textContent: title }), el('span', { textContent: text + ' ' }), ...links.flatMap((k, i) => [i ? ', ' : '', a(k)]));
}

function result(rows, picked) {
  const hits = rows.filter(r => picked.has(r.id)).sort((x, y) => y.dates.disclosed.localeCompare(x.dates.disclosed));
  $('jump').textContent = hits.length ? `See results (${hits.length})` : 'See results';
  if (!hits.length) return $('result').replaceChildren(el('h2', { textContent: 'Nothing ticked yet' }),
    el('p', { className: 'lead', textContent: `Choose from ${rows.length} incidents made public since July 2026. You’ll see what may have been exposed and what to do about it.` }));
  const exposed = hits.filter(r => r.data_types.length), types = [...new Set(exposed.flatMap(r => r.data_types))];
  const steps = STEPS.filter(([re]) => types.some(t => re.test(t)));
  $('result').replaceChildren(
    el('h2', { textContent: exposed.length ? `Your details may be involved in ${exposed.length} incident${exposed.length > 1 ? 's' : ''}` : 'No personal data confirmed exposed so far' }),
    el('p', { className: 'lead', textContent: 'Being a customer doesn’t mean your data was taken. Only the organisation can confirm that, and it should contact you if you are affected.' }),
    ...hits.map(r => el('article', { className: 'hit' }, el('h3', { textContent: r.organisation }),
      el('p', { className: 'when', textContent: `Made public ${fmt(r.dates.disclosed)} · ${affected(r.affected)}${r.needs_review ? ' · Needs review' : ''}` }),
      el('p', { textContent: r.data_types.length ? `May include: ${r.data_types.join(', ').toLowerCase().replace(/nric\/fin/g, 'NRIC/FIN').replace(/\bid\b/g, 'ID')}.` : 'No personal data has been confirmed as exposed. Check again later.' }),
      el('details', {}, el('summary', { textContent: 'What happened, and sources' }), ...detail(r)))),
    el('div', { className: 'steps' }, el('h2', { textContent: 'What to do' }), el('ol', {},
      ...steps.map(([, t, d, k]) => step(t, d, k ? [k] : [])),
      step('Expect convincing scam messages', 'Leaked details make scams sound real. Don’t tap links or share one-time passwords. If you’re unsure, call the ScamShield helpline on 1799, at any hour.', ['scam']),
      step('If the organisation doesn’t help', 'Write to its data protection officer first. If you are not satisfied, you can raise it with the Personal Data Protection Commission.', ['pdpc'])),
      el('p', { className: 'why', textContent: 'General guidance, not legal or financial advice. If you have lost money, call your bank and the police straight away.' })));
}

try {
  const db = await load();
  const rows = db.incidents.filter(r => r.category !== 'claim' && r.category !== 'enforcement').sort((x, y) => x.organisation.localeCompare(y.organisation));
  const picked = new Set(saved().filter(id => rows.some(r => r.id === id)));
  const update = () => { save([...picked]); result(rows, picked); };
  const nodes = rows.map(r => {
    const box = el('input', { type: 'checkbox', checked: picked.has(r.id), value: r.id });
    box.addEventListener('change', () => { box.checked ? picked.add(r.id) : picked.delete(r.id); update(); });
    return [r, el('label', { className: 'org' }, box, el('span', { textContent: r.organisation }, el('small', { textContent: r.sector }))), box];
  });
  $('orgs').append(...nodes.map(n => n[1]));
  $('find').addEventListener('input', () => {
    const q = $('find').value.trim().toLowerCase(); let shown = 0;
    for (const [r, n] of nodes) { n.hidden = !`${r.organisation} ${r.sector} ${r.supplier ?? ''}`.toLowerCase().includes(q); shown += !n.hidden; n.style.display = n.hidden ? 'none' : ''; }
    $('none').hidden = shown > 0;
  });
  $('clear').addEventListener('click', () => { picked.clear(); nodes.forEach(n => { n[2].checked = false; }); update(); });
  result(rows, picked);
} catch (e) {
  console.error(e);
  $('result').replaceChildren(el('p', { textContent: 'The incident data could not be loaded. Refresh the page to try again.' }));
}
