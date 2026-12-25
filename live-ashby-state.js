// Live check: does the site's server have what the page shows? Ashby answers every change with the whole form as its server has it. The real panel
// fills a public Ashby form with test values, then the state on the server is compared with the last value the page sent for each question.
// v0.5.50: boxes ticked in the same moment were lost there, although the page showed them ticked. NEVER submits: the button does nothing here.
//   node live-ashby-state.js [<address of an application form on jobs.ashbyhq.com>] [--log]
// One form a minute: a fill makes about 27 requests, and Ashby refuses more after about a hundred (HTTP 429).
const { start, wait } = require('./lib/chrome-panel'), M = require('./live-matrix.js');
const args = process.argv.slice(2), address = args.find((a) => /^https:\/\/jobs\.ashbyhq\.com\//.test(a)) || 'https://jobs.ashbyhq.com/g2i/458f6905-c3bf-470a-a463-0f5337079db4/application';
// Several boxes wherever a question takes several.
const reply = (f) => {
  const o = f.options || [];
  if (f.type === 'checkbox-group') return (o.some((x) => /part-time/i.test(x.label)) ? o.filter((x) => /time/i.test(x.label)) : o.slice(0, 3)).map((x) => x.value);
  if (o.length) return o[0].value;
  return /hours per week/i.test(f.question) ? '40' : /where are you from|citizenship|country/i.test(f.question) ? 'Philippines' : /location|city/i.test(f.question) ? 'Manila' : M.testValue(f);
};
const flat = (v) => JSON.stringify([].concat(v ?? []).slice().sort());
(async () => {
  const c = await start(); let bad = 0;
  try {
    const site = await c.browser.newPage({ type: 'window' }); await site.setUserAgent(M.UA); await site.setViewport({ width: 1300, height: 1000 });
    const sent = new Map(), log = []; let last = null, t0 = Date.now(), refused = 0;
    site.on('request', (r) => {
      const d = r.postData() || ''; if (/"operationName":"\w*submit/i.test(d)) { bad++; console.log('FAIL a submit request was made'); }
      if (!/"operationName":"ApiSetFormValue"/.test(d)) return;
      const v = JSON.parse(d).variables; r.__n = log.push({ path: v.path, value: v.value, asked: Date.now() - t0 }) - 1; sent.set(v.path, v.value);
    });
    site.on('response', async (r) => {
      const x = log[r.request().__n]; if (!x) return; if (r.status() === 429) refused++;
      try { const f = JSON.parse(await r.text()).data?.setFormValue; if (!f) return; x.replied = Date.now() - t0; x.state = last = new Map(f.sections.flatMap((s) => s.fieldEntries).map((y) => [y.field.path, [y.field.title, y.fieldValue?.value ?? null]])); } catch { refused++; }
    });
    await site.goto(address, { waitUntil: 'domcontentloaded', timeout: 60000 }); await site.waitForSelector('[data-field-path] input', { timeout: 30000 }); await wait(1500);
    await site.evaluate(() => { const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); }; addEventListener('submit', stop, true); addEventListener('click', (e) => { if (e.target.closest?.('.ashby-application-form-submit-button')) stop(e); }, true); });
    const p = await c.open({ site, reply, info: 'First name: Test\nLast name: Applicant\nFull name: Test Applicant\nEmail: applypilot.test@example.com\nPhone: +63 912 345 6789\nCity: Manila\nCountry: Philippines' });
    console.log(`${address}\n   scan: ${(await p.press('scan')).split('\n')[0]}`); await p.press('generate'); await p.press('approveall'); t0 = Date.now();
    console.log(`   fill: ${(await p.press('fill')).split('\n')[0]} · ${((Date.now() - t0) / 1000).toFixed(1)} s`); await wait(2500);
    // One more change: its reply says what the server has after everything.
    const name = await site.$('[data-field-path="_systemfield_name"] input'); await name.click(); await name.type('x'); await site.keyboard.press('Tab'); await wait(2000);
    const title = (q) => log.map((x) => x.state?.get(q)?.[0]).find(Boolean) || q;
    const lost = [...sent].filter(([q, v]) => { const has = last?.get(q)?.[1]; return !last || !(flat(has) === flat(v) || (v && typeof v === 'object' && !Array.isArray(v) && has)); });
    if (args.includes('--log')) for (const x of log) console.log(`   ${x.asked} → ${x.replied ?? 'refused'} ${title(x.path).slice(0, 44)} ${JSON.stringify(x.value).slice(0, 70)}`);
    for (const [q, v] of lost) console.log(`   lost: ${title(q).slice(0, 60)}: sent ${JSON.stringify(v).slice(0, 90)}, the server has ${JSON.stringify(last?.get(q)?.[1] ?? null).slice(0, 90)}`);
    if (refused) console.log(`   ${refused} request(s) refused by the site: too many in a short time, so this run says nothing`);
    const several = [...sent.values()].filter((v) => Array.isArray(v) && v.length > 1).length; if (lost.length || !several || refused || p.errors.length) bad++;
    console.log(`${bad ? 'FAIL' : 'PASS'} ${log.length} requests, ${sent.size} questions, ${several} of them with several boxes: ${lost.length} lost on the server${p.errors.length ? ' · ' + p.errors.join(' | ') : ''}`);
  } finally { await c.close(); }
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e.message.split('\n')[0]); process.exit(2); });
