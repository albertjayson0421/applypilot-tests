// v0.5.44: the menu that switches the language of the site itself (Personio, in the page header: "Select language, current: English") was
// listed as a question of the application, and Scan form opened it. Real questions about languages stay, whatever they are called.
const { page, fn } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const list = (r) => r.fields.map((f) => f.type + ': ' + f.question + (f.existing ? ' = ' + f.existingValue : '')).join(' | ') || 'nothing';
const open = async (html, lang = 'en', on) => {
  const w = page(`<!doctype html><html${lang ? ` lang="${lang}"` : ''}><body>${html}</body></html>`, 'https://jobs.example.com/job/1'); on?.(w, w.document);
  return { w, d: w.document, scan: (quick) => w.eval('(' + fn('scanPage') + ')')(quick) };
};
const S = '<svg><path d="M0 0"></path></svg>', opts = (...x) => x.map((o) => `<option>${o}</option>`).join('');
// Personio: a React page without any <form> element.
const personio = (label, value, wrap) => wrap(`<div class="locale-display language-selector"><button type="button" role="combobox" aria-expanded="false" aria-autocomplete="none" dir="ltr" data-state="closed" class="LocaleSwitcher_selectTrigger__ZP9Vo select-trigger dropdown-menu" aria-label="${label}"><span style="pointer-events:none"><div class="LocaleSwitcher_localeDisplay__3DBNo dropdown-item"><span class="LocaleSwitcher_localeCode__xHGQ8">${value}</span></div></span><span aria-hidden="true">${S}</span></button></div>`);
const header = (x) => `<header role="banner" class="Header_header__MwWvM"><div class="Header_headerContent__4dgi7"><div class="Header_localeSwitcher__HIUMO">${x}</div></div></header>`, iframe = (x) => `<div class="Layout_iframeLocaleSwitcher__7HK74">${x}</div>`;
const fields = '<div><label for="fn">First name</label><input id="fn"></div><div><label for="lv">Please indicate your German language proficiency level</label><select id="lv"><option value="">Select</option><option>A1</option><option>B2</option></select></div><div><label for="em">Email</label><input id="em" type="email"></div>';
const form = (x = '') => `<form>${fields}${x}<button type="submit">Send</button></form>`;
const REAL = /First name|German language proficiency|Email/;
const menus = {
  'Personio, in the page header': ['en', personio('Select language, current: English', 'English', header) + `<main>${fields}</main>`],
  'Personio in German': ['de', personio('Sprache auswählen, aktuell: Deutsch', 'Deutsch', header) + `<main>${fields}</main>`],
  'Personio inside another page, without a header': ['en', personio('Select language, current: English', 'English', iframe) + `<main>${fields}</main>`],
  'a list in the navigation': ['en', `<nav><ul><li><a href="/">Jobs</a></li><li><select name="lang"><option value="en" selected>English</option><option value="de">Deutsch</option></select></li></ul></nav>${form()}`],
  'a small form of its own in the footer': ['fr', `${form()}<footer><form class="language-form"><label for="lg">Language</label><select id="lg">${opts('Français', 'English')}</select><button>Go</button></form></footer>`],
  'a globe without a text, before the form': ['en', `<div class="top"><div class="language-switcher"><button type="button" aria-haspopup="listbox" aria-expanded="false" aria-label="Select language">${S}</button></div></div>${form()}`],
  'a page that is one big form': ['en', `<form id="aspnetForm"><header><label for="dd">Language:</label><select id="dd">${opts('English (US)', 'Español')}</select></header>${fields}<button type="submit">Send</button></form>`],
  'a page without a lang mark': ['', `<header><button type="button" aria-haspopup="listbox" aria-expanded="false" aria-label="Change language">EN</button></header>${form()}`],
  'a menu that only shows the code': ['en-US', `<div role="banner"><div role="combobox" tabindex="0" aria-haspopup="listbox" aria-expanded="false">EN</div></div>${form()}`],
};
const questions = {
  'asked in the form, answered with the language of the page': [form(`<div><label for="q">Language</label><select id="q">${opts('English', 'German')}</select></div><div><label for="z">City</label><input id="z"></div>`), /^Language$/],
  'the first question of a page without a form element': [`<div><label for="q">Language</label><select id="q"><option value="">Select</option>${opts('English', 'German')}</select></div>${fields}`, /^Language$/],
  'required': [`<div class="language-select"><label for="q">Select language</label><select id="q" required>${opts('English', 'German')}</select></div>${fields}`, /^Select language$/],
  'the last question, a button that shows a prompt': [`${fields}<div class="language-select"><label>Select your language</label><div><button type="button" aria-haspopup="listbox" aria-expanded="false">Select</button></div></div>`, /^Select your language$/],
  'the last question, with a label and already set to the language of the page': [`${fields}<div class="language-select"><label for="q">Language</label><select id="q">${opts('English', 'German')}</select></div>`, /^Language$/],
  'about the preferred language': [`${fields}<div class="language-picker"><label for="q">Preferred language</label><select id="q">${opts('English', 'German')}</select></div><div><label for="z">City</label><input id="z"></div>`, /^Preferred language$/],
  'which languages someone speaks': [`<div><label for="q">Which languages do you speak?</label><input id="q" role="combobox" aria-haspopup="listbox" aria-expanded="false" type="text"></div>${fields}`, /^Which languages/],
  'under a heading in a card of the form': [form(`<section><header><h3>Languages</h3></header><div><label for="q">Language</label><select id="q">${opts('English', 'German')}</select><label for="p">Proficiency</label><select id="p">${opts('Basic', 'Fluent')}</select></div></section>`), /^Language$/],
  'in a form that stands in the page header': [`<header class="hero"><div><label for="q">Language</label><select id="q"><option value="">Select</option>${opts('English', 'German')}</select></div>${fields}</header>`, /^Language$/],
  'before the form starts': [`<div><label for="q">Location of Residence and Language:</label><select id="q"><option value="">Select</option><option>All Locations (English)</option></select></div>`, /^Location of Residence and Language/],
};
(async () => {
  for (const [n, [lang, html]] of Object.entries(menus)) {
    const { scan, d } = await open(html, lang, (w, d) => { w.touched = 0; for (const t of ['keydown', 'mousedown', 'pointerdown', 'click']) d.addEventListener(t, () => w.touched++, true); });
    const r = await scan(); ok(r.fields.length === 3 && r.fields.every((f) => REAL.test(f.question)), `no card for the language menu of the site: ${n} (${list(r)})`);
    if (/Personio, /.test(n)) ok(!d.defaultView.touched, 'and Scan form does not open it (' + d.defaultView.touched + ' key presses or clicks)');
  }
  for (const [n, [html, q]] of Object.entries(questions)) { const { scan } = await open(html); const r = await scan(); ok(r.fields.some((f) => q.test(f.question)), `a question about languages stays: ${n} (${list(r)})`); }
  { // A question that was listed stays listed when its answer is the language of the page.
    const { scan, d } = await open(questions['the first question of a page without a form element'][0]); await scan(); d.getElementById('q').value = 'English';
    const r = await scan(true); ok(r.fields.some((f) => f.question === 'Language' && f.existingValue), 'also after it was answered: ' + list(r));
  }
  console.log(bad ? `\n${bad} site-language test(s) FAILED` : '\nAll site-language tests passed'); process.exit(bad ? 1 : 0);
})();
