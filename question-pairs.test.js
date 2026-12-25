// v0.5.49: which question of the page belongs to which card. A site can take the * of a question away once its box is filled, and the scan
// then numbers questions of the same name anew. An answer never goes into a look-alike question, no draft moves to one, and what is new is announced.
const { fn, page } = require('./lib/page'); const { panel, answer } = require('./lib/panel');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const text = (id, q, more = '') => `<label for="${id}">${q}</label><input id="${id}" ${more}>`;
const about = { reply: (m, f) => answer(f, (x) => 'about ' + x.question) };
const press = async (p, ...ids) => { for (const id of ids) { p.$(id).click(); await p.idle(); } };
const val = (p, id) => p.d.getElementById(id)?.value, st = (p) => p.st().replace(/\n/g, ' | ').slice(0, 220);
const cards = (p) => [...p.$('fields').children].map((c, i) => c.querySelector('strong').textContent.replace(/ \([\w-]+\)$/, '') + '=' + p.$('answer' + i).value);
// The site takes the * away once the box is filled.
const loses = (p, id, q) => p.d.getElementById(id).addEventListener('input', () => { p.d.querySelector(`label[for=${id}]`).textContent = q; });
const cases = [
  // Look-alikes.
  async () => {
    const p = await panel(`<form>${text('k', 'Favourite tool')}<div id="w">${text('a', 'State *')}</div>${text('b', 'State', 'value="Texas"')}</form>`, { reply: (m, f) => answer(f, (x) => (/State/.test(x.question) ? 'Pampanga' : 'x')) });
    await press(p, 'generate', 'approveall'); p.d.getElementById('k').addEventListener('input', () => { p.d.getElementById('w').innerHTML = ''; }); await press(p, 'fill');
    ok(val(p, 'b') === 'Texas' && /State \*: Unable to locate field/.test(p.st()), 'the site takes "State *" away while filling: the other "State" keeps its own value: ' + st(p));
  },
  async () => {
    const p = await panel(`<form id="f">${text('a', 'First Name *')}${text('b', 'Phone *')}${text('c', 'Favourite tool *')}</form>`, about); await press(p, 'generate', 'approveall');
    p.d.getElementById('f').innerHTML = '<h2>Referee</h2>' + text('r1', 'First Name') + text('r2', 'Phone') + text('r3', 'Company'); await press(p, 'fill');
    ok(!val(p, 'r1') && !val(p, 'r2') && /3 new questions/.test(p.st()), 'answers of one step are not typed into the next one at the same address: ' + st(p));
  },
  async () => {
    const list = (id, q, o) => `<label for="${id}">${q}</label><select id="${id}"><option value="">Select</option>${o.map((x) => `<option>${x}</option>`).join('')}</select>`;
    const p = await panel(`<form>${list('a', 'City *', ['Alpha', 'Beta'])}${list('b', 'City', ['Alpha', 'Beta'])}</form>`, { reply: (m, f) => answer(f, (x) => (/\*/.test(x.question) ? 'Alpha' : '')) });
    await press(p, 'generate', 'approveall'); p.d.getElementById('a').insertAdjacentHTML('beforeend', '<option>Gamma</option>'); await press(p, 'fill');
    ok(val(p, 'a') === 'Alpha' && !val(p, 'b'), 'a list that grew by an option is still filled, not the optional list of the same name: ' + val(p, 'a') + ' / ' + val(p, 'b'));
  },
  // The same box, renamed by the site.
  async () => {
    const p = await panel(`<form>${text('a', 'Company *')}${text('b', 'Company *')}</form>`, about); await press(p, 'generate', 'approveall'); loses(p, 'a', 'Company'); loses(p, 'b', 'Company'); await press(p, 'fill');
    ok(val(p, 'a') === 'about Company * (1 of 2)' && val(p, 'b') === 'about Company * (2 of 2)' && /2 filled/.test(p.st()) && !/new question/.test(p.st()), 'numbered questions that lose their * are filled and not announced as new: ' + st(p));
  },
  async () => {
    // Only the first is approved: afterwards the page says "Company" and "Company *", the cards "Company * (1 of 2)" and "(2 of 2)".
    const p = await panel(`<form>${text('a', 'Company *')}${text('b', 'Company *')}</form>`, about); await press(p, 'generate'); loses(p, 'a', 'Company');
    p.$('approve0').click(); await press(p, 'fill'); ok(/1 filled/.test(p.st()) && !/new question/.test(p.st()), 'one of two filled: nothing new is announced: ' + st(p));
    p.$('approve1').click(); await press(p, 'fill'); ok(val(p, 'b') === 'about Company * (2 of 2)' && val(p, 'a') === 'about Company * (1 of 2)', 'then the other: ' + st(p));
  },
  async () => {
    // Filled, renamed, and refused by the box: the second try of the same press still finds it beside its look-alike.
    const p = await panel(`<form>${text('a', 'Website *', 'type="email"')}${text('b', 'Website', 'type="email" value="own@example.com"')}</form>`, { reply: (m, f) => answer(f, 'none') }); await press(p, 'generate', 'approveall'); loses(p, 'a', 'Website'); await press(p, 'fill');
    ok(val(p, 'b') === 'own@example.com' && /Website \*: Check validation/.test(p.st()), 'a box that refuses the answer is reported as that, not as missing: ' + st(p));
  },
  async () => {
    const p = await panel(`<form>${text('a', 'Favourite tool')}${text('b', 'Visa type')}</form>`, about); await press(p, 'generate', 'approveall');
    p.d.getElementById('a').addEventListener('input', () => { p.d.querySelector('label[for=b]').textContent = 'Visa type *'; }); await press(p, 'fill');
    ok(val(p, 'b') === 'about Visa type' && !/new question/.test(p.st()), 'a question that becomes required while filling still gets its answer: ' + st(p));
  },
  async () => {
    const p = await panel(`<form>${text('a', 'Favourite tool')}${text('b', 'Favourite food')}</form>`, { reply: (m, f) => answer(f, (x) => (/tool/.test(x.question) ? 'Hammer' : '')) }); await press(p, 'generate', 'approveall');
    p.d.getElementById('a').addEventListener('input', () => { p.d.querySelector('label[for=b]').textContent = 'Favourite food *'; }); await press(p, 'fill');
    ok(/1 new question/.test(p.st()) && /Favourite food \*/.test(p.st()), 'without an answer it is announced: ' + st(p));
  },
  // The * of a question is gone when the fill starts, and its box is still empty (Zoho Recruit, once the scan had opened the list beside it): the box
  // is still the one of its card, because the rest of the form is unchanged. When the other questions changed as well it is another step of the
  // form in the same boxes, and nothing is typed into it.
  ...[
    [{ a: 'Nickname' }, 'about Favourite tool/about Nickname */about Favourite food *', 'one * went away'],
    [{ k: 'Favourite tool *', a: 'Nickname', b: 'Favourite food' }, '//', 'every mark changed'],
    [{ k: 'Tool of the referee', a: 'Nickname of the referee', b: 'Relationship' }, '//', 'other questions'],
  ].map(([names, want, what]) => async () => {
    const p = await panel(`<form>${text('k', 'Favourite tool')}${text('a', 'Nickname *')}${text('b', 'Favourite food *')}</form>`, about); await press(p, 'generate', 'approveall');
    for (const [id, q] of Object.entries(names)) p.d.querySelector(`label[for=${id}]`).textContent = q; await press(p, 'fill');
    const got = ['k', 'a', 'b'].map((id) => val(p, id)).join('/'); ok(got === want && /new question/.test(p.st()) === (want === '//'), what + ' before the fill, in the same boxes: ' + got + ' · ' + st(p));
  }),
  // Drafts and new questions.
  async () => {
    const p = await panel(`<form id="f">${text('a', 'Institution *')}${text('b', 'Favourite tool *')}</form>`, about); await press(p, 'generate', 'approveall', 'fill');
    p.d.getElementById('f').innerHTML = '<h2>Volunteer work</h2>' + text('v1', 'Institution') + text('v2', 'Favourite tool'); await press(p, 'scan');
    ok(cards(p).join() === 'Institution=,Favourite tool=', 'the empty questions of the next step start without the drafts of this one: ' + cards(p).join(' | '));
  },
  async () => {
    const p = await panel(`<form>${text('a', 'If yes, please explain *')}${text('b', 'Favourite tool')}<div id="more"></div></form>`, { reply: (m, f) => answer(f, (x) => (/tool/.test(x.question) ? 'Hammer' : p?.calls.length > 1 ? 'the second' : 'the first')) });
    loses(p, 'a', 'If yes, please explain'); p.d.getElementById('b').addEventListener('input', () => { const m = p.d.getElementById('more'); if (!m.firstChild) m.innerHTML = text('n', 'If yes, please explain *'); });
    await press(p, 'generatefill'); ok(val(p, 'a') === 'the first' && val(p, 'n') === 'the second' && p.calls.length === 2, 'a second "If yes, please explain *" is a question of its own, asked by itself: ' + val(p, 'a') + ' / ' + val(p, 'n') + ', ' + p.calls.length + ' calls');
  },
  async () => {
    const p = await panel(`<form>${text('a', 'Company *')}${text('b', 'Favourite tool')}<div id="more"></div></form>`, { reply: (m, f) => answer(f, (x) => (/tool/.test(x.question) ? 'Hammer' : p?.calls.length > 1 ? 'Beta' : 'Acme')) }); loses(p, 'a', 'Company'); await press(p, 'generatefill');
    p.d.getElementById('more').innerHTML = text('n', 'Company *'); await press(p, 'scan'); ok(cards(p).includes('Company *='), 'a second company starts empty: ' + cards(p).join(' | '));
    await press(p, 'generatefill'); ok(val(p, 'a') === 'Acme' && val(p, 'n') === 'Beta', 'and is not answered with the saved answer to the first: ' + val(p, 'a') + ' / ' + val(p, 'n'));
  },
  // The same form drawn anew: drafts stay.
  async () => {
    const p = await panel(`<form>${text('a', 'Name of your tool *')}${text('b', 'Favourite food')}</form>`, about); await press(p, 'generate'); p.d.querySelector('form').innerHTML = text('a', 'Name of your tool *') + text('b', 'Favourite food') + text('c', 'Name of your tool'); await press(p, 'scan');
    ok(cards(p).join() === 'Name of your tool *=about Name of your tool *,Favourite food=about Favourite food,Name of your tool=', 'a new scan keeps the drafts where they belong: ' + cards(p).join(' | '));
  },
  // Choices are filled by position: never when the site put them in another order.
  async () => {
    const radio = (o) => '<fieldset><legend>Can you start in May?</legend>' + o.map((x) => `<label><input type="radio" name="r" value="${x}">${x}</label>`).join('') + '</fieldset>';
    const w = page('<form>' + radio(['Yes', 'No']) + '</form>', 'https://jobs.example.com/apply/42'), run = (f) => w.eval('(' + fn(f) + ')'), f = (await run('scanPage')()).fields[0];
    const item = () => [{ id: f.id, value: '0', type: f.type, i: 0, question: f.question, options: f.options, recoverable: true, nth: 0, of: 1 }];
    w.document.querySelector('form').innerHTML = radio(['No', 'Yes']); let r = await run('fillPage')(item(), w.location.href);
    ok(!w.document.querySelector('input:checked') && /Unable to locate/.test(r[0]), 'options in another order: nothing is ticked (' + r[0] + ')');
    w.document.querySelector('form').innerHTML = radio(['Yes', 'No']); r = await run('fillPage')(item(), w.location.href); ok(w.document.querySelector('input:checked')?.value === 'Yes' && r[0] === 'Filled', 'drawn anew in the same order: ticked (' + r[0] + ')');
  },
  // The pairing itself.
  async () => {
    const p = await panel(`<form>${text('a', 'Favourite tool')}</form>`); const pairs = (now, before) => p.w.eval(`(() => { const list = (l) => l.map((x) => ({ type: 'text', question: x.replace(/!$/, ''), existing: /!$/.test(x) })), n = list(${JSON.stringify(now)}), b = list(${JSON.stringify(before)}), m = pairQuestions(n, b); return n.map((f) => (m.has(f) ? b.indexOf(m.get(f)) : '-')).join(); })()`);
    // "!": the box is filled.
    for (const [now, before, want, what] of [
      [['Name', 'Name *'], ['Name *'], '-,0', 'the new one is the one without *'], [['Name!'], ['Name *'], '0', 'filled, without its *'], [['Name'], ['Name *'], '-', 'empty and without the *: another question'], [['Name *'], ['Name!'], '-', 'now required and empty: to be answered'],
      [['Company!', 'Company *'], ['Company * (1 of 2)!', 'Company * (2 of 2)'], '0,1', 'the first of two is filled'], [['Company * (1 of 3)', 'Company * (2 of 3)', 'Company * (3 of 3)'], ['Company * (1 of 2)', 'Company * (2 of 2)'], '0,1,-', 'a third block'], [['Company *'], ['Company *!'], '0', 'emptied by the site'], [['Company!', 'Company *'], ['Company *!'], '0,-', 'the empty one is new'],
    ]) ok(pairs(now, before) === want, what + ': ' + now.join(' + ') + ' after ' + before.join(' + ') + ' → ' + pairs(now, before));
  },
];
(async () => {
  for (let i = 0; i < cases.length; i += 4) await Promise.all(cases.slice(i, i + 4).map((c) => c().catch((e) => ok(false, 'ERR ' + e.stack.split('\n').slice(0, 2).join(' ')))));
  console.log(bad ? '\n' + bad + ' FAILED' : '\nAll question-pairs tests passed'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
