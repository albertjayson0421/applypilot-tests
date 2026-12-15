// v0.4.87: forms that repeat the same fields (UKG/UltiPro résumé import, Zoho Recruit experience rows).
// - an upload box the site has hidden together with its own label is not offered again (re-uploading restarts the site's import);
// - same-named fields get the name of their block, else of what describes them, else a number, and are found again after a redraw;
// - a label reached twice through a duplicated id is not doubled; sign-in tokens never reach a problem report.
const { fn, page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const row = i => `<div role="form" aria-label="Work Experience ${i + 1}"><label id="lt${i}">Job Title</label><input type="text" aria-labelledby="lt${i}">
 <label id="ll${i}">Location</label><input type="text" class="loc" aria-labelledby="ll${i}">
 <div role="group"><label for="fm${i}">Month</label><select id="fm${i}" aria-label="From month"><option value="">Choose...</option><option value="1">Jan</option></select></div>
 <div role="group"><label>Month</label><select aria-label="To month"><option value="">Choose...</option><option value="1">Jan</option></select></div></div>`;
const skill = (i, n) => `<div class="item"><strong id="Skill${i}">${n}</strong><p>Skill level</p><select class="lvl" aria-label="Skill level" aria-describedby="Skill${i}"><option value="a">Novice</option><option value="b">Expert</option></select></div>`;
const html = `<div id="uploader" style="display: none;"><form><input type="file" name="file" class="hidden" id="up1"><label for="up1" role="button">Upload Resume</label></form></div>
<form><label for="FirstName">First Name</label><input type="text" id="FirstName">${row(0)}${row(1)}${row(2)}${skill(0, 'C#')}${skill(1, 'Python')}
<div class="pair"><span class="label">Work Duration</span><div><input type="text" class="d" aria-label="Work Duration"><input type="text" class="d" aria-label="Work Duration"></div></div>
<div><input type="file" id="up2" style="display:none"><label for="up2" role="button">Upload a file</label></div></form>
<div style="display: none;"><label for="FirstName">First Name</label><input type="text" id="FirstName" readonly></div>
<iframe src="/rp?id_token=eyJhbGciOiJSUzI1NiJ9.eyJlbWFpbCI6ImphbmVAZXhhbXBsZS5jb20ifQ.c2lnbmF0dXJlc2lnbmF0dXJl&amp;lang=en"></iframe>`;
(async () => {
  const w = page(html, 'https://recruiting.example.com/apply'); const d = w.document;
  w.eval('window.__scan=(' + fn('scanPage') + ');window.__fill=(' + fn('fillPage') + ');window.__snap=(' + fn('snapshotForm') + ');');
  const r = await w.__scan(); const q = r.fields.map(f => f.question);
  ok(r.fields.filter(f => f.type === 'file').length === 1 && d.getElementById('up2').hasAttribute('data-applypilot') && !d.getElementById('up1').hasAttribute('data-applypilot'), 'upload box hidden together with its label is not offered; one hidden behind a visible label still is');
  ok(q.includes('First Name') && !q.some(x => /First Name First Name/.test(x)), 'label reached twice through a duplicated id is not doubled');
  ok([1, 2, 3].every(n => q.includes(`Work Experience ${n} — Location`) && q.includes(`Work Experience ${n} — Job Title`)), 'repeated fields carry the name of their block');
  ok(q.includes('Work Experience 2 — From month') && q.includes('Work Experience 2 — To month'), 'a more specific accessible name ("From month") wins over the bare label ("Month")');
  ok(q.includes('Skill level — C#') && q.includes('Skill level — Python'), 'repeated fields without a named block carry the text that describes them');
  ok(q.includes('Work Duration (1 of 2)') && q.includes('Work Duration (2 of 2)'), 'remaining twins are numbered');
  ok(new Set(r.fields.map(f => f.type + '|' + f.question.toLowerCase())).size === r.fields.length, 'every scanned field has its own name');
  // The site redraws the rows mid-fill (scan markers lost): each answer still lands in its own row.
  const pickQ = n => r.fields.find(f => f.question === n);
  const items = [pickQ('Work Experience 2 — Location'), pickQ('Work Experience 3 — Location'), pickQ('Work Duration (2 of 2)')].map((f, k) => ({ id: f.id, value: ['Manila', 'Cebu', '2020'][k], type: f.type, i: r.fields.indexOf(f), question: f.question, options: f.options, manual: false, recoverable: true, nth: 0, of: 1 }));
  d.querySelectorAll('[data-applypilot]').forEach(e => e.removeAttribute('data-applypilot'));
  const res = await w.__fill(items, w.location.href);
  const locs = [...d.querySelectorAll('.loc')].map(e => e.value), ds = [...d.querySelectorAll('.d')].map(e => e.value);
  ok(res.every(x => x === 'Filled') && JSON.stringify(locs) === '["","Manila","Cebu"]' && JSON.stringify(ds) === '["","2020"]', 'after a redraw each repeated field is filled in its own place (' + JSON.stringify(res) + ' ' + JSON.stringify(locs) + JSON.stringify(ds) + ')');
  const snap = await w.__snap([]);
  ok(!/eyJ[\w-]{8,}\./.test(snap.html) && /id_token=\[token\]/.test(snap.html) && /lang=en/.test(snap.html), 'sign-in token in a page address is removed from the report snapshot');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
