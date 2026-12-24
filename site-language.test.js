// v0.5.44: the menu that switches the language of the site itself (Personio, in the page header: "Select language, current: English") was
// listed as a question of the application, and Scan form opened it.
// v0.5.45: the first rule went by the place of the menu among the fields and hid real questions on many forms. Left out is now only a menu
// in the page's own header, navigation or footer, and one that calls itself a language switcher. In any doubt it is listed.
// v0.5.46: v0.5.45 still hid the question when the whole application, with nothing but dropdowns, stands in the page header.
// v0.5.47: the menu was still listed on a step with nothing to type in, on the page of a job, and when the application stands in the footer
// or a second header; and the question was still hidden beside a dropdown that mentions "search". (All mixtures: language-matrix.test.js.)
const { page, fn } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const list = (r) => r.fields.map((f) => f.type + ': ' + f.question + (f.existing ? ' = ' + f.existingValue : '')).join(' | ') || 'nothing';
const open = (html, lang = 'en') => {
  const w = page(`<!doctype html><html${lang ? ` lang="${lang}"` : ''}><body>${html}</body></html>`, 'https://jobs.example.com/job/1'), d = w.document;
  w.touched = 0; for (const t of ['keydown', 'mousedown', 'pointerdown', 'click']) d.addEventListener(t, () => w.touched++, true);
  w.eval('(' + fn('shadowDom') + ')()');
  return { w, d, scan: () => w.eval('(' + fn('scanPage') + ')')(), fill: (items) => w.eval('(' + fn('fillPage') + ')')(items, w.location.href), copy: () => w.eval('(' + fn('snapshotForm') + ')')([], []) };
};
const S = '<svg><path d="M0 0"></path></svg>', opts = (...x) => x.map((o) => `<option>${o}</option>`).join(''), root = (h) => `<template shadowrootmode="open">${h}</template>`;
const btn = (name, text, more = '') => `<button type="button" aria-haspopup="listbox" aria-expanded="false"${name ? ` aria-label="${name}"` : ''} ${more}>${text}</button>`;
const combo = (name, text, more = '') => `<button type="button" role="combobox" aria-expanded="false"${name ? ` aria-label="${name}"` : ''} ${more}>${text}</button>`;
// Personio: a React page without any <form> element.
const personio = (label, value, wrap, more = '') => wrap(`<div class="locale-display language-selector"><button type="button" role="combobox" aria-expanded="false" aria-autocomplete="none" dir="ltr" data-state="closed" class="LocaleSwitcher_selectTrigger__ZP9Vo select-trigger dropdown-menu" aria-label="${label}" ${more}><span style="pointer-events:none"><div class="LocaleSwitcher_localeDisplay__3DBNo dropdown-item"><span class="LocaleSwitcher_localeCode__xHGQ8">${value}</span></div></span><span aria-hidden="true">${S}</span></button></div>`);
const header = (x) => `<header role="banner" class="Header_header__MwWvM"><div class="Header_headerContent__4dgi7"><div class="Header_localeSwitcher__HIUMO">${x}</div></div></header>`, iframe = (x) => `<div class="Layout_iframeLocaleSwitcher__7HK74">${x}</div>`;
const fields = '<div><label for="fn">First name</label><input id="fn"></div><div><label for="lv">Please indicate your German language proficiency level</label><select id="lv"><option value="">Select</option><option>A1</option><option>B2</option></select></div><div><label for="em">Email</label><input id="em" type="email"></div>';
const two = '<div><label for="fn">First name</label><input id="fn"></div><div><label for="em">Email</label><input id="em" type="email"></div>';
const form = (x = '') => `<form>${fields}${x}<button type="submit">Send</button></form>`;
const REAL = /First name|German language proficiency|Email/;
// The page around it, the language of the page, and what else of the page has always been listed.
const menus = {
  'Personio, in the page header': [personio('Select language, current: English', 'English', header) + `<main>${fields}</main>`],
  'Personio in German': [personio('Sprache auswählen, aktuell: Deutsch', 'Deutsch', header) + `<main>${fields}</main>`, 'de'],
  'Personio inside another page, without a header': [personio('Select language, current: English', 'English', iframe) + `<main>${fields}</main>`],
  'a list in the navigation': [`<nav><ul><li><a href="/">Jobs</a></li><li><select name="lang"><option value="en" selected>English</option><option value="de">Deutsch</option></select></li></ul></nav>${form()}`],
  'a small form of its own in the footer': [`${form()}<footer><form class="language-form"><label for="lg">Language</label><select id="lg">${opts('Français', 'English')}</select><button>Go</button></form></footer>`, 'fr'],
  'a globe without a text, before the form': [`<div class="top"><div class="language-switcher">${btn('Select language', S)}</div></div>${form()}`],
  'a page that is one big form': [`<form id="aspnetForm"><header><label for="dd">Language:</label><select id="dd">${opts('English (US)', 'Español')}</select></header><main>${fields}<button type="submit">Send</button></main></form>`],
  'one big form without a main part, in the navigation': [`<form id="aspnetForm"><header><nav><a href="/">Home</a><select>${opts('English (US)', 'Español')}</select></nav></header>${fields}<button type="submit">Send</button></form>`],
  'a page without a lang mark': [`<header>${btn('Change language', 'EN')}</header>${form()}`, ''],
  'a menu that only shows the code': [`<div role="banner"><div role="combobox" tabindex="0" aria-haspopup="listbox" aria-expanded="false">EN</div></div>${form()}`, 'en-US'],
  'a search box beside it': [`<header><input type="text" placeholder="Search jobs">${btn('', 'EN')}</header>${form()}`, 'en', /^Search jobs/],
  'a list of countries, a newsletter and a consent box beside it': [`${form()}<footer><div><label for="ct">Country</label><select id="ct">${opts('Germany', 'France')}</select><label for="lg">Language</label><select id="lg">${opts('English', 'Deutsch')}</select><label for="nl">Newsletter</label><input id="nl" type="email"><label><input type="checkbox">I agree to receive news</label></div></footer>`, 'en', /^(?:Country|Newsletter|I agree)/],
  'a tab that was scanned by an older version': [personio('Select language, current: English', 'English', header, 'data-applypilot="old-0-0" data-applypilot-dropdown="opens"') + `<main>${fields}</main>`],
  'called "Languages"': [`<header>${btn('Languages', S)}</header>${form()}`],
  'called "Open language menu"': [`<header>${btn('Open language menu', S)}</header>${form()}`],
  'a globe on a page in German': [`<header>${btn('Sprache wählen', S)}</header>${form()}`, 'de'],
  'Google Translate, wherever it stands': [`<div id="google_translate_element"><div class="skiptranslate goog-te-gadget"><select class="goog-te-combo" aria-label="Language Translate Widget"><option value="">Select Language</option>${opts('Afrikaans', 'Albanian')}</select></div></div>${form()}`],
  'a <div>': [`<header><div tabindex="0" aria-haspopup="listbox" aria-expanded="false">Deutsch</div></header>${form()}`],
  'a link': [`<header><a href="#" role="button" aria-haspopup="listbox" aria-expanded="false">English</a></header>${form()}`],
  'a text box': [`<header><div><input type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-label="Site language" value="English"></div></header>${form()}`],
  'a text box with an arrow button': [`<header><label id="ll">Language</label><div><input type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-labelledby="ll" value="English"><button type="button" id="ab" tabindex="-1" aria-haspopup="listbox" aria-expanded="false">${S}</button></div></header>${form()}`],
  'a text box that shows its value beside itself': [`<header><div class="css-control"><div class="css-value"><div class="css-single">Français</div><div><input type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" value=""></div></div></div></header>${form()}`, 'fr'],
  'the name of the language in that language: Norsk': [`<header>${btn('', 'Norsk')}</header>${form()}`, 'no'],
  'the name of the language in that language: 简体中文': [`<header>${btn('', '简体中文')}</header>${form()}`, 'zh-CN'],
  'the code of the country': [`<header>${btn('', 'SE')}</header>${form()}`, 'sv'],
  'another language than the page says': [`<header>${btn('', 'Français (Canada)')}</header>${form()}`, 'en'],
  'a page made of web components': [`<site-header>${root(`<header><a href="/"><img alt="Logo"></a><lang-menu>${root(btn('Choose language', 'EN'))}</lang-menu></header>`)}</site-header><apply-form>${root(`<div>${fields}</div>`)}</apply-form>`],
};
const page1 = `<header role="banner"><a href="/"><img alt="Logo"></a>${btn('Select language', 'EN')}</header>`;
const picked = `<select id="q">${opts('English', 'German')}</select>`, round = (role, id, text) => `<div><button type="button" role="${role}" aria-checked="false" id="${id}"></button><label for="${id}">${text}</label></div>`,
  radios = (n) => `<div><p>${n}</p><div role="radiogroup">${round('radio', n.length + 'y', 'Yes')}${round('radio', n.length + 'n', 'No')}</div></div>`, ticks = (n) => round('checkbox', 'c' + n.length, n);
const logo = '<a href="/"><img alt="Logo"></a>', nav = '<nav><a href="/jobs">Jobs</a></nav>', steps = `<p>Language</p>${btn('Language', 'English')}<p>Notice period</p>${btn('Notice period', 'Select')}<button type="button">Next</button>`;
const questions = {
  'asked in the form, answered with the language of the page': [form(`<div><label for="q">Language</label>${picked}</div><div><label for="z">City</label><input id="z"></div>`), /^Language$/],
  'the first question of a page without a form element': [`<div><label for="q">Language</label><select id="q"><option value="">Select</option>${opts('English', 'German')}</select></div>${fields}`, /^Language$/],
  'required': [`<div class="language-select"><label for="q">Select language</label><select id="q" required>${opts('English', 'German')}</select></div>${fields}`, /^Select language$/],
  'the last question, a button that shows a prompt': [`${fields}<div class="language-select"><label>Select your language</label><div>${btn('', 'Select')}</div></div>`, /^Select your language$/],
  'the last question, with a label and already set to the language of the page': [`${fields}<div class="language-select"><label for="q">Language</label>${picked}</div>`, /^Language$/],
  'about the preferred language': [`${fields}<div class="language-picker"><label for="q">Preferred language</label>${picked}</div><div><label for="z">City</label><input id="z"></div>`, /^Preferred language$/],
  'which languages someone speaks': [`<div><label for="q">Which languages do you speak?</label><input id="q" role="combobox" aria-haspopup="listbox" aria-expanded="false" type="text"></div>${fields}`, /^Which languages/],
  'under a heading in a card of the form': [form(`<section><header><h3>Languages</h3></header><div><label for="q">Language</label>${picked}<label for="p">Proficiency</label><select id="p">${opts('Basic', 'Fluent')}</select></div></section>`), /^Language$/],
  'in a form that stands in the page header': [`<header class="hero"><div><label for="q">Language</label><select id="q"><option value="">Select</option>${opts('English', 'German')}</select></div>${fields}</header>`, /^Language$/],
  'before the form starts': [`<div><label for="q">Location of Residence and Language:</label><select id="q"><option value="">Select</option><option>All Locations (English)</option></select></div>`, /^Location of Residence and Language/],
  'the title is not tied to the dropdown': [`${two}<div class="field language-select"><label>Application language *</label><div>${btn('', 'English')}</div></div>`, /^Application language/],
  'the title is plain text': [`${two}<div><div>Language</div>${combo('Language', 'English')}</div>`, /^Language$/],
  'between dropdowns that are buttons': [`<form><p>Country</p>${btn('Country', 'Select')}<p>Language</p>${btn('Language', 'English')}<p>Notice period</p>${btn('Notice period', 'Select')}</form>`, /^Language$/],
  'between dropdowns of Radix': [`<form><p>Country</p>${combo('Country', 'Select country')}<p>Preferred language *</p>${combo('Preferred language', 'English', 'id="language-select"')}<p>Notice</p>${combo('Notice', 'Select notice period')}</form>`, /^Preferred language/],
  'between Yes / No questions': [`${radios('Are you an adult?')}<div class="language-select"><p>Language</p>${btn('Language', 'English')}</div>${radios('Can you drive?')}`, /^Language$/],
  'between tick boxes': [`${ticks('I can start now')}<div class="language-select"><p>Language</p>${btn('Language', 'English')}</div>${ticks('You can call me')}`, /^Language$/],
  'in the page header, with buttons for the other questions': [`<header class="hero"><form><p>Language</p>${btn('Language', 'English')}<p>Notice period</p>${btn('Notice period', 'Select')}<label for="em">Email</label><input id="em" type="email"></form></header>`, /^Language$/],
  'in a form with one text box in the page header, beside the navigation': [`<header class="hero"><nav><a href="/">Jobs</a></nav><form><label for="em">Email</label><input id="em" type="email"><p>Preferred language</p>${combo('Preferred language', 'English')}</form></header><footer><form><input type="email" aria-label="Newsletter"></form></footer>`, /^Preferred language$/],
  'the application, nothing but dropdowns, is in the page header': [`<header class="hero"><form>${steps}</form></header>`, /^Language$/],
  'in the page header, beside the logo': [`<header class="hero">${logo}<form>${steps}</form></header>`, /^Language$/],
  'in the page header, beside the navigation, a newsletter below': [`<header class="hero">${nav}<form>${steps}</form></header><footer><form><input type="email" aria-label="Newsletter"></form></footer>`, /^Language$/],
  'in the page header, the text of the job in the main part': [`<header class="hero">${nav}<form>${steps}</form></header><main><h1>Backend Engineer</h1><p>Text</p></main>`, /^Language$/],
  'in the page header, without a form element': [`<header class="hero">${logo}<div>${steps}</div></header>`, /^Language$/],
  'the only question of a step in the page header': [`<header class="hero">${logo}<form><h2>Which language should we interview you in?</h2>${btn('Language', 'English')}<button type="button">Next</button></form></header>`, /^Language$/],
  'in the header of a card, not answered yet': [`${two}<article><header><label for="q">Language</label><select id="q"><option value="">Select</option>${opts('English', 'German')}</select></header><label for="l">Level</label><select id="l">${opts('A1', 'B1')}</select></article>`, /^Language$/],
  'the header of a card asks for a position: English Teacher': [`<main><header><label for="q">Position</label><select id="q">${opts('English Teacher', 'Cook')}</select></header>${two}</main>`, /^Position$/],
  'the header of a card asks for a department: IT, on a page in Italian': [`<main><header><label for="q">Reparto</label><select id="q">${opts('IT', 'Vendite')}</select></header>${two}</main>`, /^Reparto$/, 'it'],
  'in the footer of the form': [`${page1}<form>${two}<footer><label for="q">Language</label>${picked}<button>Send</button></footer></form>`, /^Language$/],
  'in the header of a popup with the form': [`${page1}<div role="dialog" aria-label="Apply"><header><label for="q">Language</label>${picked}</header>${two}</div>`, /^Language$/],
  'a footer below the form that belongs to it': [`${page1}<form id="apply">${two}</form><footer><label for="q">Preferred language</label><select id="q" form="apply">${opts('English', 'German')}</select></footer>`, /^Preferred language$/],
  'an empty dropdown with an arrow only': [`${two}<div class="language-select"><p>Language *</p>${combo('Language', S)}</div>`, /^Language/],
  'an empty dropdown is the only question, the menu above is a text box': [`<div><header><div><input type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-label="Site language" value="English"></div></header><div><p>Position</p>${btn('Position', S)}</div></div>`, /^Position$/],
  'the form is in a table': [`<table><form action="/apply"><tr><td>Preferred language</td><td><select name="language_select">${opts('English', 'German')}</select></td></tr><tr><td>First name</td><td><input name="fn"></td></tr><tr><td>Email</td><td><input name="em"></td></tr></form></table>`, /^Preferred language/],
  'the only question of this step': [`${page1}<form><section><h2>Which language should we interview you in? *</h2>${combo('Language', 'English')}<button type="button">Next</button></section></form>`, /^(?:Language|Which language)/],
  'the only question of this step, without a form element': [`${page1}<div><h2>Which language should we interview you in? *</h2><div class="language-select">${combo('Language', 'English')}</div><button type="button">Next</button></div>`, /^(?:Language|Which language)/],
  'in web components': [`${page1}<apply-form>${root(`<div><x-text>${root('<label for="a">First name</label><input id="a">')}</x-text><x-select class="language-select">${root(`<label for="b">Language</label><select id="b">${opts('English', 'German')}</select>`)}</x-select><x-text>${root('<label for="c">Email</label><input id="c">')}</x-text></div>`)}</apply-form>`, /^Language$/],
  'several languages were chosen': [`${two}<fieldset><legend>Which languages do you speak?</legend><select multiple name="languages_select"><option selected>English</option><option selected>French</option><option>Tagalog</option></select></fieldset>`, /^Which languages/],
  'the label has no box of its own (display: contents)': [`${two}<div class="language-select"><label for="q" data-ap-hidden>Language</label>${picked}</div>`, /^Language$/],
};
// v0.5.47: the menu (marked data-x) gets no card and is not touched, whatever else the page holds.
const X = `<select data-x aria-label="Language">${opts('English', 'Deutsch')}</select>`, B = btn('', 'English', 'data-x'), country = `<select aria-label="Country">${opts('Germany', 'France')}</select>`, jd = '<h1>Backend Engineer</h1><p>We are looking for somebody who likes to build things.</p>';
const step = `<form><label for="np">Notice period</label><select id="np">${opts('None', '1 month')}</select><fieldset><legend>Can you drive?</legend><label><input type="radio" name="d" value="y">Yes</label><label><input type="radio" name="d" value="n">No</label></fieldset><button>Next</button></form>`, login = '<form><input type="email" aria-label="E-mail"><input type="password" aria-label="Password"><button>Log in</button></form>';
const django = `<form action="/i18n/setlang/" method="post"><select data-x name="language">${opts('English', 'Deutsch')}</select><input type="submit" value="Go"></form>`, apply = `<form>${two}<label for="cv">CV</label><input id="cv" type="file"><button>Send</button></form>`;
const left = {
  'a list of countries beside it, the step has nothing to type in': `<header role="banner">${X}${country}</header><main>${step}</main>`,
  'the same without a role': `<header>${B}${country}</header><main>${step}</main>`,
  'a switch for the dark mode beside it': `<header role="banner">${X}<label><input type="checkbox">Dark mode</label></header><main>${step}</main>`,
  'a log-in beside it': `<header role="banner">${X}${login}</header><main>${step}</main>`,
  'in a small form of its own (Django), above such a step': `<header role="banner">${django}</header><main>${step}</main>`,
  'in a small form of its own (Django), above the text of a job': `<header role="banner">${django}</header><main>${jd}</main>`,
  'a job search that takes a CV beside it': `<header><form class="job-search"><input name="q"><input type="file" name="cv"></form>${X}</header><main>${apply}</main>`,
  'the same as a search region': `<header><div role="search"><input name="q"><input type="file" name="cv"></div>${X}</header><main>${apply}</main>`,
  'the page of a job, with the logo': `<header>${logo}${btn('Language', 'English', 'data-x')}</header>${jd}`,
  'the page of a job, with the navigation': `<header>${nav}${B}</header>${jd}`,
  'the page of a job, with a newsletter in the header': `<header>${logo}${X}<form><input type="email" aria-label="Newsletter"></form></header><main>${jd}</main>`,
  'the page of a job, a dropdown of MUI with its hidden frame': `<header>${logo}<div class="MuiFormControl-root"><label id="ml">Language</label><div><div data-x role="combobox" tabindex="0" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="ml">English</div><input aria-hidden="true" tabindex="-1" value="English"><fieldset aria-hidden="true"><legend><span>Language</span></legend></fieldset></div></div></header>${jd}`,
  'only an upload that is drawn as a button': `<header>${logo}${B}</header>${jd}<div><label for="cv">Upload your CV</label><input id="cv" type="file" data-ap-hidden></div>`,
  'the application stands in the footer': `<header>${logo}${nav}${X}</header>${jd}<footer>${apply}</footer>`,
  'the application stands in a second header': `<header>${logo}${nav}${B}</header><header class="hero">${apply}</header>`,
  'the application is a popup over the page of a job': `<header>${X}</header><main>${jd}</main><div role="dialog" aria-modal="true">${two}</div>`,
  'a step of the application is a popup over the page of a job': `<header>${B}</header><main>${jd}</main><div role="dialog" aria-modal="true"><label for="np">Notice period</label><select id="np">${opts('None', '1 month')}</select></div>`,
};
// v0.5.47: the question (marked data-x) of an application that stands in the page header has its card.
const kept = {
  'a list named research_area beside it': `<header role="banner"><label for="l">Language</label><select data-x id="l">${opts('English', 'German')}</select><label for="r">Field</label><select id="r" name="research_area">${opts('Biology', 'Physics')}</select></header>`,
  'a dropdown with the prompt "Search…" beside it': `<header role="banner"><label for="l">Language</label><select data-x id="l">${opts('English', 'German')}</select><label for="r">Position</label><input id="r" role="combobox" aria-expanded="false" placeholder="Search…"></header>`,
  'asked in a sentence, a list of jobs below': `<header class="hero"><h2>Which language should we interview you in?</h2>${B}</header><main><label for="so">Sort by</label><select id="so">${opts('Date', 'Name')}</select></main>`,
  'marked as required, a job alert below': `<header class="hero"><p>Language *</p>${B}</header><main>${jd}<form><input type="email" aria-label="Get job alerts"></form></main>`,
  'a second question in its form, a job alert below': `<header class="hero"><form><p>Language</p>${B}<label for="np">Notice period</label><select id="np">${opts('None', '1 month')}</select></form></header><main>${jd}<form><input type="email" aria-label="Get job alerts"></form></main>`,
};
(async () => {
  const done = await Promise.all([
    ...[[left, false], [kept, true]].flatMap(([pages, card]) => Object.entries(pages).map(async ([n, html]) => {
      const { scan, w, d } = open(html), r = await scan(), has = d.querySelector('[data-x]').hasAttribute('data-applypilot');
      return [[has === card, `${card ? 'the question has its card' : 'the menu has no card'}: ${n} (${list(r)})`], ...(card ? [] : [[!w.touched, `  and is not opened (${w.touched})`]])];
    })),
    ...Object.entries(menus).map(async ([n, [html, lang, more]]) => {
      const { scan, w } = open(html, lang), r = await scan(), other = r.fields.filter((f) => !REAL.test(f.question) && !more?.test(f.question));
      return [[!other.length && r.fields.filter((f) => REAL.test(f.question)).length === 3, `no card for the language menu of the site: ${n} (${list(r)})`], [!w.touched, `  and Scan form does not open it (${w.touched} key presses or clicks)`]];
    }),
    ...Object.entries(questions).map(async ([n, [html, q, lang]]) => {
      const { scan } = open(html, lang), r = await scan(), hit = r.fields.filter((f) => q.test(f.question));
      return [[hit.length === 1, `a question about languages stays: ${n} (${list(r)})`], ...(html.includes(page1) ? [[!r.fields.some((f) => /^Select language$/.test(f.question)), '  and the menu in the page header is left out']] : [])];
    }),
  ]);
  for (const [c, n] of done.flat()) ok(c, n);
  { // A question that was listed stays listed when its answer is the language of the page.
    const { scan, d } = open(questions['the first question of a page without a form element'][0]); await scan(); d.getElementById('q').value = 'English';
    const r = await scan(); ok(r.fields.some((f) => f.question === 'Language' && f.existingValue), 'also after it was answered: ' + list(r));
  }
  { // The site draws a part of the form anew and fills in its own language: the control has no mark of the scan any more. An approved answer still finds it.
    const block = (own) => `<p>Native language</p><select id="q" aria-label="Native language"><option value="">Select</option><option${own ? ' selected' : ''}>English</option><option>German</option></select>`;
    const { scan, fill, d } = open(`${two}<div class="language-select" id="slot">${block(false)}</div>`), f = (await scan()).fields.find((x) => x.question === 'Native language');
    ok(f, 'the native language is asked'); d.getElementById('slot').innerHTML = block(true);
    const [said] = f ? await fill([{ id: f.id, value: f.options.find((o) => o.label === 'German').value, type: f.type, i: 0, question: f.question, options: f.options, manual: false, recoverable: true, overwrite: true }]) : ['not listed'];
    ok(said === 'Filled' && d.getElementById('q').value === 'German', 'an approved answer reaches a control that the site has drawn anew: ' + said + ', ' + d.getElementById('q').value);
  }
  { // A problem report says what was left out.
    const { scan, copy, d } = open(menus['Personio in German'][0], 'de'); await scan(); let c = copy();
    ok(/<button[^>]*data-ap-left-out="language menu of the site"/.test(c.html) && !/data-applypilot/.test(c.html) && c.lang === 'de', 'the page copy of a problem report marks the menu and says the language of the page: ' + c.lang);
    d.querySelector('header button').setAttribute('aria-required', 'true'); await scan(); c = copy();
    ok(!/data-ap-left-out/.test(c.html), 'and marks nothing that is listed');
  }
  console.log(bad ? `\n${bad} site-language test(s) FAILED` : '\nAll site-language tests passed'); process.exit(bad ? 1 : 0);
})();
