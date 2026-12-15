// v0.4.79: a checkbox list that already has ticks on the site (or was just filled) can be changed from its card:
// change the ticks, tick Approve for filling, fill. Before, the ticks could be changed after a fill but
// Approve answered "This field already has this value on the site".
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const box = (q, n, v, on) => `<label class="checkbox" for="cb-${q}-${n}"><input type="checkbox" id="cb-${q}-${n}" name="resumator-checkbox-${q}-${n}" value="${v}"${on ? ' checked' : ''}>${v}</label>`;
const FORM = `<main><form><div class="job-form-fields">
<div class="form-group"><label for="fn" class="control-label">First Name<i class="asterisk">*</i></label><input type="text" id="fn"></div>
<div class="form-group"><label for="q1" class="control-label">Which programming languages do you have professional experience with? (Select all that apply):<i class="asterisk">*</i></label><input type="hidden" id="q1">${box(1, 1, 'None')}${box(1, 2, 'Python', true)}${box(1, 3, 'R')}${box(1, 4, 'Java')}${box(1, 5, 'Bash')}</div>
<div class="form-group"><label for="q2" class="control-label">Which frameworks have you worked with? (Select all that apply):<i class="asterisk">*</i></label><input type="hidden" id="q2">${box(2, 1, 'spaCy')}${box(2, 2, 'Pytorch')}${box(2, 3, 'None')}</div>
</div><a href="#" class="btn">Submit Application</a></form></main>`;
(async () => {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  const store = { jd: 'Some JD', settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: 'Full name: Albert', resume: '' }, memory: { facts: {}, knowledge: [] } };
  const site = page(FORM, 'https://jobs.example.com/apply/42'); const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42' };
  w.fetch = async (url, opt) => { const fs2 = JSON.parse(JSON.parse(opt.body).messages[1].content).fields; return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fs2.map(f => ({ id: f.id, value: f.type === 'checkbox-group' ? '["1"]' : 'Albert', note: 'n/a' }))) } }] }) }; };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, o), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [{ ...tabObj }], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 600 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300);
  const idx = re => [...$('fields').children].findIndex(c => re.test(c.querySelector('strong').textContent));
  const card = i => $('answer' + i).closest('.field'), note = i => card(i).querySelector('.note').textContent;
  const ticks = i => [...card(i).querySelectorAll('.checkbox-choices input')];
  const tick = (i, n) => { const c = ticks(i)[n]; c.checked = !c.checked; c.onchange(); };
  const approve = i => { const c = $('approve' + i); c.checked = true; c.onchange(); return c.checked; };
  const siteTicks = q => [...site.document.querySelectorAll('input[id^="cb-' + q + '-"]')].filter(c => c.checked).map(c => c.value).join();

  $('scan').click(); await idle();
  const g1 = idx(/^Which programming languages/), g2 = idx(/^Which frameworks/);
  ok(g1 >= 0 && g2 >= 0, 'both checkbox lists are cards');
  ok(ticks(g1).every(c => !c.disabled) && ticks(g1).map(c => c.checked).join() === 'false,true,false,false,false', 'a list with ticks on the site shows them and can be edited');
  ok(!approve(g1) && /already has this value/.test($('status').textContent), 'Approve without a change is still refused');
  tick(g1, 3);
  ok(/Will replace the site value "Python"/.test(note(g1)), 'note names the ticked options, not their numbers: ' + note(g1));
  ok(approve(g1), 'after changing the ticks, Approve for filling stays ticked');
  $('fill').click(); await idle();
  console.log('status:', $('status').textContent.replace(/\n/g, ' | ').slice(0, 200));
  ok(siteTicks(1) === 'Python,Java', 'site list changed to Python + Java (' + siteTicks(1) + ')');
  ok(siteTicks(2) === '', 'the other list was not touched');

  // Change the just-filled answer again (the reported case).
  ok(ticks(g1).every(c => !c.disabled) && !$('approve' + g1).disabled, 'the filled card stays editable');
  tick(g1, 1); tick(g1, 4);
  ok(approve(g1), 'Approve accepted for the changed, already filled list');
  $('fill').click(); await idle();
  ok(siteTicks(1) === 'Java,Bash', 'site list changed again to Java + Bash (' + siteTicks(1) + ')');

  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
