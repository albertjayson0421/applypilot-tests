// v0.5.52 (report 2026-12-29, careers-page.com): an amount with its currency and period in lists beside it, all under one label. The lists were
// called "993605 (1 of 2)", their first rows ("Barbados dollar", "Hourly") counted as answers, and the amount stayed empty.
// The real panel beside the saved form and small pages in one Chrome.
const fs = require('fs'), path = require('path');
const { start } = require('./lib/chrome-panel'), together = require('./lib/cases');
const FORM = fs.readFileSync(path.join(__dirname, 'fixtures', 'careers-page-salary', 'form.html'), 'utf8');
const page = (body, script = '') => `<!doctype html><html lang="en"><meta charset="utf-8"><title>Apply - Acme</title><main><h1>AI Engineer</h1><form><p><label for="n">Full name</label><br><input id="n"></p>${body}<button>Submit application</button></form></main><script>${script}</script></html>`;
const sel = (rows, more = '') => `<select ${more}>${rows.map((r) => (r.startsWith('<') ? r : `<option>${r}</option>`)).join('')}</select>`;
const MONEY = ['EUR', 'PHP', 'USD'], EACH = ['per hour', 'per month', 'per year'];
const PAGES = {
  '/form': `<!doctype html><html lang="en"><meta charset="utf-8"><title>Apply</title>${FORM}</html>`,
  // The label belongs to the amount alone; codes instead of names; the amount has a placeholder of its own.
  '/codes': page(`<div><label for="s">Expected salary *</label><div><input id="s" type="number" placeholder="e.g. 50000">${sel(MONEY, 'name="cur"')}${sel(EACH, 'name="per"')}</div></div>`),
  // No box for the period: the number alone would say something else.
  '/no-period': page(`<div><label>Expected salary</label><div><input type="number">${sel(MONEY, 'name="f1"')}</div></div>`),
  '/lists': page(`<p><label for="a">Team</label>${sel(['Platform', 'Mobile'], 'id="a"')}</p><p><label for="b">Office</label>${sel(['<option selected>Berlin</option>', 'Paris'], 'id="b"')}</p>
    <p><label for="c">Level</label>${sel(['<option value="">Select…</option>', 'Junior', 'Senior'], 'id="c"')}</p><p><label for="d">Shift</label>${sel(['<option disabled>Shift</option>', 'Day', 'Night'], 'id="d"')}</p><p><label for="e">Size</label>${sel(['S', 'M'], 'id="e"')}</p>`, "document.querySelector('#e').value = 'M';"),
  // Two questions in one line: the second has a name of its own.
  '/other': page(`<div><label for="x">City</label><div><input id="x">${sel(['Peru', 'Poland'], 'name="country"')}</div></div>`),
};
const NAMES = ['Current Salary: *', 'Current Salary — Currency *', 'Current Salary — Period *', 'Expected Salary:', 'Expected Salary — Currency', 'Expected Salary — Period'];
(async () => {
  const c = await start(PAGES), t0 = Date.now();
  const at = (name, url, info, reply, test) => async (ok) => {
    const got = [], p = await c.open({ url, info: 'First name: Jane\nEmail: jane.doe@example.com' + info, reply: (f) => { got.push(f); return reply(f); } });
    p.got = got; p.f = () => p.panel.evaluate(() => fields.map((f, i) => ({ q: f.question, e: f.existing, r: f.required, v: answers[i]?.value || '', note: answers[i]?.note || '', label: f.options.find((o) => o.value === answers[i]?.value)?.label || '' })));
    p.site_ = () => p.site.evaluate(() => ['field993605', 'current_currency', 'current_frequency', 'field993606', 'expected_currency', 'expected_frequency'].map((id) => { const e = document.getElementById(id); return e.tagName === 'SELECT' ? e.selectedOptions[0].text.trim() : e.value; }).join(' ')); 
    await p.press('scan'); await test(p, (good, text) => ok(good, name + ': ' + text));
    ok(!p.errors.length, name + ': no script error ' + p.errors.join(' | ')); await p.close();
  };
  const pay = (p) => p.got.filter((f) => /salary|9936/i.test(f.question)), plain = (f) => (f.options?.length ? f.options[0].value : 'Test');
  const CASES = [
    at('both salaries in the profile', '/form', '\nCurrent salary: $1200 USD/month\nExpected salary (USD): 1,500 per month', plain, async (p, check) => {
      const f = await p.f(); check(NAMES.every((n) => f.some((x) => x.q === n)) && !f.some((x) => /^9936/.test(x.q)), 'the six boxes have the name of their question: ' + f.map((x) => x.q).filter((q) => /salary|9936/i.test(q)).join(' | '));
      check(f.filter((x) => NAMES.includes(x.q)).every((x) => !x.e) && NAMES.slice(0, 3).every((n) => f.find((x) => x.q === n)?.r), 'nothing counts as answered, and the first three are required');
      await p.press('generate'); check(!pay(p).length, 'the AI is not asked about them'); await p.press('approveall'); await p.press('fill');
      const s = await p.site_(); check(s === '1200 US Dollar Monthly 1500 US Dollar Monthly', 'filled: ' + s);
      await p.press('scan'); check((await p.f()).filter((x) => NAMES.includes(x.q)).every((x) => x.e), 'a new scan reads them as filled');
    }),
    at('no salary in the profile', '/form', '', (f) => (/Current Salary: /.test(f.question) ? '900' : /Current.*Currency/.test(f.question) ? 'Barbados dollar' : /Current.*Period/.test(f.question) ? 'Weekly' : /Salary/.test(f.question) ? '' : plain(f)), async (p, check) => {
      await p.press('generate'); const a = pay(p); check(a.length === 6 && a.every((f) => /only the (?:amount|currency|period) of "(?:Current|Expected) Salary"/.test(f.partHint || '')), 'the AI gets all six, each told which part it is');
      await p.press('approveall'); await p.press('fill'); const s = await p.site_(), f = await p.f();
      check(/^900 Barbados dollar Weekly /.test(s), 'the first row can be the answer, too: ' + s);
      check(f.find((x) => x.q === NAMES[1])?.e && !f.find((x) => x.q === NAMES[4])?.e, 'it is filled then; the list nobody answered is not');
      await p.press('scan'); check((await p.f()).find((x) => x.q === NAMES[1])?.e, 'a new scan knows that the first row was chosen');
    }),
    at('codes, and a label for the amount alone', '/codes', '\nExpected salary: 60k EUR per year', plain, async (p, check) => {
      const f = await p.f(), q = f.map((x) => x.q).join(' | '); check(q === 'Full name | Expected salary * | Expected salary — Currency * | Expected salary — Period *', q);
      await p.press('generate'); const v = (await p.f()).slice(1).map((x) => x.label || x.v).join(' '); check(v === '60000 EUR per year', 'drafts: ' + v);
    }),
    at('no box for the period', '/no-period', '\nExpected salary: 1200 USD/month', () => '', async (p, check) => {
      await p.press('generate'); check(pay(p).length === 2 && (await p.f()).slice(1).every((x) => !x.v), 'is not filled from the profile without a word; the AI is asked');
    }),
    at('first rows', '/lists', '', plain, async (p, check) => {
      const open = async () => (await p.f()).filter((x) => !x.e).map((x) => x.q).join(' '); let o = await open();
      check(o === 'Full name Team Level Shift', 'open: ' + o + ' (Office is marked by the page, Size shows its second row)');
      await p.site.evaluate(() => { for (const id of ['a', 'd']) document.getElementById(id).dispatchEvent(new Event('change', { bubbles: true })); }); await p.press('scan'); o = await open();
      check(o === 'Full name Level', 'after a choice on the website: ' + o);
    }),
    at('another question in the same line', '/other', '', plain, async (p, check) => { const q = (await p.f()).map((x) => x.q).join(' | '); check(q === 'Full name | City | country', 'keeps its own name: ' + q); }),
    at('lines of the profile', '/lists', '', plain, async (p, check) => {
      const LINES = [['Current salary: $1200 USD/month', '1200 USD month'], ['Current salary: €4,500 monthly', '4500 EUR month'], ['Current monthly salary (PHP): 65,000', '65000 PHP '], ['Current hourly rate: USD 12.50 / hr', '12.5 USD hour'], ['Current salary: 60k GBP per annum', '60000 GBP year'],
        ['Current salary: $1200/month', '1200  month'], ['Current salary: 1000-1200 USD/month', ' USD month'], ['Expected salary: 1200 USD/month', 'none'], ['Current salary: 1 USD/hour\nPresent salary: 2 USD/hour', 'none'], ['Current role: 3 years', 'none']];
      for (const [line, want] of LINES) { const got = await p.panel.evaluate((l) => { const x = payLine('Current Salary', l), y = x && payParts(x); return x ? [y.amount, y.currency, y.period].join(' ') : 'none'; }, line); check(got === want, JSON.stringify(line) + ' → ' + got + (got === want ? '' : '   expected: ' + want)); }
    }),
  ];
  let bad = 0;
  try { bad = await together(CASES); } finally { await c.close(); }
  console.log(`  ${((Date.now() - t0) / 1000).toFixed(1)} s`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
