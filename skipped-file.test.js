// v0.4.74: an upload / resume-import card skipped because the site already has the file is not a problem and must not block Submit.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const FORM = `<main><form><div><button type="button" aria-haspopup="true" id="imp"><span>Import resume from</span></button></div>
<label for="a">City</label><input id="a" required value="Porac">
<div><span id="r_label">Resume</span><div data-role="dropzone" id="zone"><section id="shown"></section>
<div><label tabindex="0" role="button" for="rf" id="rd">Choose file</label> <span>or drag and drop here</span></div><input type="file" id="rf" aria-labelledby="r_label rd" accept=".pdf"></div></div>
<button type="submit">Submit application</button></form></main>`;
async function panel(FORMHTML, onSubmit) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  const store = { jd: 'Some JD', settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: 'City: Porac', resume: '' }, memory: { facts: {}, knowledge: [] }, resumeAttachment: { name: 'CV.pdf', size: 4, type: 'application/pdf', base64: 'JVBERg==' } };
  const site = page(FORMHTML, 'https://jobs.example.com/apply/42'); const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42' };
  let clicks = 0; site.document.addEventListener('click', e => { if (e.target.closest('button[type=submit]')) { clicks++; e.preventDefault(); onSubmit && onSubmit(site); } });
  site.document.addEventListener('submit', e => e.preventDefault());
  w.fetch = async (url, opt) => { const fs2 = JSON.parse(JSON.parse(opt.body).messages[1].content).fields; return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fs2.map(f => ({ id: f.id, value: f.options?.length ? 'YES' : 'x' }))) } }] }) }; };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, o), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [{ ...tabObj }], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 600 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300);
  const move = u => { site.history.pushState({}, '', u); tabObj.url = site.location.href; };
  return { w, site, d: site.document, $, idle, move, store, clicks: () => clicks, st: () => $('status').textContent };
}
(async () => {
  const p = await panel(FORM); p.$('scan').click(); await p.idle();
  const idx = re => [...p.$('fields').children].findIndex(c => re.test(c.querySelector('strong').textContent));
  const ii = idx(/^Resume import/); ok(ii >= 0, 'import card found');
  // The site now shows an attached resume (as after its own import), but the panel still holds the old scan.
  p.d.getElementById('shown').innerHTML = '<div data-id="filename"><span>Senior Engineer.pdf</span></div><div role="menu"><button type="button" aria-label="delete Senior Engineer.pdf"></button></div>'; p.d.getElementById('rd').textContent = 'Replace file';
  p.$('approve' + ii).click(); p.$('fill').click(); await p.idle();
  console.log('status:', p.st().replace(/\n/g, ' | '));
  const card = p.$('answer' + ii).closest('.field');
  ok(/Skipped existing file/.test(p.st()), 'fill reports the skipped file');
  ok(card.dataset.problem !== '1' && /already attached/.test(card.querySelector('.note').textContent) && !p.$('approve' + ii).checked, 'the card is not marked as a problem: ' + card.querySelector('.note').textContent);
  p.$('submitapp').click(); await p.idle();
  console.log('status:', p.st().replace(/\n/g, ' | ').slice(0, 200));
  ok(!/Resume import/.test(p.st()) && !/Submit blocked/.test(p.st()) && p.clicks() === 1, 'Submit is not blocked by the skipped import card');
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
