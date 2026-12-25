// v0.5.48: what three problem reports (Zoho Recruit, Ashby) showed: a model the provider does not offer (HTTP 404), a required mark that
// goes away once a box is filled, "10+ years" for a box of 5 characters, a CAPTCHA sent to the AI,
// and personal details left in a report.
const { fn, page } = require('./lib/page'); const { panel, answer, URL1 } = require('./lib/panel');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
(async () => {
  const text = (id, q, more = '') => `<label for="${id}">${q}</label><input id="${id}" ${more}>`;
  const ACCOUNT = 'z8burcAAAAbbbbCCCCddddEEEEffff', gone = { ok: false, status: 404, statusText: 'Not Found', json: async () => ({ detail: `Function '8c5526a6-7ce6': Not found for account '${ACCOUNT}'` }) };
  // 1. The provider does not offer the first model.
  let p = await panel(`<form>${text('a', 'Favourite tool', 'required')}</form>`, { reply: (m) => (m === 'big/model' ? gone : null) });
  p.$('generate').click(); await p.idle();
  ok(p.calls.map((c) => c.model).join() === 'big/model,small/model' && p.$('answer0').value === 'x', 'HTTP 404: the other saved model answers (' + p.calls.map((c) => c.model) + ')');
  p.$('generate').click(); p = await panel(`<form>${text('a', 'Favourite tool', 'required')}</form>`, { reply: () => gone });
  const t0 = Date.now(); p.$('generate').click(); await p.idle();
  const log = p.w.eval('JSON.stringify(reportLog)') + p.note(/tool/) + p.st();
  ok(p.calls.length === 2 && Date.now() - t0 < 5000, 'both models missing: each is tried once and nothing waits (' + p.calls.length + ' calls, ' + (Date.now() - t0) + ' ms)');
  ok(!log.includes(ACCOUNT) && /does not offer this model to your account/.test(log), 'the message says what is wrong and names no account');
  p = await panel(`<form>${text('a', 'Favourite tool', 'required')}</form>`, { reply: (m) => (m === 'big/model' ? { ok: false, status: 401, statusText: 'Unauthorized', json: async () => ({ error: { message: 'bad key' } }) } : null) });
  p.$('generate').click(); await p.idle(); ok(p.calls.length === 1, 'a refused key still stops at once');

  // The other model failed a moment ago and is resting (Ashby report): after the 404 it is asked all the same.
  const ask = async (p) => { p.calls.length = 0; const r = await p.w.eval(`ai([{ role: 'system', content: '' }, { role: 'user', content: '{"fields":[{"id":"0"}]}' }], { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'big/model', fallbackModel: 'small/model', key: 'k', consent: true }, new AbortController().signal).then((x) => 'answer ' + x, (e) => 'error ' + e.message)`); return [p.calls.map((c) => c.model).join(), r]; };
  const empty = { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: null, message: { content: '' } }] }) }, many = { ok: false, status: 429, statusText: 'Too Many Requests', json: async () => ({ error: { message: 'slow down' } }) };
  let small = empty; p = await panel(`<form>${text('a', 'Favourite tool', 'required')}</form>`, { reply: (m) => (m === 'big/model' ? gone : small) });
  let [asked, said] = await ask(p); ok(asked === 'big/model,small/model' && /^error/.test(said) && /does not offer/.test(said) && /incomplete answer/.test(said), 'both fail: both reasons are named (' + asked + ')');
  small = null; [asked, said] = await ask(p); ok(asked === 'big/model,small/model' && /^answer/.test(said), 'asked again at once: the other model gets its turn (' + asked + ' → ' + said.slice(0, 40) + ')');
  small = many; p = await panel(`<form>${text('a', 'Favourite tool', 'required')}</form>`, { reply: (m) => (m === 'big/model' ? gone : small) });
  await ask(p); [asked, said] = await ask(p); ok(asked === 'big/model', 'a model that refused because of too many requests is left alone for a while (' + asked + ')');

  // 2. The site takes the required mark away once a box is filled.
  p = await panel(`<form>${text('a', 'First Name *')}${text('b', 'Favourite tool *')}</form>`);
  for (const [id, q] of [['a', 'First Name'], ['b', 'Favourite tool']]) p.d.getElementById(id).addEventListener('input', () => { p.d.querySelector(`label[for=${id}]`).textContent = q; });
  p.$('generate').click(); await p.idle(); p.$('approveall').click(); await p.idle(); p.$('fill').click(); await p.idle();
  ok(/2 filled/.test(p.st()) && !/new question/.test(p.st()), 'no "new question" when only the * is gone: ' + p.st().replace(/\n/g, ' | '));
  // Redrawn by the site, empty and without the mark: it can be another question, so it is left alone and gets a card of its own (v0.5.49).
  p = await panel(`<form>${text('a', 'Favourite tool *')}${text('b', 'Favourite food')}</form>`); p.$('generate').click(); await p.idle(); p.$('approveall').click(); await p.idle();
  p.d.querySelector('form').innerHTML = text('a', 'Favourite tool') + text('b', 'Favourite food'); p.$('fill').click(); await p.idle();
  ok(p.d.getElementById('a').value === '' && p.d.getElementById('b').value === 'x' && /1 new question/.test(p.st()), 'an empty box drawn anew without its * is a new question: ' + p.st().replace(/\n/g, ' | '));
  // Repeated blocks: the first "Company *" loses its mark while the second still has it.
  p = await panel(`<form><div id="w1">${text('a', 'Company *')}</div><div id="w2">${text('b', 'Company *')}</div></form>`, { reply: (m, f) => answer(f, (x) => 'Firm ' + x.id) }); p.$('generate').click(); await p.idle(); p.$('approveall').click(); await p.idle();
  p.d.getElementById('w1').addEventListener('input', () => setTimeout(() => { const v = p.d.getElementById('a').value; p.d.getElementById('w1').innerHTML = text('a', 'Company'); p.d.getElementById('a').value = v; p.d.getElementById('w2').innerHTML = text('b', 'Company *'); }, 0));
  p.$('fill').click(); await p.idle(); ok(p.d.getElementById('a').value === 'Firm 0' && ['', 'Firm 1'].includes(p.d.getElementById('b').value), 'repeated questions redrawn halfway never get the answer of the other: ' + p.d.getElementById('a').value + ' / ' + p.d.getElementById('b').value);
  // A new "Name" beside "Name *" is the new question, and does not take the draft of the other.
  p = await panel(`<form><div id="top"></div>${text('a', 'Name of your tool *')}${text('b', 'Favourite food')}</form>`, { reply: (m, f) => answer(f, (x) => 'about ' + x.question) }); p.$('generate').click(); await p.idle(); p.$('approveall').click(); await p.idle();
  p.d.getElementById('b').addEventListener('input', () => { const t = p.d.getElementById('top'); if (!t.firstChild) t.innerHTML = text('n', 'Name of your tool'); });
  p.$('fill').click(); await p.idle(); const at = (id) => [...p.$('fields').children].findIndex((c) => c.querySelector('strong').textContent.replace(/ \(text\)$/, '').trim() === id);
  ok(/1 new question/.test(p.st()) && at('Name of your tool') >= 0 && !p.$('approve' + at('Name of your tool')).checked && p.$('answer' + at('Name of your tool *')).value === 'about Name of your tool *' && p.d.getElementById('a').value === 'about Name of your tool *' && !p.d.getElementById('n').value, 'a new question that differs only in the mark gets its own card, not approved: ' + p.st().replace(/\n/g, ' | ').slice(0, 160));
  const q = p.w.eval('(() => { const name = (question) => ({ type: "text", question }), now = [name("Name"), name("Name *")], card = name("Name *"); return foundAgain(card, now, [card])?.question; })()');
  ok(q === 'Name *', 'two questions that differ only in the mark stay two');

  // 3. Years.
  for (const [draft, want] of [['10+ years', '10'], ['About 7 years', '7'], ['2.5 years', '2.5'], ['3 to 5 years', ''], ['6 months', ''], ['Less than 1 year', ''], ['Up to 3 years', ''], ['No, not 5 years', '']]) {
    p = await panel(`<form>${text('a', 'Experience in Years *', 'maxlength="5" required')}</form>`, { reply: (m, f) => answer(f, draft) }); p.$('generate').click(); await p.idle();
    ok(p.$('answer0').value === want, `"${draft}" for a box of 5: "${p.$('answer0').value}"` + (want ? '' : ', left to the user'));
  }
  p = await panel(`<form>${text('a', 'Postal code *', 'maxlength="5" required')}</form>`, { reply: (m, f) => answer(f, '2008 Porac') }); p.$('generate').click(); await p.idle();
  ok(p.$('answer0').value === '', 'other short boxes are not shortened');

  p = await panel(`<form>${text('a', 'Year of study *', 'maxlength="5" required')}${text('b', 'Do you have 5 years with PHP?', 'maxlength="5"')}</form>`, { reply: (m, f) => answer(f, 'Yes, 7 years') }); p.$('generate').click(); await p.idle();
  ok(p.$('answer0').value === '' && p.$('answer1').value === '', 'nor is a question about a year, or one to be answered with yes or no');

  // 4. CAPTCHA, also when sensitive questions may be drafted.
  p = await panel(`<form>${text('a', 'Favourite tool')}${text('c', 'CAPTCHA *', 'maxlength="10"')}<button type="submit">Submit application</button></form>`, { settings: { fillSensitive: true, sensitiveAuto: true, autoSensitive: true } });
  p.w.eval('sensitiveOpen=()=>true'); p.$('generate').click(); await p.idle();
  ok(p.calls.length && !p.calls.some((c) => /captcha/i.test(c.body)), 'the CAPTCHA is not sent to the AI');
  ok(/on the website yourself/.test(p.note(/CAPTCHA/)) && !p.$('answer' + p.card(/CAPTCHA/)).value, 'its card says to solve it on the website: ' + p.note(/CAPTCHA/));
  p.$('approveall').click(); await p.idle(); p.$('fill').click(); await p.idle(); p.d.getElementById('c').value = 'h7Kp'; p.$('submitapp').click(); await p.idle();
  ok(p.asked.some((m) => /has a CAPTCHA/.test(m)), 'it does not block Submit; the question before it reminds of it');
  p = await panel(`<form>${text('a', 'Type of code you write')}${text('b', 'Enter a text about yourself')}</form>`); p.$('generate').click(); await p.idle();
  ok(p.calls.flatMap((c) => c.fields).length === 2, 'ordinary questions about code and text still go to the AI');

  const names = async (html) => { p = await panel('<form>' + html + '</form>'); p.w.eval('sensitiveOpen=()=>true'); p.$('generate').click(); await p.idle(); return p.calls.flatMap((c) => c.fields.map((x) => x.question)).join(' | '); };
  ok(!(await names('<div>' + text('a', 'Security check') + '<div><img src="/captcha.png?x=1" alt=""></div></div>')), 'a box beside a CAPTCHA picture is one, whatever its label says');
  ok(/^Favourite tool$/.test(await names('<div>' + text('b', 'Favourite tool') + '</div><div>' + text('a', 'Security check') + '<img src="/captcha.png" alt=""></div>')), 'the question before it is still a question');
  ok(!(await names(`<div><label for="z">Enter the characters you see</label><input id="z" name="captcha_answer"></div>`)), 'so is a box that the site names so');
  ok(/scraping/.test(await names(text('a', 'Do you have experience with CAPTCHA solving in web scraping?'))), 'a question about working with CAPTCHAs still goes to the AI');
  ok(/tool/.test(await names('<div>' + text('a', 'Favourite tool') + '<div class="g-recaptcha"><img src="https://www.gstatic.com/recaptcha/logo.png" alt="reCAPTCHA"></div></div>')), 'reCAPTCHA beside the only question does not hide the question');

  // 5. Reports.
  const clean = p.w.eval('withoutAnswer');
  ok(!/jane\.doe/.test(clean('A copy will be sent to jane.doe@". Kept') + clean('sent to jane.doe@example.com')), 'an address cut off in the middle is removed from the log');
  ok(!clean(`HTTP 404: Not found for account '${ACCOUNT}'`).includes(ACCOUNT), 'the account at the provider is removed');
  p = await panel(`<form>${text('a', 'Favourite tool')}</form>`, { info: 'Email: jane.doe@example.com\nLocation: Porac, Pampanga, Philippines\nCountry: Philippines' });
  const { secrets } = await p.w.eval('reportWords()');
  ok(['Porac', 'Pampanga', 'jane.doe'].every((x) => secrets.includes(x)) && !secrets.includes('Philippines'), 'town, province and the name in the address count as personal, the country does not');
  p.w.eval("memory.facts={City:'Guagua'}"); ok((await p.w.eval('reportWords()')).secrets.includes('Guagua'), 'a town saved in Memory counts too');
  const w = page(`<p>Skills we look for:</p><b>Customer Care</b><form><label for="c">City</label><lyte-input lt-prop-value="Guagua, Pampanga" cx-prop-disable-extra-value="true" lt-prop-system-value="code"><input id="c" value="Guagua, Pampanga"></lyte-input>
<label>Skill Set</label><div><span lt-prop-title="Customer Care">Customer Care</span><button type="button" aria-label="Remove skill : Customer Care"></button></div>
<button type="button" lt-prop-title="Load new CAPTCHA">Reload</button><button type="button" aria-label="Clear all fields in the Basic Info section">Clear</button>
<ul role="listbox"><li role="option" data-value="Customer Care">Customer Care</li></ul></form>`, URL1);
  const out = w.eval('(' + fn('snapshotForm') + ')')([], []).html;
  ok(!/Guagua/.test(out), 'the value a component repeats in an attribute of its own is removed');
  ok(!/Customer Care/.test(out.replace(/<ul[^]*?<\/ul>|<b>[^]*?<\/b>/g, '')), 'a chosen skill is removed from its box, its title and its cross');
  ok(/disable-extra-value="true"/.test(out) && /system-value="code"/.test(out) && /Load new CAPTCHA/.test(out) && /Basic Info section/.test(out) && /<li[^>]*>Customer Care/.test(out) && /<b>Customer Care/.test(out), 'the job text, settings of the components, buttons and the list of choices are kept');
  console.log(bad ? '\n' + bad + ' FAILED' : '\nAll zoho-ashby-reports tests passed'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
