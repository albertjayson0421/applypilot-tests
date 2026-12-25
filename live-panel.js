// The real panel beside a real application form in one Chrome: Scan form, a second scan (the names must be the same), Generate (test answers, no
// AI), Approve all, Fill, Scan form. Found what neither jsdom nor live-matrix.js had shown: a name that changed because the scan had opened the
// dropdown beside the box (Zoho Recruit, v0.5.49).
// NEVER submits: Submit is not pressed, submitting is blocked in the page, and after the form is open no button of the site is clicked by hand.
//   node live-panel.js greenhouse                                        a platform of live-matrix.js, one at a time
//   node live-panel.js --url <address> [--click "i.?m interested"]       one form; --click: the button that opens it (a pattern)
//   APPLYPILOT_DIR=<folder> node live-panel.js …                         the same with an older copy, to compare
const { fn } = require('./lib/page'), { start } = require('./lib/chrome-panel'), M = require('./live-matrix.js');
const args = process.argv.slice(2), opt = (k) => (args.includes('--' + k) ? args[args.indexOf('--' + k) + 1] : ''), url = opt('url'), name = url ? new URL(url).host : args[0];
const platform = M.PLATFORMS.find((p) => p.name === name), flat = (t) => String(t).replace(/\n/g, ' | ').slice(0, 330), wait = (ms) => new Promise((r) => setTimeout(r, ms));
if (!url && !platform) { console.log('Usage: node live-panel.js <' + M.PLATFORMS.map((p) => p.name).join('|') + '> or --url <address> [--click <pattern>]'); process.exit(1); }
const block = () => { const no = () => { window.__submits = (window.__submits || 0) + 1; }; addEventListener('submit', (e) => { e.preventDefault(); e.stopImmediatePropagation(); no(); }, true); HTMLFormElement.prototype.submit = HTMLFormElement.prototype.requestSubmit = no; };
const reply = (f) => { const o = (f.options || []).filter((x) => !/^(select|choose|please select|--|none)\b/i.test(x.label || '')); return o.length ? (f.type === 'checkbox-group' ? [o[0].value] : o[0].value) : f.type === 'checkbox' ? '' : M.testValue(f); };
const info = 'First name: Test\nLast name: Applicant\nFull name: Test Applicant\nEmail: applypilot.test@example.com\nPhone: +63 912 345 6789\nCity: Manila\nCountry: Philippines\nLinkedIn: https://www.linkedin.com/in/applypilot-test';
(async () => {
  const c = await start(); let bad = 0;
  try {
    const site = await c.browser.newPage({ type: 'window' }); await site.setUserAgent(M.UA); await site.setViewport({ width: 1300, height: 1000 });
    const target = url ? { url, click: opt('click') || 'apply' } : await platform.discover();
    const { fr } = await M.openForm(site, { discover: async () => target }); await wait(4000); // late parts of the form: uploads, lists
    for (const f of site.frames()) await f.evaluate(block).catch(() => {});
    const p = await c.open({ site, reply, info }); console.log('== ' + name + '  ' + fr.url().slice(0, 150));
    console.log('   scan:     ' + flat(await p.press('scan')));
    const first = (await p.cards()).map((x) => x.question), plain = first.map((q) => q.replace(/\(slider.*\)$/, '(range)'));
    await p.run(fn('shadowDom'), [], fr); const again = (await p.run(fn('pageAgent'), ['scan', true], fr)).fields.map((f) => f.question + ' (' + f.type + ')');
    const odd = [...plain.filter((q) => !again.includes(q)).map((q) => '- ' + q), ...again.filter((q) => !plain.includes(q)).map((q) => '+ ' + q)]; if (odd.length) bad++;
    console.log('   second scan, same names: ' + (odd.length ? 'NO\n     ' + odd.map((q) => q.slice(0, 110)).join('\n     ') : 'yes, ' + first.length));
    console.log('   generate: ' + flat(await p.press('generate'))); await p.press('approveall'); console.log('   fill:     ' + flat(await p.press('fill')));
    p.fills.forEach((r, i) => { for (const [q, x] of r) if (x !== 'Filled') { bad++; console.log('   attempt ' + (i + 1) + ': ' + q.slice(0, 70) + ' → ' + x); } });
    await p.press('scan'); const last = (await p.cards()).map((x) => x.question);
    for (const q of first) if (!last.includes(q)) console.log('   gone after the fill: ' + q.slice(0, 110)); for (const q of last) if (!first.includes(q)) console.log('   new after the fill:  ' + q.slice(0, 110));
    if (p.errors.length) { bad++; console.log('   script errors: ' + p.errors.join(' ; ')); }
    console.log('   submits: ' + (await fr.evaluate(() => window.__submits || 0).catch(() => '?')) + ' · ' + (bad ? 'LOOK AT THE LINES ABOVE' : 'OK'));
  } finally { await c.close(); }
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('ERR ' + name + ': ' + e.message.split('\n')[0]); process.exit(2); });
