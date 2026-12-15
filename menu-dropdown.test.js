// v0.4.83 (Teamtailor report): a dropdown built as button[aria-expanded] + role=menu with role=menuitemradio options is scanned and filled.
const { fn, page, scanHtml } = require('./lib/page'); const fs = require('fs'); const path = require('path');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
(async () => {
  const fx = fs.readFileSync(path.join(__dirname, 'fixtures/teamtailor-hyreup/form.html'), 'utf8');
  const r = await scanHtml(fx, 'https://careers.example.com/jobs/1'); const f = r.fields.find(x => /^How did you hear about us\?/.test(x.question));
  ok(f && f.type === 'combobox' && f.required && !f.existing && f.options.map(o => o.label).join() === 'LinkedIn,Indeed,Google,Hyre Website,Behance,Other Job Board,Referral', 'Teamtailor "How did you hear about us?" menu dropdown is scanned with its 7 options');
  const html = `<form><fieldset><legend id="lg">Source<sup>*</sup></legend><button type="button" id="b" aria-haspopup="menu" aria-expanded="false" aria-controls="m" aria-labelledby="lg sel"><span class="sr-only">Select an option</span> <div id="sel"></div> <span id="ph">Select an option</span></button>
   <div id="m" role="menu" hidden><button type="button" role="menuitemradio" aria-checked="false">Google</button><button type="button" role="menuitemradio" aria-checked="false">Referral</button></div></fieldset>
   <button type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="sh" aria-label="Share page">Share</button><div id="sh" role="menu" hidden><button role="menuitem">Mail</button></div></form>`;
  const w = page(html); const d = w.document; const b = d.getElementById('b'), m = d.getElementById('m');
  b.addEventListener('click', () => { const o = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', o); m.hidden = !o; });
  m.addEventListener('click', e => { const o = e.target.closest('[role=menuitemradio]'); if (!o) return; m.querySelectorAll('[role=menuitemradio]').forEach(x => x.setAttribute('aria-checked', x === o)); d.getElementById('sel').textContent = o.textContent; d.getElementById('ph').hidden = true; });
  const s = await w.eval('(' + fn('scanPage') + ')')();
  ok(s.fields.length === 1 && s.fields[0].type === 'combobox' && /^Source/.test(s.fields[0].question) && !s.fields[0].existing && s.fields[0].options.length === 2, 'menuitemradio menu is a dropdown; a plain action menu (Share) is not: ' + JSON.stringify(s.fields.map(x => [x.question, x.type, x.existing])));
  const g = s.fields[0]; const res = await w.eval('(' + fn('fillPage') + ')')([{ id: g.id, value: 'Referral', type: g.type, i: 0, question: g.question, options: g.options, manual: false, recoverable: true }], w.location.href);
  ok(/^Filled/.test(res[0].status || res[0].result || res[0]) && m.querySelector('[aria-checked=true]')?.textContent === 'Referral', 'option picked and confirmed through aria-checked: ' + JSON.stringify(res[0]));
  ok(b.getAttribute('aria-expanded') !== 'true', 'menu is closed after picking');
  const s2 = await w.eval('(' + fn('scanPage') + ')')();
  ok(s2.fields[0].existing && s2.fields[0].existingValue === 'Referral', 'rescan reads the chosen option as the existing value: ' + s2.fields[0].existingValue);
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
