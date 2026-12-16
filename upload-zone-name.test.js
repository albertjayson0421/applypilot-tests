// v0.4.110: an upload with no label is named by the text of its own drop zone ("Upload your resume or drag and drop it here", Zoho Recruit),
// and a second resume upload on the page is still filled after the first one got the file.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext'); const { page, scanHtml } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
// Structure of the Zoho Recruit application form (report 2026-12-16).
const zone = (name, msg, list = '') => `<lyte-fileupload lt-prop-name="${name}"> <input class="fileuploadInput" id="" type="file" name="${name}" accept="application/pdf,pdf" style="display: none;"> <div tabindex="0" class="fileUploadWrapper singleFileUpload"> <lyte-yield> <lyte-file-select-area aria-hidden="true"> <lyte-file-message class="lyteFileUpdMsgWrap"> <span class="lyteFileUpdMsg">${msg}</span> </lyte-file-message> </lyte-file-select-area> <div class="lyteFileUpdList">${list}</div> </lyte-yield> </div> </lyte-fileupload>`;
const FORM = `<portal-easy-resume-component> <div class="crc-easyresume-apply-wrapper crc-form-row"> <h2 class="cw-section-title">Autofill Application</h2> <p class="crc-content-text"> Upload resumes/CVs in seconds with the autofill option. </p> <div class="crc-easyresume-apply-innerwrapper"> <div class="crc-easyresume-upload-wrapper"> <rec-file-upload-component id="rec-easyresume"> <div class="cxElementValue crc-other-upload"> ${zone('rec-easyresume_file', '<a>Upload your resume</a> or drag and drop it here<p class="cw-apply-note">Only .doc, .docx, .pdf, .odt, .rtf</p><p class="cw-apply-note">(Optional)</p>')} </div> </rec-file-upload-component> </div> <div class="crc-easyresume-apply-button"> <p>Please sign in to apply with Acme</p> <input type="button" class="cw-btn-primary" value="Easy Apply"> </div> </div> </div> </portal-easy-resume-component>
<form> <div class="crc-form-row"> <label class="crm-from-label"> <span>Last Name</span> </label> <div class="crc-form-field"> <input type="text" name="rec-form_1" value="Doe"> </div> </div>
<div class="crc-form-row"> <label class="crm-from-label"> Photo </label> <rec-file-upload-component> <div class="cxElementValue crc-other-upload"> ${zone('rec-form_2_file', 'Browse').replace('application/pdf,pdf', 'image/png,png')} </div> </rec-file-upload-component> </div>
<div class="crc-form-row"> <label class="crm-from-label"> Resume </label> <rec-file-upload-component> <div class="cxElementValue crc-other-upload"> ${zone('rec-form_3_file', 'Browse')} </div> </rec-file-upload-component> </div>
<button type="submit">Next</button> </form>`;
async function panel() {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  const store = { jd: 'Some JD', settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k', consent: true }, profile: { info: 'Last name: Doe', resume: '' }, memory: { facts: {}, knowledge: [] }, resumeAttachment: { name: 'My CV.pdf', size: 4, type: 'application/pdf', base64: 'JVBERg==' } };
  const site = page(FORM, 'https://jobs.example.com/apply/42'); const tabObj = { id: 1, url: 'https://jobs.example.com/apply/42' };
  site.DataTransfer = class { constructor() { const list = []; this.files = list; this.items = { add: f => list.push(f) }; } };
  Object.defineProperty(site.HTMLInputElement.prototype, 'files', { get() { return this._files || []; }, set(v) { this._files = v; }, configurable: true });
  // Like the site: the chosen file's name is listed inside that upload only.
  site.document.addEventListener('change', e => { if (e.target.type === 'file') e.target.parentElement.querySelector('.lyteFileUpdList').innerHTML = '<span class="lyteFileUpdListFile"><p>' + e.target.files[0].name + '</p><lyte-file-close role="button" aria-label="Remove attached file : ' + e.target.files[0].name + '" tabindex="0"></lyte-file-close></span>'; });
  // Like the site: a click anywhere in the drop zone opens the file dialog of its hidden input.
  const seen = { pickers: 0 };
  for (const z of site.document.querySelectorAll('.fileUploadWrapper')) z.addEventListener('click', () => z.previousElementSibling.click());
  site.document.addEventListener('click', e => { if (e.target.type === 'file' && !e.defaultPrevented) seen.pickers++; });
  site.document.addEventListener('submit', e => e.preventDefault());
  w.fetch = async (url, opt) => { const fs2 = JSON.parse(JSON.parse(opt.body).messages[1].content).fields; return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fs2.map(f => ({ id: f.id, value: 'x' }))) } }] }) }; };
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, o), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => true, request: async () => true }, tabs: { query: async () => [{ ...tabObj }], create: async () => {} },
    scripting: { executeScript: async ({ func, args = [] }) => [{ frameId: 0, result: await site.eval('(' + func.toString() + ')')(...args) }] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const f of ['memory.js', 'joblinks.js', 'search.js', 'tailor.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, f), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id); const idle = async () => { await wait(80); for (let i = 0; i < 600 && !$('spinner').hidden; i++) await wait(50); };
  await wait(300);
  const idx = re => [...$('fields').children].findIndex(c => re.test(c.querySelector('strong').textContent));
  const note = i => $('answer' + i).closest('.field').querySelector('.note').textContent;
  return { w, site, d: site.document, $, idle, idx, note, seen, st: () => $('status').textContent };
}
(async () => {
  const r = await scanHtml(FORM, 'https://jobs.example.com/apply/42');
  const names = r.fields.filter(f => f.type === 'file').map(f => f.question);
  console.log(names);
  ok(/^Upload your resume or drag and drop it here/.test(names[0]) && !/rec-easyresume/.test(names.join()), 'the unlabelled upload is named by its drop zone text: ' + names[0]);
  ok(names[1] === 'Photo' && names[2] === 'Resume', 'labelled uploads keep their labels');

  const p = await panel(); p.$('scan').click(); await p.idle();
  const top = p.idx(/^Upload your resume/), res = p.idx(/^Resume \(/), photo = p.idx(/^Photo/);
  ok(top >= 0 && res >= 0 && /ready to attach/i.test(p.note(top)), 'the drop zone card is a resume card: ' + (top >= 0 ? p.note(top) : 'missing'));
  for (const i of [top, res]) if (!p.$('approve' + i).checked) p.$('approve' + i).click();
  p.$('fill').click(); await p.idle();
  console.log('status:', p.st().replace(/\n/g, ' | '));
  const files = [...p.d.querySelectorAll('input[type=file]')].map(x => x.files[0]?.name || '');
  ok(files[0] === 'My CV.pdf' && p.note(top) === 'Filled successfully', 'the top resume box gets the file: ' + p.note(top));
  ok(files[2] === 'My CV.pdf' && p.note(res) === 'Filled successfully', 'the Resume upload below gets it too, not only the first one: ' + JSON.stringify(files));
  ok(files[1] === '', 'the Photo upload is left alone');
  ok(p.seen.pickers === 0, 'no computer file dialog is opened: ' + p.seen.pickers);
  // A second fill does not attach again.
  let changes = 0; p.d.addEventListener('change', e => { if (e.target.type === 'file') changes++; });
  for (const i of [top, res]) if (!p.$('approve' + i).disabled && !p.$('approve' + i).checked) p.$('approve' + i).click();
  p.$('fill').click(); await p.idle();
  ok(changes === 0, 'filling again does not attach the files a second time: ' + changes);
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
