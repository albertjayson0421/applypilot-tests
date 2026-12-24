// v0.5.43: which question a button dropdown gets, and dropdowns that behave in their own way (code review of v0.5.42).
const { page, fn, scanHtml } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const drop = (text = 'Select', more = '') => `<button type="button" aria-haspopup="listbox" aria-expanded="false" ${more}>${text}</button>`;
const list = (r) => r.fields.map((f) => f.type + ':' + f.question + (f.existing ? '=' + f.existingValue : '')).join(' | ');
const field = (r, q) => r.fields.find((f) => q.test(f.question));
// A site's own dropdown for the fill tests. on(w, d) wires it.
const site = async (html, on) => {
  const w = page(html, 'https://jobs.example.com/apply/1'); on?.(w, w.document);
  const scan = () => w.eval('(' + fn('scanPage') + ')')();
  const fill = async (f, value, more) => { const t = Date.now(); const res = (await w.eval('(' + fn('fillPage') + ')')([{ id: f.id, value, type: f.type, i: 0, question: f.question, options: f.options, manual: f.manual, recoverable: true, nth: 0, of: 1, ...more }], w.location.href))[0]; return { res, ms: Date.now() - t }; };
  return { w, d: w.document, scan, fill };
};
const rows = (d, box, names, pick) => { box.replaceChildren(...names.map((n) => { const o = d.createElement('div'); o.setAttribute('role', 'option'); o.textContent = n; o.addEventListener('click', () => pick(n)); return o; })); };

const cases = {
  async question() {
    let r = await scanHtml(`<div class="q"><div class="t"><div>Do you need visa sponsorship to work in the US?</div><label>Your answer</label></div><div class="a"><div>${drop()}</div></div></div>`);
    let f = r.fields[0];
    ok(f && /visa sponsorship/.test(f.question) && f.manual, 'the whole block above is the question, so a sensitive one is seen as sensitive: ' + list(r));
    r = await scanHtml(`<div class="q"><div class="t"><span><i>5</i></span> years of experience with React?</div><div class="a">${drop()}</div></div>`);
    ok(/^5 years of experience/.test(r.fields[0]?.question || ''), 'a number that belongs to the sentence stays: ' + list(r));
    r = await scanHtml(`<div class="q"><h3>Preferred location</h3><div class="a"><label>Required</label><div>${drop()}</div></div></div>`);
    ok(r.fields.length === 1 && r.fields[0].question === 'Preferred location', 'a lone "Required" is not the question: ' + list(r));
    r = await scanHtml(`<div class="q"><h3>Preferred location</h3><div class="a"><label>Select an option</label><div>${drop('Choose one')}</div></div></div>`);
    ok(r.fields.length === 1 && r.fields[0].question === 'Preferred location', 'a prompt is not the question: ' + list(r));
    r = await scanHtml(`<div><label>Email <input id="em" type="email"></label></div><div><h4>Work setup</h4><div>${drop()}</div></div>`);
    ok(!!field(r, /^Work setup$/), "another field's label is not taken: " + list(r));
  },
  async sameName() {
    const lang = (n, v) => `<section><h4>${n}</h4><div class="f"><label>Proficiency</label><div>${drop(v)}</div></div></section>`;
    let r = await scanHtml(`<form>${lang('English')}${lang('Spanish')}</form>`);
    ok(r.fields.filter((f) => /Proficiency/.test(f.question)).length === 2, 'two dropdowns with the same name are two questions: ' + list(r));
    r = await scanHtml(`<form>${lang('English', 'Fluent')}${lang('Spanish')}</form>`);
    const p = r.fields.filter((f) => /Proficiency/.test(f.question));
    ok(p.length === 2 && p.filter((f) => f.existing).length === 1, 'also when one of them is answered: ' + list(r));
    r = await scanHtml(`<form><div><label for="c">Country</label><select id="c" aria-hidden="true" tabindex="-1" style="width:1px"><option value="">Select</option><option>Peru</option></select><div>${drop('Select', 'aria-label="Country"')}</div></div></form>`);
    ok(r.fields.filter((f) => /Country/.test(f.question)).length === 1, 'a hidden list beside its own button is still one question: ' + list(r));
  },
  async neighbours() {
    // Two react-select boxes in one row: the first one is answered.
    const rs = (id, label, v) => `<div class="f"><label id="l${id}">${label}</label><div class="select__control"><div class="select__value-container">${v ? `<div class="select__single-value">${v}</div>` : '<div class="select__placeholder">Select...</div>'}<input id="${id}" role="combobox" aria-haspopup="true" aria-expanded="false" aria-labelledby="l${id}"></div></div></div>`;
    let r = await scanHtml(`<form><div class="row">${rs('a', 'Country', 'Philippines')}${rs('b', 'State', '')}</div></form>`);
    ok(field(r, /Country/)?.existingValue === 'Philippines' && !field(r, /State/)?.existing, "a dropdown is not given its neighbour's answer: " + list(r));
    r = await scanHtml(`<form><div class="row"><div><label>Relocate?</label><div>${drop('No')}</div></div><div><label>Travel?</label><div>${drop('Yes')}</div></div></div></form>`);
    ok(!r.fields.some((f) => f.type === 'button-group') && r.fields.length === 2, 'two dropdowns that show No and Yes are no pair of buttons: ' + list(r));
    r = await scanHtml('<div><p>Are you legally allowed to work remotely?</p><div><button type="button">Yes</button><button type="button">No</button></div></div>');
    ok(r.fields.some((f) => f.type === 'button-group'), 'a real pair of Yes and No buttons still is: ' + list(r));
  },
  async outsideRows() {
    // The popup has two rows; the page beside it has cards whose class says "option".
    const s = await site(`<form><div class="cards">${['Red', 'Green', 'Blue', 'Black'].map((x) => `<div class="option-card">${x}</div>`).join('')}</div><div class="f"><label>Team</label><div>${drop('Select', 'id="t" aria-controls="lb"')}<div id="holder"></div></div></div></form>`, (w, d) => {
      const t = d.getElementById('t'); w.pressed = [];
      d.querySelectorAll('.option-card').forEach((c) => c.addEventListener('click', () => w.pressed.push(c.textContent)));
      t.addEventListener('click', () => { const h = d.getElementById('holder'); if (h.firstChild) { h.replaceChildren(); t.setAttribute('aria-expanded', 'false'); return; } const lb = d.createElement('div'); lb.id = 'lb'; lb.setAttribute('role', 'listbox'); h.append(lb); rows(d, lb, ['Core', 'Web'], (n) => { t.textContent = n; h.replaceChildren(); t.setAttribute('aria-expanded', 'false'); }); t.setAttribute('aria-expanded', 'true'); });
    });
    const f = field(await s.scan(), /Team/); const a = await s.fill(f, 'Blue');
    ok(!s.w.pressed.length && a.res !== 'Filled', 'only rows of the popup are chosen from, not cards of the page: ' + a.res + ' ' + s.w.pressed);
    const b = await s.fill(f, 'Web'); ok(b.res === 'Filled' && s.d.getElementById('t').textContent === 'Web', 'a row of the popup is chosen: ' + b.res);
  },
  async otherBoxes() {
    // An address panel: a street box the person filled, no search box. And "Other, please specify".
    const s = await site(`<form><div class="f"><label>Type of housing</label><div>${drop('Select', 'id="t" aria-controls="pop"')}</div></div></form><div id="pop" role="dialog" hidden><label>Street <input id="street" value="12 Rizal St"></label><label>Other, please specify <input id="other" placeholder="Other, please specify"></label><div role="listbox" id="lb"></div></div>`, (w, d) => {
      const t = d.getElementById('t'), pop = d.getElementById('pop'); w.typed = [];
      const set = (on) => { pop.hidden = !on; t.setAttribute('aria-expanded', String(on)); };
      rows(d, d.getElementById('lb'), ['House', 'Flat'], (n) => { t.textContent = n; set(false); }); t.addEventListener('click', () => set(pop.hidden));
      for (const id of ['street', 'other']) d.getElementById(id).addEventListener('input', (e) => w.typed.push(id + '=' + e.target.value));
    });
    const f = field(await s.scan(), /housing/); const a = await s.fill(f, 'Castle');
    ok(a.res !== 'Filled' && !s.w.typed.length && s.d.getElementById('street').value === '12 Rizal St', 'nothing is typed into other boxes of the popup: ' + a.res + ' ' + s.w.typed);
    ok(s.d.getElementById('pop').hidden, 'the popup is closed after no option matched');
  },
  async promptInValue() {
    const s = await site(`<form><div class="f"><label id="l">Seniority</label><div><input id="t" role="combobox" readonly value="Select an option" aria-haspopup="listbox" aria-expanded="false" aria-controls="lb" aria-labelledby="l"><div id="holder"></div></div></div></form>`, (w, d) => {
      const t = d.getElementById('t'), h = d.getElementById('holder'); const shut = () => { h.replaceChildren(); t.setAttribute('aria-expanded', 'false'); };
      t.addEventListener('click', () => { if (h.firstChild) return shut(); const lb = d.createElement('div'); lb.id = 'lb'; lb.setAttribute('role', 'listbox'); h.append(lb); rows(d, lb, ['Senior', 'Junior'], (n) => { t.value = n; shut(); }); t.setAttribute('aria-expanded', 'true'); });
      t.addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); });
    });
    const f = field(await s.scan(), /Seniority/);
    ok(f && !f.existing && f.options.length === 2, 'a prompt kept as the value of the box is no answer: ' + JSON.stringify(f && [f.existing, f.options.length]));
    const a = await s.fill(f, 'Senior'); ok(a.res === 'Filled' && s.d.getElementById('t').value === 'Senior', 'and the box is filled: ' + a.res);
  },
  async ownPrompt() {
    // The prompt in the site's own words (shadcn: "Select framework..."), on a button and as the value of a box that cannot be typed in.
    const wire = (names) => (w, d) => { const t = d.getElementById('t'), h = d.getElementById('holder'); const shut = () => { h.replaceChildren(); t.setAttribute('aria-expanded', 'false'); }, put = (n) => (t.tagName === 'INPUT' ? (t.value = n) : (t.textContent = n));
      t.addEventListener('click', () => { if (h.firstChild) return shut(); const lb = d.createElement('div'); lb.id = 'lb'; lb.setAttribute('role', 'listbox'); h.append(lb); rows(d, lb, names, (n) => { put(n); shut(); }); t.setAttribute('aria-expanded', 'true'); }); t.addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); }); };
    const on = (inner) => `<form><div class="f"><label id="l">Framework</label><div>${inner}<div id="holder"></div></div></div></form>`;
    for (const [name, inner] of [['a button', drop('Select framework...', 'id="t" role="combobox" aria-controls="lb"')], ['a read-only box', '<input id="t" role="combobox" readonly value="Choose a framework" aria-haspopup="listbox" aria-expanded="false" aria-controls="lb" aria-labelledby="l">']]) {
      const s = await site(on(inner), wire(['React', 'Vue'])), f = field(await s.scan(), /Framework/);
      ok(f && !f.existing && f.options.length === 2, name + ' that shows a prompt in its own words is not answered: ' + JSON.stringify(f && [f.existingValue, f.options.length]));
      const a = await s.fill(f, 'Vue'), t = s.d.getElementById('t'); ok(a.res === 'Filled' && (t.value || t.textContent) === 'Vue', 'and it is filled: ' + a.res);
    }
    const s = await site(on(drop('Select Comfort', 'id="t" role="combobox" aria-controls="lb"')), wire(['Select Comfort', 'Best Western'])), f = field(await s.scan(), /Framework/);
    ok(f?.existing && f.existingValue === 'Select Comfort', 'a chosen row that starts with "Select" is an answer: ' + JSON.stringify(f && [f.existing, f.existingValue]));
  },
  async noMatch() {
    // The popup lists rows only after typing; nothing matches.
    const s = await site(`<form><div class="f"><label>School</label><div>${drop('Type or select an option', 'id="t" aria-controls="pop"').replace('listbox', 'dialog')}</div></div></form>`, (w, d) => {
      const t = d.getElementById('t'); w.presses = 0;
      t.addEventListener('click', () => { w.presses++; const old = d.getElementById('pop'); if (old) { old.remove(); t.setAttribute('aria-expanded', 'false'); return; } const p = d.createElement('div'); p.id = 'pop'; p.setAttribute('role', 'dialog'); p.innerHTML = '<input id="q" placeholder="Search"><div role="listbox"></div>'; d.body.append(p); t.setAttribute('aria-expanded', 'true');
        p.querySelector('#q').addEventListener('input', (e) => { w.lastQ = e.target.value; rows(d, p.querySelector('[role=listbox]'), e.target.value ? ['MIT', 'UP Diliman'].filter((x) => x.toLowerCase().includes(e.target.value.toLowerCase())) : [], (n) => { t.textContent = n; p.remove(); t.setAttribute('aria-expanded', 'false'); }); }); });
    });
    const f = field(await s.scan(), /School/); const a = await s.fill(f, 'Hogwarts');
    ok(/search in this dropdown found no match/i.test(a.res), 'the note says that the search found nothing: ' + a.res);
    ok(a.ms < 9000, 'and it does not take long: ' + a.ms + ' ms');
    ok(!s.d.getElementById('pop') && s.w.lastQ === '', 'the popup is closed and its search box left empty');
    const b = await s.fill(f, 'MIT'); ok(b.res === 'Filled' && s.d.getElementById('t').textContent === 'MIT', 'a school that the search finds is chosen: ' + b.res);
  },
  async redrawn() {
    // React draws the button anew when the popup opens and when it closes.
    const s = await site(`<form><div class="f"><label>Department</label><div id="slot">${drop('Select', 'id="t1" class="trg"')}</div></div></form>`, (w, d) => {
      let open = false, value = ''; w.opens = 0; w.draws = 0;
      const draw = () => { const b = d.createElement('button'); b.type = 'button'; b.className = 'trg'; b.id = 'r' + ++w.draws; b.setAttribute('aria-haspopup', 'listbox'); b.setAttribute('aria-expanded', String(open)); b.textContent = value || 'Select'; if (open) b.setAttribute('aria-controls', 'lb'); b.addEventListener('click', toggle); d.getElementById('slot').replaceChildren(b); };
      const toggle = () => { open = !open; if (open) w.opens++; d.getElementById('lb')?.remove(); if (open) { const lb = d.createElement('div'); lb.id = 'lb'; lb.setAttribute('role', 'listbox'); d.body.append(lb); rows(d, lb, ['Sales', 'Design'], (n) => { value = n; toggle(); }); } draw(); };
      draw();
    });
    const r = await s.scan(), f = field(r, /Department/);
    ok(f && f.options.length === 2 && !s.d.getElementById('lb'), 'a button that the site draws anew: options read and popup closed: ' + JSON.stringify(f && f.options.map((o) => o.label)));
    const a = f ? await s.fill(f, 'Design') : {}; ok(a.res === 'Filled' && s.d.querySelector('.trg').textContent === 'Design', 'and it is filled: ' + a.res);
  },
  async partOfList() {
    const s = await site(`<form><div class="f"><label>City</label><div>${drop('Select', 'id="t" aria-controls="lb"')}<div id="holder"></div></div></div></form>`, (w, d) => {
      const t = d.getElementById('t'), h = d.getElementById('holder'); const shut = () => { h.replaceChildren(); t.setAttribute('aria-expanded', 'false'); };
      t.addEventListener('click', () => { if (h.firstChild) return shut(); const lb = d.createElement('div'); lb.id = 'lb'; lb.setAttribute('role', 'listbox'); h.append(lb); rows(d, lb, ['Aarhus', 'Abuja', 'Accra'], (n) => { t.textContent = n; shut(); }); [...lb.children].forEach((o, i) => { o.setAttribute('aria-setsize', '900'); o.setAttribute('aria-posinset', String(i + 1)); }); t.setAttribute('aria-expanded', 'true'); });
    });
    const f = field(await s.scan(), /City/);
    ok(f && f.options.length === 0, 'the first rows of a long list are not taken for the whole choice: ' + JSON.stringify(f && f.options.map((o) => o.label)));
  },
  async highlighted() {
    // cmdk marks the highlighted row with aria-selected. The site refuses the choice: the button keeps its prompt.
    const s = await site(`<form><div class="f"><label>Shift</label><div>${drop('Select an option', 'id="t" aria-controls="pop"').replace('listbox', 'dialog')}</div></div></form>`, (w, d) => {
      const t = d.getElementById('t'); const shut = () => { d.getElementById('pop')?.remove(); t.setAttribute('aria-expanded', 'false'); };
      t.addEventListener('click', () => { if (d.getElementById('pop')) return shut(); const p = d.createElement('div'); p.id = 'pop'; p.setAttribute('role', 'dialog'); p.innerHTML = '<div role="listbox"><div role="option" cmdk-item aria-selected="true">Day</div><div role="option" cmdk-item aria-selected="false">Night</div></div>'; d.body.append(p); t.setAttribute('aria-expanded', 'true'); p.addEventListener('click', (e) => { const o = e.target.closest('[role=option]'); if (o) p.querySelectorAll('[role=option]').forEach((x) => x.setAttribute('aria-selected', String(x === o))); }); });
      d.addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); });
    });
    const f = field(await s.scan(), /Shift/); ok(f && !f.existing && f.options.length === 2, 'a highlighted row is no answer: ' + JSON.stringify(f && [f.existing, f.existingValue]));
    const a = await s.fill(f, 'Day'); ok(a.res !== 'Filled', 'and not reported as filled: ' + a.res);
  },
  async offRows() {
    const s = await site(`<form><div class="f"><label>Level</label><div>${drop('Select', 'id="t" aria-controls="lb"')}<div id="holder"></div></div></div></form>`, (w, d) => {
      const t = d.getElementById('t'), h = d.getElementById('holder'); const shut = () => { h.replaceChildren(); t.setAttribute('aria-expanded', 'false'); };
      t.addEventListener('click', () => { if (h.firstChild) return shut(); const lb = d.createElement('div'); lb.id = 'lb'; lb.setAttribute('role', 'listbox'); h.append(lb); rows(d, lb, ['Junior', 'Senior', 'Closed'], (n) => { t.textContent = n; shut(); }); [...lb.children].forEach((o, i) => (o.className = 'flex data-[disabled=true]:opacity-50 aria-disabled:pointer-events-none' + (i === 2 ? ' option--disabled' : ''))); t.setAttribute('aria-expanded', 'true'); });
    });
    const f = field(await s.scan(), /Level/);
    ok(f && f.options.map((o) => o.label).join() === 'Junior,Senior', 'a class that only styles switched-off rows switches nothing off: ' + JSON.stringify(f && f.options.map((o) => o.label)));
    const a = await s.fill(f, 'Senior'); ok(a.res === 'Filled', 'and the row is chosen: ' + a.res);
  },
  async notADropdown() {
    // Buttons that open a dialog of the site: they are not opened by the scan, also not by a second one.
    const s = await site(`<form><div class="f"><label>Resume</label><div><button type="button" id="cv" aria-haspopup="dialog" aria-expanded="false">Choose CV</button></div></div><div class="f"><label>Photo</label><div><button type="button" id="ph" aria-haspopup="dialog" aria-expanded="false">Select</button></div></div><div class="f"><label>Video</label><div><button type="button" id="vi" class="btn select-none" aria-haspopup="dialog" aria-expanded="false">Select</button></div></div><label for="n">Name</label><input id="n"></form>`, (w, d) => { w.opened = []; for (const id of ['cv', 'ph', 'vi']) d.getElementById(id).addEventListener('click', () => w.opened.push(id)); });
    await s.scan(); await s.scan();
    ok(!s.w.opened.length, 'a button that only opens a dialog is not pressed by a scan: ' + s.w.opened);
  },
  async answeredBySite() {
    // The person answered the dropdown on the site after the scan.
    const s = await site(`<form><div class="f"><label>Shift</label><div>${drop('Select', 'id="t" aria-controls="lb"')}<div id="holder"></div></div></div></form>`, (w, d) => {
      const t = d.getElementById('t'), h = d.getElementById('holder'); const shut = () => { h.replaceChildren(); t.setAttribute('aria-expanded', 'false'); };
      t.addEventListener('click', () => { if (h.firstChild) return shut(); const lb = d.createElement('div'); lb.id = 'lb'; lb.setAttribute('role', 'listbox'); h.append(lb); rows(d, lb, ['Day', 'Night'], (n) => { t.textContent = n; shut(); }); t.setAttribute('aria-expanded', 'true'); });
    });
    const f = field(await s.scan(), /Shift/); s.d.getElementById('t').textContent = 'Night';
    const a = await s.fill(f, 'Day'); ok(a.res === 'Skipped existing value' && s.d.getElementById('t').textContent === 'Night', 'an answer given on the site after the scan is kept: ' + a.res);
    const b = await s.fill(f, 'Day', { overwrite: true }); ok(b.res === 'Filled' && s.d.getElementById('t').textContent === 'Day', 'and replaced once the change is approved: ' + b.res);
  },
};
(async () => {
  const only = process.argv[2];
  // The cases do not depend on each other; most of their time is waiting for the page.
  await Promise.all(Object.entries(cases).filter(([k]) => !only || k === only).map(async ([k, f]) => { try { await f(); } catch (e) { ok(false, k + ' stopped: ' + (e.stack || e).toString().split('\n').slice(0, 2).join(' ')); } }));
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
