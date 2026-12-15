// Clicking the "Need attention" counter jumps to the next question that needs attention (v0.4.62).
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  const scrolled = []; w.Element.prototype.scrollIntoView = function () { scrolled.push(this); };
  const store = { settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: 'First name: Jane', resume: '' }, memory: { facts: {}, knowledge: [] } };
  const site = page(`<form><label for="a">First name</label><input id="a" required>
<label for="b">Describe your Linux experience</label><textarea id="b" required></textarea>
<label for="c">Favourite editor</label><input id="c">
<label for="d">Describe your Python experience</label><textarea id="d" required></textarea>
<label for="g">Gender</label><select id="g"><option value="">Select…</option><option>Male</option><option>Female</option></select></form>`, 'https://jobs.example.com/apply/42');
  const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42' };
  w.fetch = async () => { throw Error('no network in test'); };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, o), remove: async () => {}, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [tabObj], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(50); for (let i = 0; i < 400 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300); $('scan').click(); await idle();
  ok(w.eval('fillSensitive') === true && $('fillSensitive').checked, 'sensitive filling is on by default');
  $('generate').click(); await idle();
  const cell = w.document.querySelector('#statusCounters .status-jump'); console.log('status:', $('status').textContent.split('\n')[0]);
  ok(!!cell && cell.getAttribute('role') === 'button', 'the Need attention counter is a button when something needs attention');
  const idx = q => w.eval('fields').findIndex(f => f.question.startsWith(q)), cards = $('fields').children;
  $('questionSearch').value = 'zzz'; w.eval('applyQuestionFilter()');
  cell.click(); await wait(20);
  ok(scrolled[0] === cards[idx('Describe your Linux')] && scrolled[0].classList.contains('attention-flash') && !scrolled[0].hidden, 'first click scrolls to and highlights the first question needing attention, clearing the filter');
  ok(/Needs attention 1 of \d+: Describe your Linux/.test($('status').textContent), 'status names the question (' + $('status').textContent + ')');
  w.document.querySelector('#statusCounters .status-jump').click(); await wait(20);
  ok(scrolled[1] === cards[idx('Favourite editor')] && !scrolled[0].classList.contains('attention-flash'), 'second click moves to the next one');
  ok(!scrolled.includes(cards[idx('First name')]), 'answered questions are never targeted');
  // v0.4.75: once the user types the answer and it is filled, the badge goes away.
  const li = idx('Describe your Linux'), card = cards[li];
  ok(!!card.querySelector('.change-marker') && /Needs attention/.test(card.querySelector('.change-marker').textContent), 'card starts with the Needs attention badge');
  const inp = $('answer' + li); inp.value = 'Five years of Linux administration'; inp.dispatchEvent(new w.Event('input', { bubbles: true }));
  $('approve' + li).click(); $('fill').click(); await idle();
  console.log('status:', $('status').textContent.split('\n')[0], '| note:', card.querySelector('.note').textContent);
  ok(/Filled successfully/.test(card.querySelector('.note').textContent) && !card.querySelector('.change-marker') && !card.dataset.change, 'badge removed after the typed answer is filled');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
