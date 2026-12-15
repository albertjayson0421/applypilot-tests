// v0.4.86 (Zoho Recruit report, "Current Job Title" not selected and left open):
// 1. a dropdown that builds its option list only when first opened is opened once during the scan, read, and closed again;
// 2. a list that the site moves to <body> does not make unrelated page elements with "option" in their class count as options
//    (that false positive made the fill click the trigger again after Escape, reopening the list, and skip opening it next time).
const { fn, page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
(async () => {
  const html = `<div class="page headeroption-one">Company header</div>
   <form><label>Current Job Title</label><div class="field"><div id="t" tabindex="0" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-controls="lb"><span id="lab">-None-</span></div></div>
   <label for="n">Name</label><input id="n" type="text"></form>
   <div id="pop" hidden><div id="lb" role="listbox"></div></div>`;
  const w = page(html); const d = w.document; const t = d.getElementById('t'), pop = d.getElementById('pop'), lb = d.getElementById('lb');
  let opens = 0, picks = 0;
  const set = o => { t.setAttribute('aria-expanded', o); pop.hidden = !o; if (o) { opens++; if (!lb.children.length) lb.innerHTML = ['-None-', 'Fresher', 'Project-Lead', 'Project-Manager'].map(x => `<div role="option" aria-selected="false">${x}</div>`).join(''); } };
  t.addEventListener('click', () => set(t.getAttribute('aria-expanded') !== 'true'));
  t.addEventListener('keydown', e => { if (e.key === 'ArrowDown') set(true); if (e.key === 'Escape') set(false); });
  lb.addEventListener('click', e => { const o = e.target.closest('[role=option]'); if (!o) return; picks++; d.getElementById('lab').textContent = o.textContent; set(false); });

  const s = await w.eval('(' + fn('scanPage') + ')')(); const f = s.fields.find(x => x.question === 'Current Job Title');
  ok(f && f.type === 'combobox' && f.options.map(o => o.label).join() === 'Fresher,Project-Lead,Project-Manager', 'scan opens a lazy dropdown once and reads its options (placeholder excluded): ' + JSON.stringify(f && f.options));
  ok(opens === 1 && t.getAttribute('aria-expanded') === 'false' && pop.hidden && picks === 0 && !f.existing, 'scan closes it again and selects nothing');
  const s2 = await w.eval('(' + fn('scanPage') + ')')();
  ok(opens === 1 && s2.fields.find(x => x.question === 'Current Job Title').options.length === 3, 'a rescan reads the now-present options without opening it again');

  const item = v => [{ id: f.id, value: v, type: f.type, i: s.fields.indexOf(f), question: f.question, options: f.options, manual: false, recoverable: true }];
  const st = r => String(r[0].status || r[0].result || r[0]);
  const r1 = await w.eval('(' + fn('fillPage') + ')')(item('Senior Engineer'), w.location.href);
  ok(/No unique matching dropdown option/.test(st(r1)) && picks === 0, 'an answer that is not in the list is reported, nothing picked: ' + st(r1));
  ok(t.getAttribute('aria-expanded') === 'false' && pop.hidden, 'the dropdown is closed after the failed match (not reopened by a page element with "option" in its class)');
  const before = opens; const r2 = await w.eval('(' + fn('fillPage') + ')')(item('Project-Lead'), w.location.href);
  ok(/^Filled/.test(st(r2)) && d.getElementById('lab').textContent === 'Project-Lead' && opens === before + 1 && t.getAttribute('aria-expanded') === 'false', 'a later fill opens the closed list and picks the option: ' + st(r2));

  // A trigger that never reports options is tried once per scan and left closed; a trigger without aria-expanded is not touched.
  const w2 = page(`<form><label id="a">Level</label><div id="x" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="a" tabindex="0">Select</div><label id="b">Team</label><div id="y" role="combobox" aria-labelledby="b" tabindex="0">Select</div></form>`);
  let cx = 0, cy = 0; w2.document.getElementById('x').addEventListener('click', () => cx++); w2.document.getElementById('y').addEventListener('click', () => cy++);
  const s3 = await w2.eval('(' + fn('scanPage') + ')')();
  ok(cx === 1 && cy === 0 && s3.fields.length === 2 && s3.fields.every(x => x.type === 'combobox' && !x.options.length), 'no options found: still scanned as dropdowns; only the one reporting aria-expanded=false was probed');
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
