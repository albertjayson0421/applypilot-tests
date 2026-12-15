// v0.4.73: text inside an icon (<svg><desc>…</desc></svg>) is not a field label. Workable upload fields were named "SVGs not supported by this browser."
const { scanHtml } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const up = (name, id, req) => `<div><div><span><span id="${id}_label"><strong>${name}</strong></span><span><svg><desc aria-hidden="true"><p>SVGs not supported by this browser.</p></desc><use></use></svg></span></span>
<div data-role="dropzone"><label for="${id}"><svg><desc aria-hidden="true"><p>SVGs not supported by this browser.</p></desc></svg></label>
<div><label tabindex="0" role="button" for="${id}" id="d_${id}">Choose file</label> <span>or drag and drop here</span></div>
<input id="${id}" type="file" aria-labelledby="${id}_label d_${id}" ${req ? 'required' : ''}></div></div></div>`;
(async () => {
  const r = await scanHtml(`<form>${up('Photo', 'f1')}${up('Resume', 'f2', true)}<label for="n">First name</label><input id="n"></form>`);
  const fields = r.fields || r; const q = fields.map(f => f.question);
  console.log(JSON.stringify(q));
  ok(!q.some(x => /SVG/i.test(x)), 'icon fallback text is never used as a question');
  ok(q.includes('Photo') && q.includes('Resume'), 'upload fields keep their real names');
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
