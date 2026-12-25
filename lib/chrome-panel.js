// The real panel (panel.html with its scripts) and a real page side by side in one headless Chrome, for what jsdom cannot tell: layout, line
// breaks between blocks, fading, navigation. Functions for the page run in an isolated world of it, as Chrome runs them for an extension.
// AI replies come from `reply(field)`. Nothing leaves this computer, unless a test opens a website itself.
const puppeteer = require('puppeteer-core'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const dir = path.resolve(require('../ext'));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// What the panel page gets instead of Chrome's functions for extensions (runs in the panel page).
const chromeStub = (saved) => {
  const store = JSON.parse(saved), copy = (x) => JSON.parse(JSON.stringify(x)), none = { addListener() {} };
  window.__store = store;
  const value = {
    storage: {
      local: {
        get: async (k) => copy(Object.fromEntries([].concat(k || Object.keys(store)).filter((x) => x in store).map((x) => [x, store[x]]))),
        set: async (o) => void Object.assign(store, copy(o)),
        remove: async (k) => [].concat(k).forEach((x) => delete store[x]),
        clear: async () => Object.keys(store).forEach((x) => delete store[x]),
        setAccessLevel: async () => {},
      },
      onChanged: none,
    },
    permissions: { contains: async () => true, request: async () => true },
    tabs: { query: async () => JSON.parse(await window.__bridge('tab', '')), create: async () => {}, onUpdated: none, onActivated: none },
    scripting: {
      executeScript: async ({ target, func, args = [] }) => {
        const r = JSON.parse(await window.__bridge('run', JSON.stringify({ target, func: String(func), args })));
        if (r.error) throw Error(r.error);
        return r.list;
      },
    },
    downloads: { download: async () => 1 },
    runtime: { getManifest: () => ({ version: '9.9.9' }) },
  };
  Object.defineProperty(window, 'chrome', { configurable: true, value });
  window.fetch = async (u, opt = {}) =>
    new Response(await window.__bridge('ai', String(opt.body || '{}')), { status: 200, headers: { 'content-type': 'application/json' } });
};
// Pages of this computer load in less than two seconds. In 2 of 16 runs of tick-order.test.js Chrome did not get to the end of one; the reason is not
// known. It is opened once more, and stderr tells how far it was and what the server had got until then.
const asked = [];
const load = async (page, address) => {
  try { await page.goto(address, { waitUntil: 'load', timeout: 10000 }); } catch (e) {
    if (!/timeout/i.test(e.message)) throw e;
    const at = await Promise.race([page.evaluate(() => document.readyState + ' ' + location.pathname).catch((x) => x.message), wait(1000).then(() => 'no answer')]); console.error('LOAD ' + address + ' hung at: ' + at + ' · server: ' + asked.slice(-12).map(([t, u, done]) => ((Date.now() - t) / 1000).toFixed(1) + ' s ago ' + u + (done ? '' : ' (not answered)')).join(', '));
    await page.goto(address, { waitUntil: 'load', timeout: 20000 });
  }
};
// pages: { '/apply': '<!doctype html>…' }, served beside the panel on this computer. /reply/600 there answers after 600 ms, as the server of a site; /track/600 does the same.
async function start(pages = {}) {
  const server = http.createServer((req, res) => {
    const entry = [Date.now(), req.url.slice(0, 40), false]; asked.push(entry); if (asked.length > 40) asked.shift(); res.on('finish', () => { entry[2] = true; });
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname), file = path.join(dir, p.replace(/^\/panel\//, ''));
    if (/^\/(?:reply|track)\/\d+$/.test(p)) return void setTimeout(() => { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{}'); }, Number(p.split('/')[2]));
    if (Object.hasOwn(pages, p)) { res.writeHead(200, { 'content-type': MIME['.html'] }); return res.end(pages[p]); }
    if (!p.startsWith('/panel/') || !file.startsWith(dir + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ap-cp-')), args: ['--no-first-run', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
  // say(question): what the user answers to a question of the panel. site: a page that is open already (live checks). store: more that the panel has saved.
  const open = async ({ url, site, reply = () => 'x', info = 'First name: Jane\nEmail: jane.doe@example.com', jd = 'Senior Engineer at Acme. ' + 'We build things. '.repeat(20), settings = {}, store = {}, say = () => true } = {}) => {
    const p = { asked: [], errors: [], calls: 0, fills: [] }; // fills: [question, result] of every fill, also of the second try
    p.site = site || (await browser.newPage({ type: 'window' })); p.panel = await browser.newPage({ type: 'window' });
    p.site.on('dialog', (d) => d.accept().catch(() => {}));
    p.panel.on('dialog', (d) => { p.asked.push(d.message()); (p.say ?? say)(d.message()) ? d.accept() : d.dismiss(); });
    p.panel.on('pageerror', (e) => p.errors.push('panel: ' + e.message));
    for (const x of [p.site, p.panel]) await (await x.createCDPSession()).send('Emulation.setFocusEmulationEnabled', { enabled: true });
    const ids = new Map(), id = (f) => (f === p.site.mainFrame() ? 0 : ids.get(f) || (ids.set(f, ids.size + 1), ids.size));
    const run = async ({ target, func, args }) => {
      const all = p.site.frames(), frames = target.allFrames ? all : target.frameIds ? all.filter((f) => target.frameIds.includes(id(f))) : [p.site.mainFrame()], list = [];
      if (!frames.length) return { error: 'No frame with id ' + target.frameIds + ' in tab with id 1.' };
      for (const f of frames) {
        try {
          const { executionContextId } = await f.client.send('Page.createIsolatedWorld', { frameId: f._id, worldName: 'applypilot' });
          const r = await f.client.send('Runtime.evaluate', { expression: `(${func})(${args.map((x) => JSON.stringify(x ?? null)).join(',')})`, contextId: executionContextId, awaitPromise: true, returnByValue: true });
          // Chrome hands over null when the function threw.
          if (r.exceptionDetails) p.errors.push('page: ' + String(r.exceptionDetails.exception?.description || r.exceptionDetails.text).slice(0, 300));
          list.push({ frameId: id(f), result: r.exceptionDetails ? null : r.result.value ?? null });
          if (args[0] === 'fill' && Array.isArray(r.result?.value)) p.fills.push(args[1].map((x, i) => [x.question, r.result.value[i]]));
        } catch {
          if (!target.allFrames || f === p.site.mainFrame()) return { error: 'Frame with ID ' + id(f) + ' was removed.' };
        }
      }
      return { list };
    };
    await p.panel.exposeFunction('__bridge', async (kind, data) => {
      if (kind === 'tab') return JSON.stringify([{ id: 1, url: p.site.url(), title: await p.site.title().catch(() => '') }]);
      if (kind === 'run') return JSON.stringify(await run(JSON.parse(data)));
      p.calls++;
      const fields = JSON.parse(JSON.parse(data).messages.at(-1).content).fields || [];
      return JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fields.map((f) => ({ id: f.id, value: reply(f) }))) } }] });
    });
    await p.panel.evaluateOnNewDocument(chromeStub, JSON.stringify({ jd, settings: { endpoint: 'https://ai.example/v1/chat/completions', model: 'test/model', key: 'k', consent: true, ...settings }, profile: { info, resume: '' }, memory: { facts: {}, knowledge: [] }, ...store }));
    if (url) await load(p.site, new URL(url, base).href);
    await load(p.panel, base + '/panel/panel.html'); await wait(300);
    p.st = () => p.panel.evaluate(() => document.getElementById('status').textContent);
    p.idle = async (timeout = 90000) => { await wait(150); await p.panel.waitForFunction(() => document.getElementById('spinner').hidden, { timeout, polling: 100 }); };
    p.press = async (button) => { await p.panel.evaluate((x) => document.getElementById(x).click(), button); await p.idle(); return p.st(); };
    p.cards = () => p.panel.evaluate(() => [...document.getElementById('fields').children].map((c, i) => ({ i, question: c.querySelector('strong')?.textContent || '', note: c.querySelector('.note')?.textContent || '' })));
    p.submitted = () => p.panel.evaluate(() => window.__store.submitted || []);
    // Waits until the status matches; gives the last status.
    p.until = async (re, ms) => { let t = ''; for (const end = Date.now() + ms; Date.now() < end; await wait(250)) if (re.test((t = await p.st()))) break; return t; };
    // A function in the page or in one of its frames, as the panel runs it: p.run(source, [arguments], frame).
    p.run = async (func, args = [], frame) => { const r = await run({ target: frame && id(frame) ? { frameIds: [id(frame)] } : {}, func: String(func), args }); if (r.error) throw Error(r.error); return r.list[0].result; };
    p.close = async () => { await p.panel.close().catch(() => {}); if (!site) await p.site.close().catch(() => {}); };
    return p;
  };
  return { open, base, browser, close: async () => { await browser.close().catch(() => {}); server.close(); server.closeAllConnections?.(); } };
}
module.exports = { start, wait };
