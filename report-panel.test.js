// Report problem button in the real panel (jsdom): file content, redaction of profile/keys/answers, no AI calls.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const dom = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }); const w = dom.window;
const store = { settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'sk-or-v1-SECRETKEY123', consent: true },
  searchConfig: { key: 'tvly-SEARCHKEY456', consent: true },
  profile: { info: 'Full name: Jane Q Doe\nEmail: jane.doe@example.com\nPhone: +63 950 618 6342\nRemote: Yes\nCountry: Philippines', resume: 'Senior engineer' },
  memory: { facts: { 'linkedin url': 'https://linkedin.com/in/janeqdoe' }, knowledge: [] },
  resumeAttachment: { name: 'Jane_Doe_CV.pdf', size: 10, type: 'application/pdf', base64: 'AA==' } };
const site = page(`<h1>Apply · Hi Jane</h1><form><label for="fn">Full name</label><input id="fn">
<label for="ph">Phone</label><input id="ph" type="tel"><fieldset><legend>Remote?</legend><label><input type="radio" name="r">Yes</label><label><input type="radio" name="r">No</label></fieldset>
<span class="file">Jane_Doe_CV.pdf</span></form>`, 'https://jobs.example.com/apply/42');
site.document.getElementById('fn').value = 'Jane Q Doe'; site.document.getElementById('ph').value = '950 618 6342';
const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42' };
let fetches = 0; w.fetch = async () => { fetches++; throw Error('no network in test'); };
w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, o), remove: async () => {}, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
  permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [tabObj], create: async () => {} },
  scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] },
  runtime: { getManifest: () => ({ version: '9.9.9' }) } };
let blob = null, fileName = '';
w.URL.createObjectURL = b => { blob = b; return 'blob:x'; }; w.URL.revokeObjectURL = () => {};
w.HTMLAnchorElement.prototype.click = function () { fileName = this.download; };
for (const f of ['memory.js', 'joblinks.js', 'search.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
const text = b => new Promise(r => { const fr = new w.FileReader(); fr.onload = () => r(fr.result); fr.readAsText(b); });
(async () => {
  await new Promise(r => setTimeout(r, 300));
  w.document.getElementById('scan').click(); await new Promise(r => setTimeout(r, 400));
  const scanned = w.eval('fields.length'); ok(scanned === 3, 'scan found 3 fields (' + scanned + ')');
  w.eval("answers[2]={value:'Yes'};"); // short answers are not redacted, so the "Yes" option stays readable
  w.document.getElementById('report').click(); await new Promise(r => setTimeout(r, 400));
  ok(!!blob && /^applypilot-report-jobs\.example\.com-\d{4}-\d\d-\d\d-/.test(fileName), 'report downloaded as ' + fileName);
  const json = blob ? await text(blob) : '{}'; const rep = JSON.parse(json);
  console.log('status:', w.document.getElementById('status').textContent);
  ok(rep.version === '9.9.9' && rep.scan.count === 3 && rep.cards.length === 3, 'version, scan and card states included');
  ok(rep.snapshot && /<form/.test(rep.snapshot.html), 'form copy included');
  ok(!/SECRETKEY|SEARCHKEY|sk-or-v1|tvly-/.test(json), 'API keys absent');
  ok(!/Jane|jane|Doe|janeqdoe|950|6342|618 6342/.test(json.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, 'ID').replace(/\d{4}-\d\d-\d\d[-T]\d\d[-:]\d\d[-:]\d\d(?:\.\d+)?/g, 'TIME')), 'profile name, email, phone, LinkedIn and resume file name absent');
  ok(/>Yes</.test(json), 'non-identifying profile values not redacted ("Yes" option kept)');
  ok(!json.includes('existingValue'), 'existing field values not exported');
  ok(rep.statusLog.some(s => /fields detected/.test(s)), 'recent status messages included');
  ok(fetches === 0, 'no AI or network calls');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
