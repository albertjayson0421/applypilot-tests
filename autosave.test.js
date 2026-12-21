// v0.5.30: Profile and Settings have no Save buttons. A change is saved as it is typed (after a short pause), when the field is left or the box is ticked, and when the panel is hidden. Chrome's
// site-access prompt needs a click; when it cannot be shown the setting is still saved and the status line says what to click.
const { JSDOM } = require('jsdom'); const fs = require('fs'); const path = require('path');
const dir = require('./ext');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));
const mk = async ({ granted = true, canAsk = true } = {}) => {
  const w = new JSDOM(html, { url: 'chrome-extension://x/panel.html', runScripts: 'dangerously', pretendToBeVisual: true }).window;
  w.Element.prototype.scrollIntoView = () => {}; w.confirm = () => true;
  const store = { settings: { endpoint: 'https://openrouter.ai/api/v1/chat/completions', model: 'paid/model', key: 'k-old', consent: true, theme: 'dark' }, profile: { info: 'First name: Jane', resume: 'old resume' }, memory: { facts: {}, knowledge: [] } };
  const asked = [];
  w.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
  w.chrome = { storage: { local: { get: async k => { const r = {}; for (const x of [].concat(k || Object.keys(store))) if (x in store) r[x] = store[x]; return r; }, set: async o => Object.assign(store, JSON.parse(JSON.stringify(o))), remove: async k => { for (const x of [].concat(k)) delete store[x]; }, setAccessLevel: () => {} }, onChanged: { addListener: () => {} } },
    permissions: { contains: async () => granted, request: async o => { asked.push(o.origins[0]); if (!canAsk) throw Error('This function must be called during a user gesture'); return true; } },
    tabs: { query: async () => [{ id: 1, url: 'https://board.example.com/jobs', title: 'Jobs' }], create: async () => {} }, scripting: { executeScript: async () => [] }, runtime: { getManifest: () => ({ version: '9.9.9' }) } };
  w.addEventListener('error', e => console.log('script error:', e.message));
  for (const x of ['memory.js', 'joblinks.js', 'search.js', 'tailor.js', 'panel.js']) { const s = w.document.createElement('script'); s.textContent = fs.readFileSync(path.join(dir, x), 'utf8'); w.document.body.append(s); }
  const $ = id => w.document.getElementById(id);
  const change = async (id, v) => { const e = $(id); if (e.type === 'checkbox') e.checked = v; else e.value = v; e.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(120); };
  await wait(300);
  return { w, $, change, store, asked, st: () => $('status').textContent };
};
(async () => {
  let p = await mk();
  ok(!p.$('saveprofile') && !p.$('savesettings') && !p.$('savesearch') && p.$('testAI') && p.$('testsearch') && p.$('delete'), 'the three Save buttons are gone; Test and Delete buttons stay');
  await p.change('info', 'First name: Jane\nCity: Cebu');
  ok(p.store.profile.info === 'First name: Jane\nCity: Cebu' && p.store.profile.resume === 'old resume' && /Profile saved automatically/.test(p.st()), 'profile information is saved when the box is left; the resume text is kept');
  await p.change('resume', 'new resume text');
  ok(p.store.profile.resume === 'new resume text' && p.store.profile.info === 'First name: Jane\nCity: Cebu', 'resume text is saved when the box is left');
  await p.change('model', 'paid/other-model');
  ok(p.store.settings.model === 'paid/other-model' && p.store.settings.key === 'k-old' && p.store.settings.endpoint === 'https://openrouter.ai/api/v1/chat/completions' && p.store.settings.consent === true && /Settings saved automatically/.test(p.st()), 'a changed model is saved; key, endpoint and consent are kept');
  await p.change('theme', 'light');
  ok(p.store.settings.theme === 'light' && p.w.document.documentElement.dataset.theme === 'light', 'the theme is applied and saved');
  await p.change('fillSensitive', false); await p.change('autoApprove', true);
  ok(p.store.settings.sensitiveFill === false && p.store.settings.autoApprove === true && p.store.settings.model === 'paid/other-model', 'ticking a preference saves it');
  await p.change('endpoint', 'http://insecure.example.com/v1');
  ok(p.store.settings.endpoint === 'https://openrouter.ai/api/v1/chat/completions' && /not saved: the API endpoint must be an https/.test(p.st()), 'an endpoint that is not https is not saved, and the status says so');
  await p.change('endpoint', 'https://openrouter.ai/api/v1/chat/completions');
  ok(!p.asked.length, 'no site prompt when access is already allowed');
  await p.change('searchkey', 'tvly-test');
  ok(p.store.searchConfig.key === 'tvly-test' && p.store.searchConfig.consent === false && /need both the Tavily key and the consent box/.test(p.st()), 'the search key is saved; the status says the consent box is still needed');
  await p.change('searchconsent', true);
  ok(p.store.searchConfig.consent === true && /Search settings saved automatically/.test(p.st()), 'key and consent together: saved');
  // Access not allowed yet and Chrome refuses to show the prompt (no click): the setting is still saved, with a pointer to the button.
  p = await mk({ granted: false, canAsk: false });
  await p.change('endpoint', 'https://api.example.com/v1/chat/completions');
  ok(p.store.settings.endpoint === 'https://api.example.com/v1/chat/completions' && p.asked[0] === 'https://api.example.com/*' && /Settings saved\. Chrome has not allowed access to https:\/\/api\.example\.com yet: click Test AI connection/.test(p.st()), 'prompt cannot be shown: saved anyway, the status names the button to click');
  // Chrome can show the prompt: access is asked for the new site.
  p = await mk({ granted: false, canAsk: true });
  await p.change('endpoint', 'https://api.example.com/v1/chat/completions');
  ok(p.asked[0] === 'https://api.example.com/*' && /Settings saved automatically/.test(p.st()), 'a new API site: access is asked for and the setting is saved');
  ok(!/k-old/.test(p.st()), 'the status line never shows the API key');
  // Typing: saved a third of a second after the last key, without leaving the box.
  p = await mk({ granted: false, canAsk: true });
  const type = (id, v) => { p.$(id).value = v; p.$(id).dispatchEvent(new p.w.Event('input', { bubbles: true })); };
  type('info', 'First name: Ja'); await wait(60); type('info', 'First name: Jan'); await wait(60);
  ok(p.store.profile.info === 'First name: Jane', 'while keys are still coming nothing is written yet');
  await wait(450);
  ok(p.store.profile.info === 'First name: Jan' && /Profile saved automatically/.test(p.st()), 'typing is saved shortly after the last key, without leaving the box');
  type('model', 'paid/typed-model'); await wait(450);
  ok(p.store.settings.model === 'paid/typed-model' && p.store.settings.key === 'k-old' && !p.asked.length, 'a typed setting is saved; Chrome is not asked for site access while typing');
  type('endpoint', 'https:/'); await wait(450);
  ok(p.store.settings.endpoint === 'https://openrouter.ai/api/v1/chat/completions' && !/not saved/.test(p.st()), 'a half-typed endpoint is not saved and nothing is said while typing');
  type('endpoint', 'https://api.example.com/v1/chat/completions'); await wait(450);
  ok(p.store.settings.endpoint === 'https://api.example.com/v1/chat/completions' && !p.asked.length, 'the finished endpoint is saved as typed');
  await p.change('endpoint', 'https://api.example.com/v1/chat/completions');
  ok(p.asked[0] === 'https://api.example.com/*', 'leaving the box asks Chrome for access to the new site');
  type('searchkey', 'tvly-typed'); await wait(450);
  ok(p.store.searchConfig.key === 'tvly-typed', 'the typed search key is saved');
  // The panel is hidden or closed during the pause: the pending save is written at once.
  type('resume', 'typed just before closing'); p.w.dispatchEvent(new p.w.Event('pagehide')); await wait(40);
  ok(p.store.profile.resume === 'typed just before closing', 'closing the panel during the pause writes the pending save');
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
