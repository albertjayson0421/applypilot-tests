// v0.5.49: what a problem report must not hold (where the user lives, addresses cut off anywhere, the organisation at the AI provider, the
// values of web components), and models that are gone for the account while another one is only resting.
const { fn, page } = require('./lib/page'); const { panel, answer, wait } = require('./lib/panel');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const text = (id, q, more = '') => `<label for="${id}">${q}</label><input id="${id}" ${more}>`;
const each = (list, f) => list.filter((x) => !f(x));
const cases = [
  async () => {
    const p = await panel(`<form>${text('a', 'Favourite tool')}</form>`);
    const words = async (info, facts = {}) => { p.w.eval('memory.facts=' + JSON.stringify(facts)); await p.w.chrome.storage.local.set({ profile: { info, resume: '' } }); return [...(await p.w.eval('reportWords()')).secrets]; };
    for (const [info, gone, stays] of [
      ['Location: Porac, Pampanga, Philippines (open to remote work)', ['Porac', 'Pampanga'], ['Philippines', 'open', 'remote work']], ['Location: Porac', ['Porac'], []], ['Current location: Philippines (Porac)', ['Porac'], ['Philippines']], ['Address: 12 Rizal St, Porac, Pampanga 2008', ['Porac', 'Pampanga', 'Rizal St'], []], ['City: Berlin', ['Berlin'], []],
      ['Location: Remote', [], ['Remote']], ['Location: Germany', [], ['Germany']], ['Location: United States', [], ['United States']], ['Willing to relocate to another city: Yes', [], ['Yes']], ['Address: Unit 5, Block B, Porac', ['Porac'], ['Unit', 'Block', 'Unit 5', 'Block B']],
    ]) { const s = await words(info); ok(gone.every((x) => s.includes(x)) && !stays.some((x) => s.includes(x)), info + ' → personal: ' + ([...new Set(s)].slice(1).join(' / ') || 'nothing')); }
    ok((await words('', { 'What city do you live in?': 'Guagua' })).includes('Guagua'), 'a town in a saved answer counts too');
    const clean = p.w.eval('withoutAnswer');
    let wrong = each(['sent to jane.doe@', 'sent to jane.doe@gm', 'sent to jane.doe@gmail', 'sent to jane.doe@gmail.', 'sent to jane.doe@gmail.com'], (t) => !/jane|gm/.test(clean(t))); ok(!wrong.length, 'an address cut off anywhere is removed: ' + (wrong.join(' / ') || 'all'));
    wrong = each(['Rate limit reached for gpt-x in organization org-AbCdEfGh12345678 on requests per min', 'project proj_9aBcDeFgHiJk has no access', 'Organization: 5f1c2d3e-aaaa-bbbb-cccc-1234567890ab is over its quota'], (t) => !/AbCd|9aBc|5f1c/.test(clean(t))); ok(!wrong.length, 'the organisation or project at the provider is removed: ' + (wrong.join(' / ') || 'all'));
    ok(clean('The project documentation requirements were read. Fields: 12') === 'The project documentation requirements were read. Fields: 12', 'ordinary words stay');
  },
  async () => {
    const html = (body, picked = []) => page(`<form>${body}</form>`, 'https://jobs.example.com/apply/42').eval('(' + fn('snapshotForm') + ')')([], picked).html.replace(/\s+/g, ' ');
    let h = html('<sl-input label="Town" value="Porac in Pampanga"></sl-input><md-field model-value="Forty two thousand"></md-field><sl-radio-group value="yes-sponsor"><sl-radio value="yes-sponsor" checked>Yes</sl-radio><sl-radio value="no">No</sl-radio></sl-radio-group><sl-select value="PH"><sl-option value="PH" selected>Philippines</sl-option><sl-option value="PE">Peru</sl-option></sl-select><sl-input value="Select a town"></sl-input>');
    ok(!/Porac|Forty/.test(h) && !/radio-group value="yes/.test(h) && !/select value="PH"/.test(h), 'the value of a web component is removed'); ok(!/ checked| selected/.test(h), 'and which choice was made'); ok(/label="Town"/.test(h) && /sl-option value="PH">Philippines/.test(h) && /sl-radio value="no">No/.test(h) && /Select a town/.test(h), 'its label, its choices and a prompt stay');
    h = html('<label>Skills</label>' + ['ASP.NET', 'Node.js', 'resume.pdf'].map((x) => `<div><span title="${x}">${x}</span><button type="button" aria-label="Remove skill : ${x}"></button></div>`).join('')); ok(!/ASP|Node/.test(h) && /resume\.pdf/.test(h), 'chosen skills with a dot in their name are removed, a file name stays');
  },
  // One model is gone for this account, the other one is only resting: Generate waits and asks again.
  async () => {
    const err = (status, m) => ({ ok: false, status, statusText: m, json: async () => ({ detail: m }) }); let late = false;
    const p = await panel(`<form>${text('a', 'Favourite tool')}</form>`, { reply: (m) => (m === 'big/model' ? err(404, "Function '767b5b9a-3f9d-4c1d-86e8-fa861988cee7': Not found for account 'abcdefghijKlmnopqrst'") : late ? null : err(429, 'slow down')) });
    const ask = () => p.w.eval(`ai([{ role: 'system', content: '' }, { role: 'user', content: '{"fields":[{"id":"0"}]}' }], { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'big/model', fallbackModel: 'small/model', key: 'key', consent: true }, new AbortController().signal).then(() => ({}), (e) => ({ message: e.message, missing: e.missing, summary: e.summary }))`);
    await ask(); const e = await ask(); ok(e.missing === false && /small\/model: resting/.test(e.message), 'the failure says that the other model is resting: ' + e.message);
    ok(!/Function|767b|abcdef/.test(e.message + e.summary) && /does not offer this model to your account now$/.test(e.summary), 'the reason is a whole sentence without ids: ' + e.summary);
    p.$('generate').click(); await wait(1500); ok(/retrying failed answers in \d+s/.test(p.st()), 'Generate waits for it: ' + p.st().split('\n')[0]); p.w.eval('modelCooldown.clear()'); p.$('stop').click(); await p.idle();
  },
  async () => {
    const gone = { ok: false, status: 404, statusText: 'Not Found', json: async () => ({ error: { message: 'No such model' } }) }; const p = await panel(`<form>${text('a', 'Favourite tool')}</form>`, { reply: () => gone });
    const t = Date.now(); p.$('generate').click(); await p.idle(); ok(Date.now() - t < 5000 && !/retrying/.test(p.st()), 'both gone: nothing to wait for (' + (Date.now() - t) + ' ms)');
  },
  // Free-only: the models that are gone do not hide that the others are only limited.
  async () => {
    const p = await panel(`<form>${text('a', 'Favourite tool')}</form>`, { settings: { model: 'a/x:free', fallbackModel: 'b/x:free', freeOnly: true } }); const ids = Array.from({ length: 12 }, (_, i) => 'm' + i + '/x:free');
    const err = (status, m) => ({ ok: false, status, statusText: m, json: async () => ({ error: { message: m } }) });
    p.w.fetch = async (u, opt) => (/\/models$/.test(String(u)) ? { ok: true, status: 200, json: async () => ({ data: ids.map((id) => ({ id, name: id, pricing: { prompt: '0', completion: '0' }, architecture: { output_modalities: ['text'] }, context_length: 32000 })) }) } : /^[ab]\//.test(JSON.parse(opt.body).model) ? err(429, 'slow down') : err(404, 'No endpoints found'));
    await p.w.eval(`ai([{ role: 'system', content: '' }, { role: 'user', content: '{"fields":[{"id":"0"}]}' }], { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'a/x:free', fallbackModel: 'b/x:free', freeOnly: true, key: 'key', consent: true }, new AbortController().signal).catch(() => {})`);
    p.$('generate').click(); await wait(2500); ok(/retrying failed answers in \d+s/.test(p.st()), 'free models only: it waits for the ones that are limited: ' + p.st().split('\n')[0]); p.$('stop').click(); await p.idle();
  },
];
(async () => {
  for (const c of cases) await c().catch((e) => ok(false, 'ERR ' + e.stack.split('\n').slice(0, 2).join(' ')));
  console.log(bad ? '\n' + bad + ' FAILED' : '\nAll report-words tests passed'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
