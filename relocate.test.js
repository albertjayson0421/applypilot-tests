// A field redrawn by the site between scan and fill (e.g. Greenhouse redraws Education after a resume upload) is found again,
// even when its dropdown listed no options at scan time and lists them now (v0.4.55).
const { fn, page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const opts = '<option value="">Select…</option><option>Bachelor\'s Degree</option><option>Master\'s Degree</option>';
const html = (n = 1) => `<form>${Array.from({ length: n }, (_, i) => `<div class="edu"><label for="deg${i}">Degree</label><select id="deg${i}"><option value="">Select…</option></select></div>`).join('')}<label for="x">Website</label><input id="x"></form>`;
const run = async (n, pick = 0) => {
  const w = page(html(n), 'https://job-boards.greenhouse.io/x/jobs/1'); const d = w.document;
  w.eval('window.__scan=(' + fn('scanPage') + ');window.__fill=(' + fn('fillPage') + ');');
  const r = await w.__scan(); const f = r.fields.filter(x => x.question.startsWith('Degree'))[pick];
  // The site redraws the section: new elements (scan markers gone), options now loaded.
  d.querySelectorAll('.edu').forEach((e, i) => { e.innerHTML = `<label for="deg${i}">Degree</label><select id="deg${i}">${opts}</select>`; });
  const res = await w.__fill([{ id: f.id, value: "Bachelor's Degree", type: f.type, i: 0, question: f.question, options: f.options, manual: false, recoverable: true }], w.location.href);
  return { res: res[0], value: d.getElementById('deg0').value, values: [...d.querySelectorAll('select')].map(x => x.value), question: f.question, scanned: f.options.length };
};
(async () => {
  let a = await run(1);
  ok(a.scanned === 0 && a.res === 'Filled' && a.value === "Bachelor's Degree", 'redrawn dropdown with newly loaded options is found and filled (' + a.res + ')');
  // v0.4.87: same-named fields are numbered, so each one is found again by its own name and never by guessing.
  a = await run(2, 1);
  ok(a.question === 'Degree (2 of 2)' && a.res === 'Filled' && a.values[0] === '' && a.values[1] === "Bachelor's Degree", 'the second of two same-named fields is refilled in its own place (' + a.question + ': ' + a.res + ' ' + JSON.stringify(a.values) + ')');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
