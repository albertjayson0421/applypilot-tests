// Live check: Comeet (comeet.co iframe) phone field with intl-tel-input country picker. Never submits.
const puppeteer = require('puppeteer-core'); const fs = require('fs'), path = require('path'), os = require('os');
const { fn } = require('./lib/page');
const URL_ = process.env.FORM_URL || 'https://www.comeet.com/jobs/brightdata/88.007/experienced-backend-javascript-developer---worldwide/2B.E5F';
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const once = async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ap-')), args: ['--no-first-run'] });
  try {
    const p = await b.newPage(); await p.setUserAgent((await b.userAgent()).replace('HeadlessChrome', 'Chrome')); await p.setViewport({ width: 1400, height: 1000 });
    await p.goto(URL_, { waitUntil: 'networkidle2', timeout: 60000 });
    for (let i = 0; i < 20; i++) { if (await p.mainFrame().evaluate(() => { const x = [...document.querySelectorAll('button,a')].find(x => /apply for this job/i.test(x.textContent)); if (x) { x.click(); return true; } return false; }).catch(() => false)) break; await new Promise(r => setTimeout(r, 500)); }
    let fr = null; for (let i = 0; i < 40 && !fr; i++) { for (const f of p.frames()) if (await f.evaluate(() => !!document.querySelector('.iti input[type=tel]')).catch(() => false)) fr = f; if (!fr) await new Promise(r => setTimeout(r, 500)); }
    if (!fr) throw Error('Comeet form frame not found');
    const { executionContextId } = await fr.client.send('Page.createIsolatedWorld', { frameId: fr._id, worldName: 'applypilot-test' });
    const ev = async x => { const r = await fr.client.send('Runtime.evaluate', { expression: x, contextId: executionContextId, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails).slice(0, 500)); return r.result.value; };
    await ev('window.__scan=(' + fn('scanPage') + ');window.__fill=(' + fn('fillPage') + ');1');
    const state = () => fr.evaluate(() => ({ country: document.querySelector('.iti__selected-country')?.title, dial: document.querySelector('.iti__selected-dial-code')?.textContent, tel: document.querySelector('.iti input[type=tel]').value }));
    console.log('initial:', await state());
    const r = await ev('__scan()'); const q = r.fields.map(f => f.question);
    ok(!q.some(x => /selected country/i.test(x)), 'no separate "Selected country" card');
    const ph = r.fields.find(f => f.type === 'tel'); ok(!!ph && !ph.existing, 'Phone scanned, not existing');
    const item = v => JSON.stringify([{ id: ph.id, value: v, type: 'tel', i: 0, question: ph.question, options: [], manual: false, recoverable: true }]);
    let res = await ev('__fill(' + item('+63 950 618 6342') + ',location.href)'); let st = await state(); console.log('fill +63:', res, st);
    ok(res[0] === 'Filled' && /philippines/i.test(st.country) && st.dial === '+63', 'Philippines +63 selected and phone verified');
    res = await ev('__fill(' + item('+63 950 618 6342') + ',location.href)'); ok(res[0] === 'Filled', 'retry reports Filled (' + res[0] + ')');
    res = await ev('__fill(' + item('+44 20 7946 0958') + ',location.href)'); st = await state(); console.log('fill +44 over existing:', res, st);
    ok(res[0] === 'Skipped existing value' && /philippines/i.test(st.country), 'different existing number is preserved, not overwritten');
    // Reset to Malaysia with an empty phone, then use the 00 prefix (not auto-detected): ApplyPilot must pick the country from the list itself.
    await fr.evaluate(async () => { const t = document.querySelector('.iti input[type=tel]'); t.value = ''; t.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('.iti__selected-country').click(); await new Promise(r => setTimeout(r, 300)); document.querySelector('[data-country-code=my]').click(); await new Promise(r => setTimeout(r, 300)); });
    console.log('reset:', await state());
    res = await ev('__fill(' + item('0063 950 618 6342') + ',location.href)'); st = await state(); console.log('fill 0063:', res, st);
    ok(res[0] === 'Filled' && /philippines/i.test(st.country) && st.dial === '+63', 'country chosen from the real list (00 prefix)');
    ok(await fr.evaluate(() => document.querySelector('.iti__selected-country').getAttribute('aria-expanded') !== 'true'), 'country list closed');
  } finally { await b.close(); }
};
// The embedded form sometimes reloads its frame mid-test; that is the site, not the extension: retry once.
(async () => { try { await once(); } catch (e) { if (!/detached/i.test(e.message)) throw e; console.log('frame reloaded by the site; retrying once'); bad = 0; await once(); } process.exitCode = bad ? 1 : 0; })().catch(e => { console.error('ERR', e.message); process.exit(2); });
