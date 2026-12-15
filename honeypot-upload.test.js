// Honeypot fields are never scanned; hidden file inputs inside visible upload widgets are (TensorPass markup, v0.4.48).
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(require('./ext'), 'panel.js'), 'utf8');
const start = src.indexOf('async function scanPage(');
const end = src.indexOf('async function fillPage(');
let bad = 0;
const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };

const html = `<form>
<div class="field"><label for="fn">First name</label><input id="fn" name="firstName"></div>
<div class="field"><span id="resume-label" class="label">Resume</span><div class="zone"><button type="button" aria-label="Resume: Choose a file">Choose a file</button><span>or drop it here</span><input class="hiddenInput" type="file" accept=".pdf" tabindex="-1" aria-hidden="true"></div></div>
<div class="trap" aria-hidden="true"><label for="application-website">Leave this empty</label><input id="application-website" tabindex="-1" autocomplete="off" name="website" value=""></div>
<div class="field"><label for="mn">Middle name (leave blank if none)</label><input id="mn" name="middleName"></div>
<div class="field"><label for="hp">Company</label><input id="hp" name="hp_company"></div>
<div class="field"><label for="dnf">Do not fill this field</label><input id="dnf" name="extra"></div>
<div aria-hidden="true"><label for="modal-bg">Portfolio URL</label><input id="modal-bg" name="portfolio"></div>
<div hidden><span>CV</span><div class="zone2"><input type="file" aria-hidden="true" tabindex="-1" id="tpl"></div></div>
</form>`;
const dom = new JSDOM(html, { url: 'https://tensorpass.app/careers/ai-engineer/apply', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window;
Object.defineProperty(w.HTMLElement.prototype, 'innerText', { get() { return this.textContent; }, configurable: true });
w.Element.prototype.getClientRects = function () { return this.isConnected && !this.closest('[hidden]') ? [{ width: 10, height: 10 }] : []; };
const scan = w.eval('(' + require('./lib/page').fn('scanPage') + ')');
scan().then(r => {
  const q = r.fields.map(f => f.question);
  console.log(r.fields.map(f => [f.question, f.type]));
  const resume = r.fields.find(f => f.type === 'file');
  ok(resume && resume.question === 'Resume', 'aria-hidden file input in visible upload widget detected as "Resume"');
  ok(!q.some(x => /leave this empty/i.test(x)), 'honeypot "Leave this empty" (aria-hidden trap) skipped');
  ok(q.includes('Middle name (leave blank if none)'), '"leave blank if none" field kept');
  ok(!r.fields.some(f => f.question === 'Company'), 'trap-like name (hp_company) skipped');
  ok(!q.includes('Do not fill this field'), 'instruction-only label skipped');
  ok(q.includes('Portfolio URL'), 'field in aria-hidden container without tabindex=-1 kept (e.g. behind a modal)');
  ok(r.fields.filter(f => f.type === 'file').length === 1, 'hidden file input in hidden template ignored');
  ok(q.includes('First name'), 'normal field kept');
  process.exit(bad ? 1 : 0);
}).catch(e => { console.error('ERR', e); process.exit(2); });
