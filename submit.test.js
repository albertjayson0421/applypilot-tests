// v0.4.68: "Submit application" clicks the site's submit button only after the user presses it and confirms. Nothing else ever submits.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
const together = require('./lib/cases');
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const form = buttons => `<a role="button" href="#">Apply with LinkedIn</a><form><label for="a">First name</label><input id="a" required>${buttons}</form>`;
async function panel(FORM, answer) {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {};
  const asked = []; w.confirm = m => { asked.push(m); return answer; };
  const store = { settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: 'First name: Jane', resume: '' }, memory: { facts: {}, knowledge: [] } };
  const site = page(FORM, 'https://jobs.example.com/apply/42'); const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42' };
  const clicks = []; site.document.addEventListener('click', e => { const b = e.target.closest('button,[role=button],input[type=submit],a'); if (b) { clicks.push((b.textContent || b.value).trim()); e.preventDefault(); } });
  site.document.addEventListener('submit', e => e.preventDefault());
  w.fetch = async (url, opt) => { const fs2 = JSON.parse(JSON.parse(opt.body).messages[1].content).fields; return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fs2.map(f => ({ id: f.id, value: 'x' }))) } }] }) }; };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, o), remove: async () => {}, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [tabObj], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 600 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300);
  return { $, idle, clicks, asked, st: () => $('status').textContent };
}
(async () => {
  const one = form('<button type="button">Cancel</button><button type="submit">Submit application</button>');
  const bad = await together([
    async (ok, log) => {
      let p = await panel(one, true);
      p.$('submitapp').click(); await p.idle();
      ok(/Scan form first/.test(p.st()) && !p.clicks.length && !p.asked.length, 'without a scan nothing is asked or clicked');
      p.$('scan').click(); await p.idle(); p.$('generatefill').click(); await p.idle();
      ok(!p.clicks.length, 'Generate & Fill never clicks the submit button');
      p.$('submitapp').click(); await p.idle();
      ok(p.asked.length === 1 && /"Submit application"/.test(p.asked[0]) && /cannot be undone/.test(p.asked[0]), 'asks for confirmation and names the button');
      ok(JSON.stringify(p.clicks) === '["Submit application"]', 'confirmed: the submit button is clicked once (' + JSON.stringify(p.clicks) + ')');
      ok(/^Clicked "Submit application"/.test(p.st()) && !/submitted successfully/i.test(p.st()), 'status reports the click without claiming success: ' + p.st());
    },
    async (ok, log) => {
      let p = await panel(one, false); p.$('scan').click(); await p.idle(); p.$('submitapp').click(); await p.idle();
      ok(!p.asked.length && !p.clicks.length && /Submit blocked/.test(p.st()) && /First name/.test(p.st()), 'empty required field: blocked without a dialog, field named: ' + p.st().replace(/\n/g, ' | '));
      ok(!p.$('submitanyway').hidden, 'Submit anyway is offered after a block');
      p.$('submitanyway').click(); await p.idle();
      ok(p.asked.length === 1 && /SUBMIT ANYWAY/.test(p.asked[0]) && /First name/.test(p.asked[0]), 'Submit anyway still asks, with the incomplete fields listed');
      ok(!p.clicks.length && /cancelled/i.test(p.st()), 'cancelled: nothing is clicked');
    },
    async (ok, log) => {
      let p = await panel(one, true); p.$('scan').click(); await p.idle(); p.$('submitapp').click(); await p.idle(); p.$('submitanyway').click(); await p.idle();
      ok(JSON.stringify(p.clicks) === '["Submit application"]', 'Submit anyway + confirm clicks once');
    },
    async (ok, log) => {
      let p = await panel(form('<button type="submit" aria-disabled="true">Apply</button>'), true); p.$('scan').click(); await p.idle(); p.$('submitapp').click(); await p.idle();
      ok(!p.clicks.length && !p.asked.length && /disabled/.test(p.st()), 'disabled site button: not clicked');
    },
    async (ok, log) => {
      let p = await panel(form('<button type="submit">Next</button>'), true); p.$('scan').click(); await p.idle(); p.$('submitapp').click(); await p.idle();
      ok(!p.clicks.length && /multi-step/.test(p.st()), 'Next/Continue step is not treated as submit');
    },
    async (ok, log) => {
      let p = await panel(form('<button type="button">Apply</button><button type="button">Send application</button>'), true); p.$('scan').click(); await p.idle(); p.$('submitapp').click(); await p.idle();
      ok(!p.clicks.length && /More than one/.test(p.st()), 'two possible submit buttons: nothing is clicked');
    },
    // v0.4.80: a link used as a button (JazzHR: <a href="#" class="btn">Submit Application</a>).
    async (ok, log) => {
      const linkClicks = p => p.clicks;
      let p = await panel(form('<input id="b" value="x"><div><a href="#" id="resumator-submit-resume" class="btn">Submit Application</a></div>').replace('required', 'value="Jane"'), true); p.$('scan').click(); await p.idle(); p.$('submitapp').click(); await p.idle();
      ok(p.asked.length === 1 && /"Submit Application"/.test(p.asked[0]) && JSON.stringify(linkClicks(p)) === '["Submit Application"]', 'link button with href="#" is found and clicked once: ' + p.st().replace(/\n/g, ' | '));
    },
    async (ok, log) => {
      let p = await panel(form('<a href="/jobs/42/apply">Apply now</a>').replace('required', 'value="Jane"'), true); p.$('scan').click(); await p.idle(); p.$('submitapp').click(); await p.idle();
      ok(!p.clicks.length && !p.asked.length && /No submit button found/.test(p.st()), 'a link that navigates to another page is not a submit button');
    },
    async (ok, log) => {
      let p = await panel(form('<a href="#" class="btn disabled">Submit Application</a>').replace('required', 'value="Jane"'), true); p.$('scan').click(); await p.idle(); p.$('submitapp').click(); await p.idle();
      ok(!p.clicks.length && !p.asked.length && /disabled/.test(p.st()), 'disabled link button: not clicked');
    },
    async (ok, log) => {
      let p = await panel(form('<a href="#">Apply</a><button type="submit">Submit application</button>').replace('required', 'value="Jane"'), true); p.$('scan').click(); await p.idle(); p.$('submitapp').click(); await p.idle();
      ok(JSON.stringify(p.clicks) === '["Submit application"]', 'a real submit button wins over a link button: ' + JSON.stringify(p.clicks));
    },
  ]);
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
