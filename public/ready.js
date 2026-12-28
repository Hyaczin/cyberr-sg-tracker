// The readiness check on the business page. Answers are kept only in this browser.
import { el } from './common.js';
const $ = id => document.getElementById(id), KEY = 'breachmap-ready';
const fixes = [...document.querySelectorAll('[data-fix]')].map(card => ({
  id: card.dataset.fix, box: card.querySelector('input'), card,
  title: card.querySelector('h3').textContent, action: card.querySelector('p').textContent,
}));
let saved = [];
try { saved = JSON.parse(localStorage.getItem(KEY)) ?? []; } catch { /* private browsing: the check still works */ }
const todo = () => fixes.filter(f => !f.box.checked);

function draw() {
  const left = todo(), done = fixes.length - left.length;
  $('score').replaceChildren(el('b', { textContent: `${done} of ${fixes.length}` }), ' fixes done');
  [...$('meter').children].forEach((bar, i) => bar.classList.toggle('on', i < done));
  fixes.forEach(f => f.card.classList.toggle('is-done', f.box.checked));
  $('plan-h').textContent = left.length ? 'Still to do' : 'All six done';
  $('plan').replaceChildren(...(left.length ? left.map(f => el('li', {}, el('b', { textContent: f.title }), f.action))
    : [el('li', { textContent: 'Check them again every few months, and whenever you change a supplier or system.' })]));
  $('copied').textContent = '';
}

for (const f of fixes) {
  f.box.checked = Array.isArray(saved) && saved.includes(f.id);
  f.box.setAttribute('aria-label', `We’ve done this: ${f.title}`);
  f.box.addEventListener('change', () => {
    try { localStorage.setItem(KEY, JSON.stringify(fixes.filter(x => x.box.checked).map(x => x.id))); } catch { /* as above */ }
    draw();
  });
}
draw();

$('print').addEventListener('click', () => print());
$('copy').addEventListener('click', async () => {
  const left = todo();
  const text = [`Cyber readiness check: ${fixes.length - left.length} of ${fixes.length} fixes done`, '',
    ...(left.length ? ['Still to do:', ...left.map(f => `- ${f.title}. ${f.action}`)] : ['All six done.']), '',
    'https://breachmap.hyaczin.com/lessons.html'].join('\n');
  try { await navigator.clipboard.writeText(text); $('copied').textContent = 'Copied'; }
  catch { $('copied').textContent = 'Couldn’t copy. Use Print instead.'; }
});
