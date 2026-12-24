// v0.5.43: a problem report keeps the questions and none of the answers, also where a site shows them outside text boxes (dropdown buttons,
// chosen rows, ARIA states, class names, messages for screen readers), where React copies typed text into the page, and in ApplyPilot's own notes.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { fn, page, scanHtml } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = `<form>
<label for="sal">Expected salary</label><input id="sal" value="3000 USD">
<label for="web">Website</label><input id="web" value="https://"><label for="tel">Phone</label><input id="tel" type="tel" value="+63">
<label for="sr">Seniority</label><input id="sr" role="combobox" readonly value="Select an option">
<label for="ab">About you</label><textarea id="ab">Choose me</textarea>
<label id="l1">Do you need a visa?</label><button type="button" role="combobox" aria-labelledby="l1" aria-expanded="false"><span>Yes, I do</span></button>
<label id="l2">Country</label><button type="button" aria-haspopup="listbox" aria-label="Country, Philippines">Philippines</button>
<label id="l3">Shift</label><button type="button" aria-haspopup="listbox" aria-labelledby="l3">Select a shift</button>
<label id="l4">Stadt</label><div role="combobox" aria-labelledby="l4" tabindex="0"><span class="select__placeholder">Bitte wählen</span></div>
<label>Work setup</label><div class="css-1-control"><div class="css-2-singleValue">Hybrid</div><input role="combobox" aria-label="Work setup"></div>
<label>Skills</label><div class="css-1-control"><div class="css-3-multiValue"><div>Kotlin</div></div><input role="combobox" aria-label="Skills"></div>
<label>Level</label><div class="ant-select"><span class="ant-select-selection-item" title="Fluent">Fluent</span><input role="combobox" aria-label="Level"></div>
<div><label>Team</label><div><button type="button" aria-haspopup="dialog" id="team">Platform crew</button></div></div>
<div><label>Resume</label><div><button type="button" aria-haspopup="dialog">Upload file</button></div></div>
<div role="radiogroup" aria-label="Are you a veteran?"><button type="button" role="radio" aria-checked="true" data-state="checked" id="v1"><span data-state="checked" class="dot"></span></button><label for="v1">I am a veteran</label><button type="button" role="radio" aria-checked="false" data-state="unchecked" id="v2"></button><label for="v2">I am not a veteran</label></div>
<div><p>Are you legally allowed to work?</p><div class="_yesno_1x"><button type="button" class="_opt_y2cw4 _active_y2cw4_58">Yes</button><button type="button" class="_opt_y2cw4">No</button></div></div>
<label class="ant-radio-wrapper ant-radio-wrapper-checked"><span class="ant-radio ant-radio-checked"><input type="radio" name="g" value="f" checked></span><span>Female</span></label><label class="ant-radio-wrapper"><span class="ant-radio"><input type="radio" name="g" value="m"></span><span>Male</span></label>
<select id="ct" aria-label="Where do you live?"><option value="">Select…</option><option selected>Portugal</option><option>Peru</option></select>
<span role="log" aria-live="polite">option Malaysia, selected.</span><div role="status">No file selected</div>
<div class="iti__selected-flag" title="Philippines"></div><div role="tablist"><button type="button" role="tab" aria-selected="true" class="tab active">Application</button></div>
</form>`;
// Chrome-like answers of the panel for its own page copy and its notes.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const w = page(html, 'https://jobs.example.com/apply/1');
  const r = w.eval('(' + fn('snapshotForm') + ')')([], []), out = r.html;
  const d = new JSDOM(out).window.document; d.querySelectorAll('option').forEach((x) => x.remove());
  const text = d.body.innerHTML;
  for (const v of ['3000 USD', 'Choose me', 'Yes, I do', 'Hybrid', 'Kotlin', 'Fluent', 'Platform crew', 'Malaysia']) ok(!text.includes(v), 'answer removed: ' + v);
  ok(!/Country, Philippines|>Philippines</.test(text), 'answer removed: Philippines (button and its name)');
  ok(!/aria-checked="true"|data-state="checked"|class="dot"|\schecked|_active_|(?:radio|wrapper)-checked/.test(text), 'which radio or button was chosen is removed');
  ok(!/<option[^>]*selected/.test(out), 'which row of a list was chosen is removed');
  ok(/id="web" value="https:\/\/"/.test(out) && /id="tel"[^>]*value="\+63"/.test(out) && /value="Select an option"/.test(out), 'what a box holds by itself is kept (https://, +63, a prompt)');
  ok(/Select a shift/.test(out) && /Bitte wählen/.test(out) && /Upload file/.test(out) && /No file selected/.test(out), 'prompts and other buttons are kept, in any language');
  ok(/iti__selected-flag/.test(out) && /aria-selected="true" class="tab active"/.test(out), 'class names that are no choice, and the open tab, are kept');
  ok(['Expected salary', 'Do you need a visa?', 'Country', 'Are you a veteran?', 'I am a veteran', 'I am not a veteran', 'Female', 'Male', 'Portugal'].every((q) => out.includes(q)), 'questions and options are kept');
  const q = (x) => x.fields.map((f) => f.question + '|' + f.type).sort().join('\n');
  const a = await scanHtml(html), b = await scanHtml(out);
  ok(q(a) === q(b), 'a scan of the copy finds the same questions and types (' + b.fields.length + ')' + (q(a) === q(b) ? '' : '\n' + q(a) + '\n---\n' + q(b)));
  const k = w.eval('(' + fn('snapshotForm') + ')')([], ['Platform crew', 'Malaysia']).html; ok(!/Platform crew|Malaysia/.test(k), 'answers the panel knows are removed as well'); w.close();

  // The notes and messages in the report file.
  const src = require('./lib/page').source(), at = src.indexOf('const withoutAnswer ='), clean = new Function(src.slice(at, src.indexOf("$('report').onclick", at)) + '\nreturn withoutAnswer;')();
  const notes = [
    ['Not filled: the site already has "Philip "Pip" Cruz". To replace it with the answer here, tick Approve for filling and fill again.', 'Pip'],
    ['Not filled: the site already has "Male" selected for this question. To replace it with the answer here, tick Approve for filling and fill again.', 'Male'],
    ['The site pre-selected "Peru", but your Profile says "Portugal". Tick Approve for filling to replace it.', 'Peru|Portugal'],
    ['The site filled "Apt 5" here (perhaps read from your resume), but your Profile says "Lot 9". Check it: tick Approve for filling to put the Profile value in.', 'Apt|Lot'],
    ['Will replace the site value "Night shift" when you tick Approve and fill.', 'Night'],
    ['Your Profile says "2 weeks", so today plus 14 days is proposed. Check the date before filling.', '2 weeks'],
    ['AI suggested Male; I think; choose an available option manually.', 'Male|think'],
    ['AI date next spring not recognised; enter as YYYY-MM-DD.', 'spring'],
    ['The draft says 9; the slider goes from 0 to 5. Check the number.', ' 9'],
    ['Matched saved salary (3000 → 3000-4000); review and approve.', '3000'],
    ['Matched saved availability (2 weeks).', '2 weeks'],
    ['12:00:01 1 filled · 2 skipped or need attention\nVeteran?: Clicked yes; verify selection on website · Years: The slider did not take 7; set it on the site', 'yes| 7;'],
  ];
  for (const [n, v] of notes) { const c = clean(n); ok(!new RegExp(v).test(c) && /\[redacted\]/.test(c), 'note without its answer: ' + c.replace(/\n/g, ' ')); }
  for (const n of ['12:00:00 Clicked "Submit application". Waiting for the website to confirm…', 'Matched saved profile exactly', 'Dropdown has no options yet; the site may still be loading them. Fill again in a moment', 'Not attempted; check provider error and retry.']) ok(clean(n) === n, 'other messages stay as they are: ' + n);

  // The whole button in the panel: short answers, an AI note and the finder's report.
  const dom = new JSDOM(fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, ''), { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }), p = dom.window;
  const store = { settings: {}, profile: { info: '', resume: '' }, memory: { facts: {}, knowledge: [] } }, tabObj = { id: 1, url: 'https://jobs.example.com/apply/1' };
  const site = page('<form><label for="s">Expected salary</label><input id="s"><div><label id="t">Team</label><div><button type="button" id="b" aria-haspopup="listbox" aria-labelledby="t">Select</button></div></div><span role="log" aria-live="polite"></span></form>', tabObj.url);
  p.chrome = { storage: { local: { get: async (x) => { const o = {}; for (const y of [].concat(x || Object.keys(store))) if (y in store) o[y] = store[y]; return o; }, set: async (o) => Object.assign(store, o), remove: async () => {}, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } }, permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [tabObj], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  let blob = null; p.URL.createObjectURL = (x) => { blob = x; return 'blob:x'; }; p.URL.revokeObjectURL = () => {}; p.HTMLAnchorElement.prototype.click = () => {};
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'panel.js']) { const s = p.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); p.document.body.append(s); }
  await wait(300); p.document.getElementById('scan').click(); await wait(500);
  p.eval(`(() => { const s = fields.findIndex((f) => /salary/.test(f.question)), t = fields.findIndex((f) => /Team/.test(f.question)); const e = { value: '3000 USD', note: 'Your resume lists 7 years at Initech' }; answers[s] = normalizeAnswer({ id: 's', ...e }, fields[s]); answers[s].aiNote = true; answers[t] = { value: 'Core', note: 'AI suggested Core; choose an available option manually.' }; render(); })()`);
  site.document.getElementById('b').textContent = 'Core'; site.document.querySelector('[role=log]').textContent = 'Core is now the team'; site.document.getElementById('s').value = '3000 USD';
  p.document.getElementById('report').click(); await wait(500);
  const json = blob ? await new Promise((res) => { const fr = new p.FileReader(); fr.onload = () => res(fr.result); fr.readAsText(blob); }) : '';
  ok(json && !/3000 USD|Core|Initech/.test(json), 'the report file holds no answer and no note of the AI ' + (json.match(/.{40}(?:3000 USD|Core|Initech).{20}/) || [''])[0]);
  ok(/note written by the AI/.test(json) && /AI suggested \[redacted\]/.test(json) && /Expected salary/.test(json), 'it says that there was a note, and keeps the questions');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
