// v0.4.85 (careers-page.com report): a hidden file input shown through a read-only "Select the attachment" box is scanned and named from that box's label;
// a button with role=checkbox is scanned (its DOM type is "button") and named from the text beside it.
const { fn, page, scanHtml } = require('./lib/page'); const fs = require('fs'); const path = require('path');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
(async () => {
  const fx = fs.readFileSync(path.join(__dirname, 'fixtures/careers-page-m365/form.html'), 'utf8');
  const r = await scanHtml(fx, 'https://x.careers-page.com/jobs/1/apply'); const q = r.fields.map(f => f.question + ':' + f.type);
  const res = r.fields.find(f => f.type === 'file'), cb = r.fields.find(f => f.type === 'checkbox');
  ok(res && /^Resume\s*\*$/.test(res.question) && res.required, 'hidden resume input inside a shadow root is scanned as "Resume*": ' + q.join(' | '));
  ok(cb && /^I agree to the terms and conditions/.test(cb.question), 'role=checkbox button is scanned and named from the text beside it: ' + (cb && cb.question));
  ok(r.fields.length === 6, 'six fields in total (' + r.fields.length + ')');
  const html = `<form><div><label for="n">Name</label><input id="n"></div>
   <div class="att"><input type="file" style="display:none" accept=".pdf"><div><label for="shown">CV<span>*</span></label><div><input id="shown" readonly tabindex="-1" placeholder="Select the attachment"><div role="button" tabindex="0">Browse</div></div></div></div>
   <div><div><button type="button" role="checkbox" aria-checked="false" value="on" id="c"></button><input type="checkbox" aria-hidden="true" tabindex="-1" style="position:absolute;opacity:0"><span>Send me job alerts</span></div></div></form>`;
  const w = page(html); const d = w.document; const c = d.getElementById('c');
  c.addEventListener('click', () => c.setAttribute('aria-checked', c.getAttribute('aria-checked') === 'true' ? 'false' : 'true'));
  const s = (await w.eval('(' + fn('scanPage') + ')')()).fields;
  ok(s.map(f => f.question.replace(/\s+/g, '') + ':' + f.type).join() === 'Name:text,CV*:file,Sendmejobalerts:checkbox', 'plain page: ' + s.map(f => f.question + ':' + f.type).join(' | '));
  const g = s[2]; const out = await w.eval('(' + fn('fillPage') + ')')([{ id: g.id, value: 'true', type: 'checkbox', i: 2, question: g.question, options: g.options, manual: false, recoverable: true }], w.location.href);
  ok(/^Filled/.test(out[0]) && c.getAttribute('aria-checked') === 'true', 'role=checkbox button is ticked: ' + JSON.stringify(out[0]));
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
