// v0.5.50: which list is the menu of a dropdown button, and what the question is called. The nearest list behind the button counts, never one
// that belongs to another control, is an error or a hint, can be seen all the time, or leads to other pages. (Real libraries: plain-menu.test.js)
const { page, fn } = require('./lib/page'), together = require('./lib/cases');
const ul = (rows, more = 'class="dropdown-menu" hidden') => `<ul ${more}>${rows.map((r) => `<li><a href="#">${r}</a></li>`).join('')}</ul>`;
const field = (label, button, menu = '') => `<div class="field"><label>${label}</label><div class="dropdown">${button}${menu}</div></div>`;
const btn = (text, more = 'aria-haspopup="true" aria-expanded="false"') => `<button type="button" ${more}>${text}</button>`;
const scan = async (body, script = '') => {
  const w = page(`<main><h1>Backend Engineer</h1><form><label for="n">Full name</label><input id="n">${body}</form></main>`, 'https://jobs.example.com/apply/1');
  if (script) w.eval(script);
  const r = await w.eval('(' + fn('scanPage') + ')')(), f = r.fields.filter((x) => x.question !== 'Full name');
  return { w, f, line: f.map((x) => `${x.question}[${x.type}:${x.options.map((o) => o.label).join('/')}]${x.required ? '!' : ''}${x.existing ? '=' + x.existingValue : ''}`).join(' | ') };
};
const YN = ul(['Yes', 'No']);
const NAMES = 'aria-haspopup="true" aria-controls="m" aria-expanded="false"', OWN = (rows) => `<ul id="m" role="menu" hidden>${rows.map((r) => `<li role="menuitem">${r}</li>`).join('')}</ul>`;
const is = (name, want, body, script) => async (ok) => { const r = await scan(body, script); const sorted = (x) => x.split(' | ').sort().join(' | '), same = sorted(r.line) === sorted(want); ok(same, name + ': ' + (r.line || 'nothing') + (same ? '' : '   expected: ' + (want || 'nothing'))); r.w.close(); };
// A dropdown that shows its list elsewhere on the page when it is pressed, as many libraries do.
const PORTAL = `document.querySelectorAll('[data-list]').forEach((b) => { const l = document.getElementById(b.dataset.list), show = (on) => { l.hidden = !on; b.setAttribute('aria-expanded', String(on)); };
  b.addEventListener('click', () => show(l.hidden)); b.addEventListener('keydown', (e) => { if (e.key === 'Escape') show(false); });
  l.addEventListener('click', (e) => { const o = e.target.closest('[role=option],li,.option'); if (o) { window.pressed = (window.pressed || []).concat(o.textContent); b.textContent = o.textContent; show(false); } }); });`;
const portal = (rows) => `<div id="lb" hidden role="listbox">${rows.map((r) => `<div role="option">${r}</div>`).join('')}</div>`;
// Scan, fill the one dropdown with an answer, and look at what was pressed.
const fills = (name, body, script, value, want) => async (ok) => {
  const { w, f, line } = await scan(body, script), x = f.find((y) => y.type === 'combobox'); if (!x) return ok(false, name + ': no dropdown listed: ' + line);
  const [r] = await w.eval('(' + fn('fillPage') + ')')([{ id: x.id, value, type: x.type, i: 0, question: x.question, options: x.options, manual: false, recoverable: true, nth: 0, of: 1 }], w.location.href);
  const got = r + ' · pressed: ' + (w.pressed || ['nothing']).join(', '); ok(got === want, name + ': ' + got + (got === want ? '' : '   expected: ' + want)); w.close();
};
// Scan only, and look at what was pressed.
const scans = (name, body, script, want) => async (ok) => { const { w } = await scan(body, script), got = (w.pressed || ['nothing']).join(', '); ok(got === want, name + ': pressed ' + got); w.close(); };
const FILE = field('Portfolio', '<input type="file" id="f" aria-label="Portfolio">'), LISTBOX = 'aria-haspopup="listbox" aria-expanded="false" aria-controls="lb" data-list="lb"';
(async () => {
  const bad = await together([
    is('a button with a plain list behind it is a dropdown with those options', 'Can you relocate? *[combobox:Yes/No]!', field('Can you relocate? *', btn('Choose'), YN)),
    is('a wrapper around the list', 'Can you relocate?[combobox:Yes/No]', field('Can you relocate?', btn('Choose'), `<div class="popover" hidden><div>${ul(['Yes', 'No'], '')}</div></div>`)),
    is('it shows one of its rows: answered', 'Can you relocate?[combobox:Yes/No]=Yes', field('Can you relocate?', btn('Yes'), YN)),
    is('the chosen row in capitals', 'Can you relocate?[combobox:Yes/No]=Yes', field('Can you relocate?', btn('YES'), YN)),
    is('the button asks in the words of the site', 'Country[combobox:Peru/Poland]', field('Country', btn('Select your country'), ul(['Peru', 'Poland']))),
    // The button names its menu (the menu button of the ARIA guide).
    is('a menu that the button names', 'Can you relocate? *[combobox:Yes/No]!', field('Can you relocate? *', btn('Choose', NAMES), OWN(['Yes', 'No']))),
    is('it shows one of the rows of that menu', 'Can you relocate?[combobox:Yes/No]=Yes', field('Can you relocate?', btn('Yes', NAMES), OWN(['Yes', 'No']))),
    is('it asks in the words of the site', 'Country[combobox:Peru/Poland]', field('Country', btn('Select your country', NAMES), '') + '<p>We hire here.</p>' + OWN(['Peru', 'Poland'])),
    is('the menu of an account, and a section that opens, are none', '', field('Your profile', btn('Jane Doe', NAMES), OWN(['Settings', 'Sign out'])) + field('This job', btn('Benefits', 'aria-expanded="false" aria-controls="s"'), '<div id="s" hidden><ul><li>Remote work</li><li>Health plan</li></ul></div>') + field('Plans', btn('Select your plan', 'aria-expanded="false" aria-controls="t"'), '<div id="t" hidden><ul><li>Basic</li><li>Pro</li></ul></div>')),
    // The menu of the first is made when it opens; the list of the second must not become its own.
    is('a button without a list does not take the list of the next question', 'Can you relocate?[combobox:] | Notice period[combobox:None/1 month]', field('Can you relocate?', btn('Choose')) + field('Notice period', btn('Choose'), ul(['None', '1 month']))),
    is('nor when another box stands between', 'Can you relocate?[combobox:] | City[text:]', field('Can you relocate?', btn('Choose')) + `<div class="field"><label for="c">City</label><input id="c">${ul(['Berlin', 'Paris'], 'class="suggestions-menu" hidden')}</div>`),
    is('errors and hints are no options', 'Can you relocate?[combobox:]', field('Can you relocate?', btn('Choose'), '<ul class="field-errors" hidden><li>This field is required</li></ul><ul class="help-list" hidden><li>Say yes or no</li></ul>')),
    is('the options behind such a list are found', 'Can you relocate?[combobox:Yes/No]', field('Can you relocate?', btn('Choose'), '<ul class="field-errors" hidden><li>This field is required</li></ul>' + YN)),
    is('a list that can always be seen is no menu', 'Can you relocate?[combobox:]', field('Can you relocate?', btn('Choose'), ul(['We pay for the move', 'We help with the visa'], 'class="options"'))),
    is('a menu that leads to other pages is no question', '', `<div class="dropdown">${btn('Choose a department')}<ul class="dropdown-menu" hidden><li><a href="/jobs/sales">Sales</a></li><li><a href="/jobs/it">IT</a></li></ul></div><p>Our departments</p>`),
    is('and the search does not go on behind it', 'Can you relocate?[combobox:Yes/No]', `<div class="dropdown">${btn('Choose a department')}<ul class="dropdown-menu" hidden><li><a href="/jobs/sales">Sales</a></li></ul></div>` + field('Can you relocate?', btn('Choose'), YN)),
    is('Share, Actions and an account menu are no questions', '', field('Your draft', btn('Actions'), ul(['Save', 'Delete'])) + field('This job', btn('Share'), ul(['Copy link', 'Send by email'])) + `<div>${btn('Jane Doe')}${ul(['Settings', 'Sign out'])}</div>`),
    is('a menu that adds a file is no question', '', field('Resume', btn('Choose file'), ul(['From this computer', 'From Google Drive'])) + field('Portfolio', btn('Select a document'), ul(['From this computer', 'From Dropbox']))),
    // Not supported: such a question is not listed at all. It must not be listed with one answer to choose from.
    is('tick boxes in a menu are not read as the options of one choice', '', field('Skills', btn('Choose'), '<ul class="dropdown-menu" hidden><li><label><input type="checkbox"> React</label></li><li><label><input type="checkbox"> Go</label></li></ul>')),
    is('rows that cannot be chosen, headings and lines between are left out', 'Team[combobox:Platform/Mobile]', field('Team', btn('Choose'), '<ul class="dropdown-menu" hidden><li class="dropdown-header">Engineering</li><li><button type="button">Platform</button></li><li class="divider"></li><li><button type="button">Mobile</button></li><li><button type="button" disabled>Data</button></li><li class="disabled"><a href="#">QA</a></li></ul>')),
    // v0.5.51
    is('a line break in an option is a space', 'Time[combobox:Full-time 40 hours/Part-time 20 hours]', field('Time', btn('Choose'), ul(['Full-time<br>40 hours', 'Part-time<br>20 hours']))),
    fills('a dropdown that does not say whether it is open leaves the open menu of another part alone', '<div role="menu"><button type="button" role="menuitem" onclick="window.pressed=[\'other Yes\']">Yes</button><button type="button" role="menuitem">Later</button></div><p>Text</p>' + field('Can you relocate?', '<a id="t" aria-haspopup="true">Choose</a>', '<ul class="dropdown-menu" id="u" hidden><li><a>Yes</a></li><li><a>No</a></li></ul>'),
      `const t = document.getElementById('t'), u = document.getElementById('u'); t.addEventListener('click', () => { u.hidden = !u.hidden; }); u.addEventListener('click', (e) => { t.textContent = e.target.textContent; u.hidden = true; window.pressed = ['own ' + e.target.textContent]; });`, 'Yes', 'Filled · pressed: own Yes'),
    scans('a menu that was made at the first opening is closed once and not opened again', field('Can you relocate?', '<a id="t" aria-haspopup="true">Choose</a>', '<ul class="dropdown-menu" id="u" hidden></ul>'),
      `const t = document.getElementById('t'), u = document.getElementById('u'); t.addEventListener('click', () => { window.pressed = (window.pressed || []).concat('button'); u.innerHTML = '<li><a>Yes</a></li><li><a>No</a></li>'; u.hidden = !u.hidden; }); t.addEventListener('keydown', (e) => { if (e.key === 'Escape') u.hidden = true; });`, 'button'),
    is('an explanation under an option does not run into it', 'Start[combobox:Now You begin on Monday/Later]=Now You begin on Monday', field('Start', btn('Now'), '<ul class="dropdown-menu" hidden><li><a href="#"><div>Now</div><div>You begin on Monday</div></a></li><li><a href="#"><div>Later</div></a></li></ul>')),
    is('Bootstrap without any ARIA', 'Can you relocate?[combobox:Yes/No]', field('Can you relocate?', btn('Choose', 'data-toggle="dropdown" class="btn dropdown-toggle"'), YN)),
    // The list of the dropdown is made elsewhere on the page; what stands behind the button is something else.
    is('hints under a dropdown are not its options', 'Can you relocate?[combobox:Yes/No]', field('Can you relocate?', btn('Choose', 'aria-haspopup="listbox" aria-expanded="false" data-list="lb"'), '<ul class="hints"><li>We pay for the move</li><li>You can change this later</li></ul>') + portal(['Yes', 'No']), PORTAL),
    is('nor is a hidden list of something else', 'Can you relocate?[combobox:Yes/No]', field('Can you relocate?', btn('Choose', 'aria-haspopup="listbox" aria-expanded="false" data-list="lb"'), '<ul class="menu-tips" hidden><li>We pay for the move</li><li>You can change this later</li></ul>') + portal(['Yes', 'No']), PORTAL),
    fills('and the fill presses the right row', field('Can you relocate?', btn('Choose', 'aria-haspopup="listbox" aria-expanded="false" data-list="lb"'), '<ul class="hints"><li>Yes, we pay for the move</li><li>No other costs</li></ul>') + portal(['Yes', 'No']), PORTAL, 'No', 'Filled · pressed: No'),
    fills('a menu button beside hints', field('Can you relocate?', btn('Choose', 'aria-haspopup="menu" aria-expanded="false" data-list="lb"'), '<ul class="hints"><li>No other costs</li></ul>') + '<div id="lb" role="menu" hidden><div role="menuitem" class="option">Yes</div><div role="menuitem" class="option">No</div></div>', PORTAL, 'No', 'Filled · pressed: No'),
    // Rows named by their class, with the buttons of the popup beside them.
    is('"Clear" and "Apply" in a popup are no options', 'Team[combobox:Platform/Mobile]', field('Team', btn('Choose'), '<div class="dropdown-panel" hidden><div class="option">Platform</div><div class="option">Mobile</div><button type="button">Clear</button><button type="button">Apply</button></div>')),
    is('also when the rows are plain buttons', 'Team[combobox:Platform/Mobile]', field('Team', btn('Choose'), '<div class="dropdown-panel" hidden><button type="button">Platform</button><button type="button">Mobile</button><button type="button">Clear all</button></div>')),
    // The rows come from the server after the menu was opened.
    fills('a menu that says "Loading…" at first is waited for', field('Team', btn('Choose', 'aria-haspopup="true" aria-expanded="false" data-list="lb"'), '<ul class="dropdown-menu" id="lb" hidden><li>Loading…</li></ul>'),
      PORTAL + "document.querySelector('[data-list]').addEventListener('click', () => setTimeout(() => { document.getElementById('lb').innerHTML = '<li>Platform</li><li>Mobile</li>'; }, 1500), { once: true });", 'Mobile', 'Filled · pressed: Mobile'),
    // Upload menus. "Select" under "Resume" would let the fill open a file dialog.
    is('an upload menu beside the file field gets no card', 'Resume *[file:]!', field('Resume *', '<input type="file" id="f" aria-label="Resume *">' + btn('Select'), ul(['From this computer', 'From Google Drive']))),
    is('without a file field it is listed without options', 'Resume *[combobox:]!', field('Resume *', btn('Select'), ul(['From this computer', 'From Google Drive']))),
    fills('and is never filled', field('Resume *', btn('Select', 'aria-haspopup="true" aria-expanded="false" data-list="lb"'), '<ul class="dropdown-menu" id="lb" hidden><li>From this computer</li><li>From Google Drive</li></ul>'), PORTAL, 'From this computer', 'This menu adds a file; choose it on the website · pressed: nothing'),
    is('an upload menu for something else than the file field is listed', 'Resume[file:] | Cover letter[combobox:]', field('Resume', '<input type="file" id="f" aria-label="Resume">') + field('Cover letter', btn('Select'), ul(['From this computer', 'Dropbox', 'Write it here']))),
    // Answers that only mention a file, or a word that upload menus use, too.
    is('"Do you have a portfolio?" is a question', 'Portfolio[file:] | Do you have a portfolio?[combobox:Yes, I will attach it/No]', FILE + field('Do you have a portfolio?', btn('Select', LISTBOX), portal(['Yes, I will attach it', 'No'])), PORTAL),
    fills('and is filled', FILE + field('Do you have a portfolio?', btn('Select', LISTBOX), portal(['Yes, I will attach it', 'No'])), PORTAL, 'Yes, I will attach it', 'Filled · pressed: Yes, I will attach it'),
    is('also with a plain list', 'Portfolio[file:] | Do you have a portfolio?[combobox:Yes, I will upload it/No]', FILE + field('Do you have a portfolio?', btn('Select'), ul(['Yes, I will upload it', 'No']))),
    is('what somebody works with is a question', 'Portfolio[file:] | What do you edit videos on?[combobox:Desktop/Laptop]', FILE + field('What do you edit videos on?', btn('Select'), ul(['Desktop', 'Laptop']))),
    fills('and is filled as well', FILE + field('What do you shoot videos with?', btn('Select', LISTBOX), portal(['Camera', 'Phone'])), PORTAL, 'Camera', 'Filled · pressed: Camera'),
    is('a question about documents is a question', 'Proof of identity[combobox:Passport/ID card]', field('Proof of identity', btn('Select a document'), ul(['Passport', 'ID card']))),
    // The page around the application.
    is('a region menu in the header is no question', '', '</form></main><header><a href="/">Acme</a><div class="region">' + btn('Philippines') + ul(['Philippines', 'Singapore']) + '</div></header><main><form>'),
    // A text editor for the cover letter: its "Paragraph" menu shows one of its rows (CKEditor).
    is('the menus of a text editor are no questions', 'Cover letter *[contenteditable:]!', field('Cover letter *', '<div role="toolbar" class="ck-toolbar"><div class="ck-dropdown"><button type="button" class="ck-dropdown__button" aria-haspopup="true">Paragraph</button><div class="ck-dropdown__panel" hidden><ul class="ck-list"><li><button type="button">Paragraph</button></li><li><button type="button">Heading 1</button></li></ul></div></div></div><div contenteditable="true" role="textbox" aria-label="Cover letter *"></div>')),
    // Looking into it would load the other page, and everything typed would be gone.
    is('a link to another page is no dropdown', '', field('Office', '<a href="/locations" aria-haspopup="true">Select your location</a>') + field('Office', '<a href="/locations" aria-haspopup="true">Select</a>')),
    scans('and the scan does not press it', field('Office', '<a href="/locations" role="button" aria-expanded="false" aria-haspopup="true">Select</a>'), "document.querySelector('[aria-haspopup]').addEventListener('click', (e) => { e.preventDefault(); window.pressed = ['the link']; });", 'nothing'),
    scans('one that only opens its list is looked into', field('Office', '<a href="#" role="button" aria-expanded="false" aria-haspopup="true">Select</a>'), "document.querySelector('[aria-haspopup]').addEventListener('click', (e) => { e.preventDefault(); window.pressed = ['the button']; });", 'the button'),
    // The select of another question says nothing about this one.
    is('a required list beside it does not make it required', 'Country[select-one:Peru/Poland]! | Can you relocate?[combobox:Yes/No]', '<div><label for="c">Country</label><select id="c" required><option value="">Select…</option><option>Peru</option><option>Poland</option></select><p>Can you relocate?</p><div class="dropdown">' + btn('Choose') + YN + '</div></div>'),
    is('a question in an open section of the page is listed', 'Do you need a visa?[button-group:Yes/No]', '<button type="button" aria-expanded="true">Work permit</button><div class="panel-options"><p>Do you need a visa?</p><div><button type="button">Yes</button><button type="button">No</button></div></div>'),
    // Its rows are two buttons, Yes and No: while it is open they are no question of their own.
    is('the rows of an open menu are no Yes / No buttons', 'Can you relocate?[combobox:Yes/No]', field('Can you relocate?', btn('Choose', 'aria-expanded="true"'), '<div class="dropdown-menu"><button type="button">Yes</button><button type="button">No</button></div>')),
    // Names for screen readers, and the same question on the page with its mark.
    is('"Choose answer for …" (Comeet) is called what the page asks', 'Are you allowed to work in the US? *[combobox:Yes/No]!', `<fieldset><legend class="question-title">Are you allowed to work in the US? <span>*</span></legend><div class="dropdown"><label>${btn('Choose', 'aria-haspopup="true" aria-expanded="false" aria-label="Choose answer for Are you allowed to work in the US?"')}</label>${YN}</div></fieldset>`),
    is('"Select country" beside "Country *"', 'country *[combobox:Peru/Poland]!', field('Country *', btn('Select', 'aria-haspopup="true" aria-expanded="false" aria-label="Select country"'), ul(['Peru', 'Poland']))),
    is('a page that writes its labels in capitals', 'Notice period *[combobox:None/1 month]!', field('NOTICE PERIOD *', btn('Select', 'aria-haspopup="true" aria-expanded="false" aria-label="Notice period"'), ul(['None', '1 month']))),
    is('the label of another field does not give its name', 'Language *[select-one:English/German]! | Select language[combobox:Spanish/French]', `<div><label for="l">Language *</label><select id="l"><option value="">Select…</option><option>English</option><option>German</option></select><div class="dropdown">${btn('Choose', 'aria-haspopup="true" aria-expanded="false" aria-label="Select language"')}${ul(['Spanish', 'French'])}</div></div>`),
    is('a name that says something else stays', 'Second country[combobox:Peru/Poland]', field('Country *', btn('Select', 'aria-haspopup="true" aria-expanded="false" aria-label="Second country"'), ul(['Peru', 'Poland']))),
  ]);
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
