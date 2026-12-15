// Shared helpers: pull injected functions out of panel.js and run them on HTML in jsdom.
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const ext = require('../ext');

function source() { return fs.readFileSync(path.join(ext, 'panel.js'), 'utf8'); }

// Source text of a top-level injected function from panel.js.
function fn(name) {
  const src = source();
  // scanPage and fillPage live inside pageAgent (the one function injected into the page): return a caller for each.
  if (name === 'scanPage') return 'async function scanPage(){return (' + fn('pageAgent') + ")('scan');}";
  if (name === 'fillPage') return 'async function fillPage(...a){return (' + fn('pageAgent') + ")('fill',...a);}";
  const start = src.search(new RegExp('^(?:async )?function ' + name + '\\(', 'm'));
  if (start < 0) throw Error(name + ' not found in panel.js');
  if (name === 'pageAgent') { const last = src.indexOf('fillPage(...agentArgs)', start); if (last < 0) throw Error('pageAgent has no end in panel.js'); return src.slice(start, src.indexOf('}', last) + 1).trim(); }
  // A function written on one line ends on that line; a formatted one ends at the first "}" in column 0.
  const eol = src.indexOf('\n', start);
  if (src[eol - 1] === '}' || src.slice(eol - 2, eol) === '}\r') return src.slice(start, eol).trim();
  const close = src.indexOf('\n}', start);
  if (close < 0) throw Error(name + ' has no end in panel.js');
  return src.slice(start, close + 2).trim();
}

// jsdom page that approximates Chrome layout: elements marked data-ap-hidden (by the report snapshot),
// [hidden], inline display:none and hidden inputs have no client rects; everything else is "visible".
function page(html, url) {
  const dom = new JSDOM(html, { url: url || 'https://example.com/apply', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  Object.defineProperty(w.HTMLElement.prototype, 'innerText', { get() { if (!this.querySelector('svg,style,script')) return this.textContent; const c = this.cloneNode(true); c.querySelectorAll('svg,style,script').forEach(x => x.remove()); return c.textContent; }, set(v) { this.textContent = v; }, configurable: true });
  w.Element.prototype.getClientRects = function () {
    if (!this.isConnected) return [];
    if (this.closest('[data-ap-hidden],[hidden],[style*="display: none"],[style*="display:none"]')) return [];
    if (this.tagName === 'INPUT' && this.type === 'hidden') return [];
    return [{ width: 10, height: 10, top: 0, left: 0, right: 10, bottom: 10 }];
  };
  // Report snapshots store shadow roots as <template shadowrootmode="open">; jsdom does not attach those itself.
  const upgrade = root => { for (const t of [...root.querySelectorAll('template[shadowrootmode]')]) { const host = t.parentElement || (t.parentNode && t.parentNode.host); if (!host || host.shadowRoot) continue; const s = host.attachShadow({ mode: 'open' }); s.append(t.content); t.remove(); upgrade(s); } };
  upgrade(w.document);
  w.Element.prototype.scrollIntoView = function () {};
  if (!w.CSS) w.CSS = { escape: v => String(v).replace(/^(\d)/, '\\3$1 ').replace(/[^\w-]/g, c => '\\' + c) };
  return w;
}

// Compact, stable summary of a scan used by fixtures.
const summary = fields => fields.map(f => ({ question: f.question, type: f.type, required: !!f.required, existing: !!f.existing, manual: !!f.manual, options: (f.options || []).length }));

async function scanHtml(html, url) {
  const w = page(html, url);
  // Same order as the extension's run(): the shadow DOM bridge is injected before every injected function.
  w.eval('(' + fn('shadowDom') + ')')();
  const r = await w.eval('(' + fn('scanPage') + ')')();
  w.close();
  return r;
}

module.exports = { source, fn, page, summary, scanHtml };
