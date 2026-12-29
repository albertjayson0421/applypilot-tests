// v0.4.90: a multi-select list behind a Select2-style widget (careers-page.com Languages / Nationalities) is scanned as a tick list,
// named by its label, and filled by selecting the ticked options.
const { page, fn } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const widget = ph => `<span class="select2 select2-container"><span class="selection"><span class="select2-selection select2-selection--multiple" role="combobox" aria-haspopup="true" aria-expanded="false" tabindex="-1"><ul class="select2-selection__rendered"><li class="select2-search select2-search--inline"><input class="select2-search__field" type="search" role="searchbox" placeholder="Select ${ph}"></li></ul></span></span></span>`;
const HTML = `<form><div class="form-group"><label for="">Full Name: <span>*</span></label><div><input type="text" placeholder="Full Name" name="1" id="f1"></div></div>
<div class="form-group"><label for="">Languages: <span>*</span></label><div><select multiple placeholder="Languages" name="1688749" id="f2" class="form-control multiselect select2-hidden-accessible" tabindex="-1" aria-hidden="true"><option value="40"> English </option><option value="47"> French </option><option value="160"> Tagalog </option></select>${widget('Languages')}</div></div>
<div class="form-group"><label for="">Hobbies:</label><div><select multiple name="h" id="f3"><option value="a">Chess</option><option value="b" selected>Running</option></select></div></div></form>`;
(async () => {
  const w = page(HTML); const d = w.document; let changes = 0; d.getElementById('f2').addEventListener('change', () => { changes++; const ul = d.querySelector('.select2-selection__rendered'); ul.querySelectorAll('.select2-selection__choice').forEach((x) => x.remove()); for (const o of [...d.getElementById('f2').selectedOptions].reverse()) ul.insertAdjacentHTML('afterbegin', '<li class="select2-selection__choice"><button type="button">×</button>' + o.text.trim() + '</li>'); });
  const r = await w.eval('(' + fn('scanPage') + ')')();
  console.log(r.fields.map(f => f.type + '|' + f.question + '|' + f.options.length).join('\n'));
  const lang = r.fields.find(f => /Languages/.test(f.question)), hob = r.fields.find(f => /Hobbies/.test(f.question));
  ok(lang && lang.type === 'checkbox-group' && lang.options.map(o => o.label).join() === 'English,French,Tagalog', 'widget-backed multi-select scanned as a tick list named by its label');
  ok(lang && lang.required && !lang.existing && lang.existingValue === '[]', 'required and empty');
  ok(hob && hob.type === 'checkbox-group' && hob.existing && hob.existingValue === '["1"]', 'plain multi-select scanned with its current selection');
  ok(r.fields.filter(f => /Languages/.test(f.question)).length === 1 && !r.fields.some(f => /Select Languages/.test(f.question)), 'the widget search box is not a second question');
  const item = (f, v) => ({ id: f.id, type: f.type, i: 0, question: f.question, options: f.options, value: JSON.stringify(v), manual: true, recoverable: true });
  const res = await w.eval('(' + fn('fillPage') + ')')([item(lang, ['0', '2']), item(hob, ['0'])], w.location.href);
  console.log('fill result:', res);
  ok(res[0] === 'Filled' && [...d.getElementById('f2').selectedOptions].map(o => o.value).join() === '40,160', 'ticked languages selected on the site');
  ok(changes > 0, 'the site was told (change event)');
  ok(res[1] === 'Filled' && [...d.getElementById('f3').selectedOptions].map(o => o.value).join() === 'a', 'plain list: selection replaced by the ticked one');
  const bad1 = await w.eval('(' + fn('fillPage') + ')')([item(lang, ['9'])], w.location.href);
  ok(bad1[0] === 'Invalid list choices', 'unknown option refused: ' + bad1[0]);
  w.close(); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('ERR', e); process.exit(2); });
