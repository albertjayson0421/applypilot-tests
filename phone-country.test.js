// Phone fields with a country/dial-code picker (intl-tel-input pattern, Comeet; v0.4.50).
const { fn, page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const C = [['my', 'Malaysia', '60'], ['ph', 'Philippines', '63'], ['us', 'United States', '1'], ['ca', 'Canada', '1'], ['gb', 'United Kingdom', '44']];
const html = `<form><div class="f"><label for="fn">First name</label><input id="fn"></div>
<div class="f"><label for="tel">Phone *</label><div class="iti"><div class="iti__country-container">
<button type="button" class="iti__selected-country" aria-expanded="false" aria-label="Selected country" aria-haspopup="true" aria-controls="dd" role="combobox" title="Malaysia"><div class="iti__flag iti__my"><span class="a11y">Malaysia +60</span></div><div class="iti__selected-dial-code">+60</div></button>
<div id="dd" hidden><input class="iti__search-input" role="combobox" aria-label="Search"><ul role="listbox">${C.map(([c, n, d]) => `<li role="option" data-country-code="${c}" data-dial-code="${d}"><span>${n}</span><span>+${d}</span></li>`).join('')}</ul></div>
</div><input type="tel" id="tel" name="phone" required></div></div>
<div class="f"><label for="cc">Country</label><select id="cc"><option value="">Select…</option><option>Philippines +63</option><option>Malaysia +60</option></select><label for="p2">Mobile</label><input type="tel" id="p2"></div>
<div class="f"><label for="p3">Home phone</label><input type="tel" id="p3"></div></form>`;

function setup(auto) {
  const w = page(html, 'https://www.comeet.co/jobs/1/apply');
  const d = w.document, btn = d.querySelector('.iti__selected-country'), dd = d.getElementById('dd'), tel = d.getElementById('tel');
  const set = code => { const [c, n, dial] = C.find(x => x[0] === code); btn.title = n; btn.querySelector('.a11y').textContent = n + ' +' + dial; btn.querySelector('.iti__selected-dial-code').textContent = '+' + dial; w.__country = code; };
  const show = v => { dd.hidden = !v; btn.setAttribute('aria-expanded', String(v)); };
  set('my');
  btn.addEventListener('click', () => show(dd.hidden));
  btn.addEventListener('keydown', e => { if (e.key === 'Escape') show(false); });
  dd.querySelectorAll('li').forEach(li => li.addEventListener('click', () => { set(li.dataset.countryCode); show(false); }));
  tel.addEventListener('input', () => { // like intl-tel-input: a typed +code switches the country and the field keeps the national number
    if (!auto || !tel.value.trim().startsWith('+')) return; const dg = tel.value.replace(/\D/g, '');
    const m = C.filter(x => dg.startsWith(x[2])).sort((a, b) => b[2].length - a[2].length)[0]; if (!m) return;
    set(m[0]); const rest = dg.slice(m[2].length); tel.value = rest.replace(/^(\d{3})(\d{3})(\d+)$/, '$1 $2 $3'); });
  const scan = w.eval('(' + fn('scanPage') + ')'), fill = w.eval('(' + fn('fillPage') + ')');
  return { w, d, tel, scan, fill };
}
const fillPhone = async (env, value, id = 'tel') => {
  const r = await env.scan(); const f = r.fields.find(x => env.d.getElementById(id).getAttribute('data-applypilot') === x.id + '-0');
  return (await env.fill([{ id: f.id, value, type: f.type, i: 0, question: f.question, options: [], manual: false, recoverable: true }], env.w.location.href))[0];
};

(async () => {
  let env = setup(true); const r = await env.scan(); const q = r.fields.map(f => f.question);
  console.log(r.fields.map(f => [f.question, f.type, f.existing]));
  ok(!q.some(x => /selected country|search/i.test(x)), 'country picker beside the phone is not a separate card');
  ok(q.includes('Phone *') && r.fields.find(f => f.question === 'Phone *').type === 'tel', 'phone field still scanned');
  ok(q.includes('Country') && q.includes('Mobile'), 'labelled Country select next to a phone stays a question');

  let res = await fillPhone(env, '+63 950 618 6342');
  ok(res === 'Filled' && env.w.__country === 'ph' && env.tel.value === '950 618 6342', 'widget switches country itself: reported Filled, not "Check validation" (' + res + ')');
  res = await fillPhone(env, '+63 950 618 6342');
  ok(res === 'Filled', 'second fill / retry: same number already there counts as Filled (' + res + ')');

  env = setup(false); res = await fillPhone(env, '+63 950 618 6342');
  ok(res === 'Filled' && env.w.__country === 'ph' && env.tel.value === '9506186342', 'widget that does not switch: country chosen from the +63 option (' + res + ', ' + env.tel.value + '); number kept without the code shown separately');
  ok(env.d.getElementById('dd').hidden, 'country list closed afterwards');

  env = setup(false); res = await fillPhone(env, '9506186342');
  ok(/^Check country code: \+60/.test(res) && env.w.__country === 'my', 'number without +code: flagged, country untouched (' + res + ')');

  env = setup(false); res = await fillPhone(env, '+1 415 555 0100');
  ok(/shared by several countries/.test(res) && env.w.__country === 'my', '+1 (US/Canada) not guessed (' + res + ')');

  env = setup(true); res = await fillPhone(env, '+1 415 555 0100');
  ok(res === 'Filled' && env.w.__country === 'us', '+1 accepted when the site picks the country itself (' + res + ')');

  env = setup(false); res = await fillPhone(env, '+63 950 618 6342', 'p3');
  ok(res === 'Filled' && env.d.getElementById('p3').value === '+63 950 618 6342', 'plain phone field unchanged (' + res + ')');

  // A box pre-filled with only a dial code (Recruitee shows "+972" from the visitor's location) is a default, not an answer.
  env = setup(false); env.d.getElementById('p3').value = '+972'; res = await fillPhone(env, '+63 950 618 6342', 'p3');
  ok(res === 'Filled' && env.d.getElementById('p3').value === '+63 950 618 6342', 'dial-code-only default is replaced (' + res + ')');
  env = setup(false); env.d.getElementById('p3').value = '+972 50 123 4567'; res = await fillPhone(env, '+63 950 618 6342', 'p3');
  ok(res === 'Skipped existing value' && env.d.getElementById('p3').value === '+972 50 123 4567', 'a real existing number is still preserved (' + res + ')');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
