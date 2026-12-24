// v0.5.47: the rule for the language menu of a site, on every mixture of page header, what else stands in it, kind of menu and application.
// Each fix of v0.5.44 to v0.5.46 was right for its own pages and wrong for others nearby. Two things must hold:
// 1. no question about languages is ever hidden; 2. a menu in a header that is clearly the page's (navigation or logo in it, the
// application in <main> or a form of its own) gets no card.
// A run takes a sample. All pages, one ninth of them: node language-matrix.test.js all 0/9
const { page, fn } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const o = (...x) => x.map((t) => `<option>${t}</option>`).join('');
const logo = '<a href="/"><img alt="Logo"></a>', nav = '<nav><a href="/jobs">Jobs</a><a href="/about">About us</a></nav>', jd = '<h1>Backend Engineer</h1><p>We are looking for somebody who likes to build things.</p>', country = `<select aria-label="Country">${o('Germany', 'France')}</select>`;
const btn = (name, text, more = '') => `<button type="button" aria-haspopup="listbox" aria-expanded="false"${name ? ` aria-label="${name}"` : ''} ${more}>${text}</button>`;
const sel = (id, name, ...x) => `<div><label for="${id}">${name}</label><select id="${id}"><option value="">Select</option>${o(...x)}</select></div>`;
const radio = (id, name) => `<div><p>${name}</p><div role="radiogroup"><div><button type="button" role="radio" aria-checked="false" id="${id}y"></button><label for="${id}y">Yes</label></div><div><button type="button" role="radio" aria-checked="false" id="${id}n"></button><label for="${id}n">No</label></div></div></div>`;
const native = (n, name) => `<fieldset><legend>${name}</legend><label><input type="radio" name="${n}" value="y">Yes</label><label><input type="radio" name="${n}" value="n">No</label></fieldset>`;
const drawn = (n, name) => `<fieldset><legend>${name}</legend><input type="radio" name="${n}" id="${n}1" data-ap-hidden><label for="${n}1">Remote</label><input type="radio" name="${n}" id="${n}2" data-ap-hidden><label for="${n}2">Office</label></fieldset>`;
const typed = '<div><label for="fn">First name</label><input id="fn"></div><div><label for="em">Email</label><input id="em" type="email"></div><div><label for="cv">CV</label><input id="cv" type="file"></div>', step = sel('np', 'Notice period', 'None', '1 month') + native('d', 'Can you drive?');
const form = (x) => `<form>${x}<button>Send</button></form>`, main = (x) => `<main>${x}</main>`, popup = (x) => `<div role="dialog" aria-modal="true">${x}</div>`;
// ---- the menu of the site
const BODIES = {
  'text boxes in the main part': main(form(typed)), 'lists and choices in the main part': main(form(step)), 'one list in the main part': main(sel('np', 'Notice period', 'None', '1 month')), 'one text box in the main part': main(form('<label for="fn">First name</label><input id="fn">')),
  'Yes / No buttons in the main part': main('<p>Do you have a driving licence?</p><button type="button">Yes</button><button type="button">No</button>'), 'choices drawn as labels': main(drawn('w', 'Where?')), 'choices of Radix': main(radio('v', 'Do you need a visa?')), 'tick boxes': main('<p>Which tools do you know?</p><label><input type="checkbox">Python</label><label><input type="checkbox">Java</label>'),
  'a form with text boxes': form(typed), 'a form with lists and choices': form(step), 'a popup with text boxes': main(jd) + popup(typed), 'a popup with lists and choices': main(jd) + popup(step), 'the application in the footer': `<div>${jd}</div><footer>${form(typed)}</footer>`, 'the application in a second header': `<header class="hero">${form(typed)}</header><div>${jd}</div>`,
};
const BESIDE = {
  'the logo': logo, 'the navigation': nav, 'both': logo + nav, 'a job search': logo + '<form class="job-search"><input name="q"><select aria-label="Category"><option>All</option></select></form>', 'a job search with a CV': logo + '<form class="job-search"><input name="q"><input type="file" name="cv"></form>', 'a search dropdown': logo + '<div role="search"><input role="combobox" aria-expanded="false" placeholder="Search jobs"></div>',
  'a list of countries': logo + country, 'a dark mode switch': logo + '<label><input type="checkbox">Dark mode</label>', 'a log-in': logo + '<form action="/login"><input type="email" aria-label="E-mail"><input type="password" aria-label="Password"><button>Log in</button></form>', 'a newsletter': logo + '<form><input type="email" aria-label="Newsletter"></form>', 'a hidden menu switch': logo + '<input type="checkbox" id="tg" data-ap-hidden><label for="tg">Menu</label>',
};
const MENUS = { 'a list': `<select data-x aria-label="Language">${o('English', 'Deutsch')}</select>`, 'a list in a form': `<form action="/i18n/setlang/"><select data-x name="language">${o('English', 'Deutsch')}</select><input type="submit" value="Go"></form>`, 'a button': btn('Select language', 'EN', 'data-x'), 'a button without a name': btn('', 'English', 'data-x'), 'a text box': '<div><input data-x type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-label="Site language" value="English"></div>' };
const BARS = { 'header with a role': (x) => `<header role="banner">${x}</header>`, header: (x) => `<header>${x}</header>`, 'a <div> with a role': (x) => `<div role="banner">${x}</div>` };
// ---- the application, or a step of it, in the header of the page: the language is one of its questions
const ASKED = { 'a button': `<div><p>Language</p>${btn('Language', 'English', 'data-x')}</div>`, 'a list': `<div><label for="ql">Language</label><select data-x id="ql">${o('English', 'German')}</select></div>`, 'a button without a name': `<div class="field"><p>Preferred language</p>${btn('', 'English', 'data-x')}</div>`, 'Radix': '<div><p>Language</p><button type="button" role="combobox" aria-expanded="false" aria-label="Language" data-x>English</button></div>' };
const WITH = {
  'a list': sel('np', 'Notice period', 'None', '1 month'), 'a button': `<p>Notice period</p>${btn('Notice period', 'Select')}`, 'a list named research_area': `<label for="r">Field</label><select id="r" name="research_area">${o('Biology', 'Physics')}</select>`, 'a dropdown that says "Search…"': '<label for="r">Position</label><input id="r" role="combobox" aria-expanded="false" placeholder="Search…">',
  'Ant Design': '<div class="ant-select ant-select-show-search"><span class="ant-select-selection-search"><input id="pos" type="search" role="combobox" aria-expanded="false" aria-label="Position" class="ant-select-selection-search-input"></span></div>', 'vue-select': '<div class="v-select vs--single vs--searchable"><div role="combobox" aria-expanded="false" aria-label="Position" class="vs__dropdown-toggle"><input type="search" class="vs__search" aria-label="Search for option"></div></div>',
  'Yes / No buttons': '<p>Do you have a driving licence?</p><button type="button">Yes</button><button type="button">No</button>', 'choices of Radix': radio('v', 'Do you need a visa?'), 'plain choices': native('d', 'Can you drive?'), 'a tick box': '<label><input type="checkbox">I am over 18</label>', 'a text box': '<label for="em">Email</label><input id="em" type="email">', 'text boxes': typed,
  'nothing: asked in a sentence': '<h2>Which language should we interview you in?</h2>', 'nothing: marked with a star': '<p>Language *</p>',
};
const BELOW = {
  nothing: '', 'the job in the main part': main(jd), 'the job': `<div>${jd}</div>`, 'a newsletter in the footer': '<footer><form><input type="email" aria-label="Newsletter"></form></footer>', 'lists in the footer': `<footer>${country}<select aria-label="Currency">${o('EUR', 'USD')}</select></footer>`, 'a cookie notice': '<div id="cookie-banner"><label><input type="checkbox">Statistics</label><label><input type="checkbox">Marketing</label><button>OK</button></div>',
  'a search': main('<form class="job-search"><input name="q" placeholder="Search jobs"><select aria-label="Category"><option>All</option></select></form>'), 'a job alert': main(jd + '<form><input type="email" aria-label="Get job alerts"></form>'), 'the order of a list': main(`<label for="so">Sort by</label><select id="so">${o('Date', 'Name')}</select>`),
};
const HERO = { header: (x, b) => `<header class="hero">${x}</header>${b}`, 'header with a role': (x, b) => `<header role="banner" class="hero">${x}</header>${b}` }, ABOVE = { nothing: '', 'the logo': logo, 'the navigation': nav, both: logo + nav, 'the logo and countries': logo + country }, WRAP = { 'a form': form, 'no form': (y) => `<div>${y}<button type="button">Next</button></div>` };
const every = (...sets) => sets.reduce((all, set) => all.flatMap((k) => Object.entries(set).map(([n, v]) => [...k, [n, v]])), [[]]);
const menus = every(BARS, BESIDE, MENUS, BODIES).map((k) => { const [bar, x, m, b] = k.map((y) => y[1]); return [k.map((y) => y[0]), bar(x + m) + b]; });
const questions = every(HERO, ABOVE, WRAP, ASKED, WITH, BELOW).map((k) => { const [bar, x, wrap, q, w, b] = k.map((y) => y[1]); return [k.map((y) => y[0]), bar(x + wrap(/^nothing/.test(k[4][0]) ? w + q : q + w), b)]; });
(async () => {
  const all = process.argv[2] === 'all', [n, of] = all ? (process.argv[3] || '0/1').split('/').map(Number) : [0, 1], shadow = '(' + fn('shadowDom') + ')()', scan = '(' + fn('pageAgent') + ')("scan",true)';
  // The sample walks through the list in steps that share no factor with it, so that every value of every set occurs.
  const pick = (list, size) => (all ? list.filter((_, i) => i % of === n) : Array.from({ length: size }, (_, i) => list[(i * 7919) % list.length]));
  for (const [title, list, card] of [['the menu of the site has no card', pick(menus, 150), false], ['the question about languages has its card', pick(questions, 250), true]]) {
    const wrong = [];
    for (const [k, html] of list) { const w = page(`<!doctype html><html lang="en"><body>${html}</body></html>`, 'https://jobs.example.com/1'); w.eval(shadow); await w.eval(scan); if (w.document.querySelector('[data-x]').hasAttribute('data-applypilot') !== card) wrong.push(k.join(' · ')); w.close(); }
    ok(!wrong.length, `${title}: ${list.length - wrong.length} of ${list.length} pages${wrong.length ? '\n     ' + wrong.slice(0, 8).join('\n     ') : ''}`);
  }
  console.log(bad ? `\n${bad} language-matrix test(s) FAILED` : '\nAll language-matrix tests passed'); process.exit(bad ? 1 : 0);
})();
