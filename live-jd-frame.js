// Live check (network + local Chrome): "Scan job description" on a company page that shows the job posting inside an
// embedded applicant-system frame. Runs the real jdProbe in every frame and the real jdCompose. Read-only: nothing is filled or submitted.
// Usage: node live-jd-frame.js   Env: CHROME_PATH, PAGE_URL, EXPECT_TITLE, HOST_RESOLVER_RULES
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path');
const src = fs.readFileSync(process.argv[2] || path.join(require('./ext'), 'panel.js'), 'utf8');
const cut = (from, to) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));
const probe = cut('function jdProbe()', '// A heading that names the careers page');
const { jdCompose } = eval('(() => {' + cut('const PAGE_HEADING', '// The job title read from the job posting') + '; return { jdCompose }; })()');
(async () => {
  const rules = process.env.HOST_RESOLVER_RULES;
  const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: fs.mkdtempSync(path.join(require('os').tmpdir(), 'applypilot-live-')), args: ['--no-first-run', ...(rules ? ['--host-resolver-rules=' + rules] : [])] });
  const p = await b.newPage(); await p.setViewport({ width: 1500, height: 1000 });
  await p.goto(process.env.PAGE_URL || 'https://www.pippintitle.com/careers/?gh_jid=6300795004', { waitUntil: 'networkidle2', timeout: 90000 });
  await new Promise(r => setTimeout(r, 4000));
  const out = [];
  for (const f of p.frames()) { try { out.push({ main: f === p.mainFrame(), result: await f.evaluate('(' + probe + ')()') }); } catch (e) { console.log('frame not read:', f.url().slice(0, 80), e.message.slice(0, 60)); } }
  const top = out.find(x => x.main).result, frames = out.filter(x => !x.main).map(x => x.result);
  for (const x of out) console.log(x.main ? 'TOP  ' : 'FRAME', x.result.url.slice(0, 70).padEnd(71), 'h1:', JSON.stringify(x.result.heading), 'text:', x.result.text.trim().length);
  const before = top.title + '\n' + top.url + '\n' + top.text; const r = jdCompose(top, frames);
  console.log('heading:', JSON.stringify(r.heading), '| first lines:', JSON.stringify(r.jd.split('\n').slice(0, 3)));
  let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
  const want = process.env.EXPECT_TITLE || 'Senior Frontend Engineer (Angular, TypeScript)';
  ok(!/Must-have qualifications/i.test(before), 'the page alone holds no job posting (the old scan)');
  ok(r.heading === want, 'job title read from the embedded posting: ' + r.heading);
  ok(/Must-have qualifications/i.test(r.jd) && /Angular/.test(r.jd), 'the job posting is in the saved job description');
  await b.close(); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error('ERR', e.message); process.exit(2); });
