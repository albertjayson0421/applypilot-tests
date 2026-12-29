// v0.5.54 (report 2026-12-29, Webflow form with Choices.js): "What roles are you interested in?" was marked as filled, but only in the hidden
// <select>; the box that people see, and that the site reads, stayed empty. The real libraries, the real panel, one Chrome.
const fs = require('fs'), path = require('path');
const { start, wait } = require('./lib/chrome-panel'), together = require('./lib/cases');
const lib = (f) => fs.readFileSync(path.join(__dirname, 'node_modules', f), 'utf8').replace(/<\/script/g, '<\\/script');
const ROLES = ['AI Expert', 'Data Scientist', 'DevOps', 'DevOps Engineer', 'Graphic Designer', 'QA Tester', 'Other'];
const jq = lib('jquery3/dist/jquery.min.js') + ';\n';
const LIBS = {
  choices: ['choices.js/public/assets/styles/choices.min.css', () => lib('choices.js/public/assets/scripts/choices.min.js'), "new Choices('#r',{removeItemButton:true})"],
  'choices without crosses': ['choices.js/public/assets/styles/choices.min.css', () => lib('choices.js/public/assets/scripts/choices.min.js'), "new Choices('#r')"],
  'choices 10': ['choices10/public/assets/styles/choices.min.css', () => lib('choices10/public/assets/scripts/choices.min.js'), "new Choices('#r',{removeItemButton:true})"],
  'tom select': ['tom-select/dist/css/tom-select.css', () => lib('tom-select/dist/js/tom-select.complete.min.js'), "new TomSelect('#r',{plugins:['remove_button']})"],
  'tom select without crosses': ['tom-select/dist/css/tom-select.css', () => lib('tom-select/dist/js/tom-select.complete.min.js'), "new TomSelect('#r')"],
  select2: ['select2/dist/css/select2.css', () => lib('jquery/dist/jquery.min.js') + ';\n' + lib('select2/dist/js/select2.min.js'), "jQuery('#r').select2()"],
  chosen: ['chosen-js/chosen.css', () => jq + lib('chosen-js/chosen.jquery.min.js'), "jQuery('#r').chosen({width:'300px'})"],
};
const form = (css, script, more = '', rows = ROLES) => `<!doctype html><html lang="en"><meta charset="utf-8"><title>Apply - Acme</title><style>${css}</style><main><h1>AI Engineer</h1><form><p><label for="n">Full name</label><br><input id="n"></p>
<p><label for="r">What roles are you interested in?</label></p><div class="wrap"><select id="r" multiple>${rows.map((x) => `<option value="${x.toLowerCase().replace(/ /g, '-')}">${x}</option>`).join('')}</select>${more}</div><button>Submit application</button></form></main><script>window.sent=0;addEventListener('submit',(e)=>{e.preventDefault();window.sent++;});</script>${script}</html>`;
const pages = {}, url = (k) => '/' + k.replace(/ /g, '-');
for (const [k, [css, js, go]] of Object.entries(LIBS)) pages[url(k)] = form(lib(css), `<script>${js()}</script><script>${go}</script>`);
const MANY = [...Array(80)].map((x, i) => 'Skill ' + i);
pages['/long'] = form(lib(LIBS['tom select'][0]), `<script>${LIBS['tom select'][1]()}</script><script>${LIBS['tom select'][2]}</script>`, '', MANY);
pages['/full'] = form(lib(LIBS.choices[0]), `<script>${LIBS.choices[1]()}</script><script>new Choices('#r',{removeItemButton:true,maxItemCount:1})</script>`);
// A box of a library that is not known: it says "Choose roles" whatever the <select> holds, or it counts.
const own = (code) => form('#r{display:none}', `<script>const s=document.querySelector('#r'),b=s.nextElementSibling;${code}</script>`, '<div class="role-dropdown">Choose roles</div>');
pages['/deaf'] = own(''); pages['/counts'] = own("s.addEventListener('change',()=>{b.textContent=s.selectedOptions.length+' selected';});");
// A phone box that writes the number in its own way.
pages['/phone'] = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Apply</title><form><p><label for="phone">Phone number</label><input id="phone" name="phone" type="text"></p><p><label for="n">Full name</label><input id="n"></p><button>Submit</button></form><script>const e=document.querySelector('#phone');e.addEventListener('input',()=>{const d=e.value.replace(/\\D/g,'');e.value='+'+d.slice(0,2)+' '+d.slice(2,5)+' '+d.slice(5,8)+' '+d.slice(8);});</script></html>`;
(async () => {
  const c = await start(pages), t0 = Date.now();
  const shown = (p) => p.site.evaluate(() => ({ box: [...document.querySelectorAll('.choices__list--multiple .choices__item,.ts-control>.item,.search-choice,.select2-selection__choice')].map((x) => { const y = x.cloneNode(true); y.querySelectorAll('button,.remove').forEach((z) => z.remove()); return y.textContent.trim(); }).sort().join(), list: [...document.querySelectorAll('#r option')].filter((o) => o.selected).map((o) => o.text).sort().join(), open: [...document.querySelectorAll('.choices__list--dropdown,.ts-dropdown,.select2-dropdown,.chosen-with-drop')].filter((x) => x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden' && x.getBoundingClientRect().left > -500).length, sent: window.sent }));
  const at = (name, address, want, test) => async (ok) => {
    const p = await c.open({ url: address, reply: (f) => (/roles/.test(f.question) ? JSON.stringify(want) : /Phone/.test(f.question) ? '' : 'Test') });
    p.names = () => p.panel.evaluate(() => fields.map((f) => f.question + '|' + f.type + '|' + f.options.length + '|' + f.existing));
    p.note = async () => (await p.cards()).find((x) => /roles/.test(x.question)).note;
    p.approve = (q) => p.panel.evaluate((q) => { const a = document.getElementById('approve' + fields.findIndex((f) => new RegExp(q).test(f.question))); if (!a.checked) a.click(); }, q);
    p.tick = (labels) => p.panel.evaluate((labels) => { const card = document.getElementById('approve' + fields.findIndex((f) => /roles/.test(f.question))).closest('.field'); for (const l of card.querySelectorAll('label')) if (labels.includes(l.textContent.trim())) l.querySelector('input').click(); }, labels);
    await p.press('scan'); await test(p, (good, text) => ok(good, name + ': ' + text));
    ok(!p.errors.length, name + ': no script error ' + p.errors.join(' | ')); await p.close();
  };
  const FIRST = ['AI Expert', 'DevOps', 'Other'];
  let bad = 0;
  try {
    // In groups: a dozen pages at once would slow each other down.
    const cases = [
      ...Object.keys(LIBS).map((k) => at(k, url(k), FIRST, async (p, check) => {
        const q = await p.names(); check(q.length === 2 && q[1] === `What roles are you interested in?|checkbox-group|7|false`, 'one question with all rows: ' + q.slice(1));
        await p.press('generate'); await p.press('approveall'); await p.press('fill'); let s = await shown(p);
        check(s.box === 'AI Expert,DevOps,Other' && !s.open && !s.sent, 'the box shows them, the list is closed: ' + JSON.stringify(s) + ' ' + (await p.note()));
        check((await p.note()) === 'Filled successfully', 'the card says so');
        await p.tick(['DevOps', 'DevOps Engineer', 'Graphic Designer']); await p.approve('roles'); await p.press('fill'); s = await shown(p);
        check(s.box === 'AI Expert,DevOps Engineer,Graphic Designer,Other' && s.list === s.box && !s.open && !s.sent, 'one removed, two added: ' + JSON.stringify(s) + ' ' + (await p.note()));
        await p.press('scan'); const e = await p.panel.evaluate(() => { const f = fields.find((f) => /roles/.test(f.question)); return f.existing + ' ' + JSON.parse(f.existingValue).map((v) => f.options[v].label).sort().join(); });
        check(e === 'true AI Expert,DevOps Engineer,Graphic Designer,Other', 'a new scan knows them: ' + e);
      })),
      at('marks in the hidden list only', url('choices'), FIRST, async (p, check) => {
        await p.site.evaluate(() => { document.querySelector('#r').options[0].selected = true; }); await p.press('scan');
        const q = await p.names(); check(/false$/.test(q[1]), 'are no answer: ' + q[1]);
      }),
      at('a long list', '/long', ['Skill 3', 'Skill 77'], async (p, check) => { await p.press('generate'); await p.press('approveall'); await p.press('fill'); const s = await shown(p); check(s.box === 'Skill 3,Skill 77' && !s.open, 'a row that is not drawn is searched: ' + JSON.stringify(s) + ' ' + (await p.note())); }),
      at('a box that takes one', '/full', FIRST, async (p, check) => { await p.press('generate'); await p.press('approveall'); await p.press('fill'); check(/could not be chosen/.test(await p.note()) && !/success/i.test(await p.note()), 'says what is missing: ' + (await p.note())); }),
      at('an unknown box that stays empty', '/deaf', FIRST, async (p, check) => { await p.press('generate'); await p.press('approveall'); await p.press('fill'); check(/does not show these choices/.test(await p.note()), 'is not called filled: ' + (await p.note())); }),
      at('an unknown box that counts', '/counts', FIRST, async (p, check) => { await p.press('generate'); await p.press('approveall'); await p.press('fill'); check((await p.note()) === 'Filled successfully', 'is filled: ' + (await p.note())); }),
      at('a phone number', '/phone', [], async (p, check) => {
        for (const v of ['+639171234567', '+63 9171234568']) {
          await p.panel.evaluate((v) => { const e = document.getElementById('answer' + fields.findIndex((f) => /Phone/.test(f.question))); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, v);
          await p.approve('Phone'); await p.press('fill'); const n = (await p.cards()).find((x) => /Phone/.test(x.question)).note, w = await p.site.evaluate(() => document.querySelector('#phone').value);
          check(n === 'Filled successfully' && w.replace(/\D/g, '') === v.replace(/\D/g, ''), 'written with other spaces is the same number: ' + w + ' · ' + n);
        }
      }),
    ];
    for (let i = 0; i < cases.length; i += 5) bad += await together(cases.slice(i, i + 5));
  } finally { await c.close(); }
  console.log(`  ${((Date.now() - t0) / 1000).toFixed(1)} s`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
