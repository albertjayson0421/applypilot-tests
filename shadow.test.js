// v0.4.81: forms built from web components keep inputs, labels and buttons inside shadow roots (SmartRecruiters "spl-*" components).
// The page below imitates that structure; the real components could not be loaded here (the site shows headless Chrome an error page).
const { fn, page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const T = h => `<template shadowrootmode="open">${h}</template>`;
const title = t => `<spl-typography-title>${T('<h2 class="c-title"><slot></slot></h2>')}${t}</spl-typography-title>`;
const HTML = `<body><oc-app-root><main>
<div class="form-section">${title('Personal information')}<spl-typography-body>${T('<p><slot></slot></p>')} Fields marked with * are required. </spl-typography-body>
 <div class="avatar"><button type="button" aria-label="Upload profile image"></button><input type="file" accept=".png,.jpg" aria-label="Upload profile image" data-ap-hidden=""></div>
 <div><spl-input id="first-name-input" label="First name" required="">${T('<div class="field"><label for="in">First name<span>*</span></label><input id="in" type="text" required></div>')}</spl-input></div>
 <div><spl-input id="email-input" type="email" label="Email" required="">${T(`<spl-form-field>${T('<div><label><slot name="label"></slot></label><slot></slot></div>')}<input type="email"></spl-form-field>`)}</spl-input></div>
 <div><spl-select label="Seniority">${T('<label for="s">Seniority</label><select id="s"><option value="">Select</option><option value="jr">Junior</option><option value="sr">Senior</option></select>')}</spl-select></div>
</div>
<div class="form-section">${title('Resume <span>*</span>')}<spl-form-field>${T('<slot></slot>')}<spl-dropzone label="">${T('<div class="zone"><label for="f"><span>Choose a file</span> or drop it here</label><input id="f" type="file"></div>')}</spl-dropzone></spl-form-field></div>
<div class="form-section">${title('Message to the Hiring Team')}<spl-textarea label="Let the company know about your interest working there">${T('<label for="t">Let the company know about your interest working there</label><textarea id="t"></textarea>')}</spl-textarea></div>
<div class="form-section"><spl-checkbox required="">${T('<label><input type="checkbox"><slot name="label-content"></slot></label>')}<spl-typography-label slot="label-content">You declare that you have read and agree to the privacy notice.</spl-typography-label></spl-checkbox></div>
<footer><spl-button type="primary">${T('<button type="button" class="c-spl-button"><div><slot></slot></div></button>')}<span>Submit</span></spl-button></footer>
</main></oc-app-root></body>`;
(async () => {
  const w = page(HTML, 'https://jobs.example.com/oneclick-ui/apply'); const d = w.document;
  const inner = (sel, q) => d.querySelector(sel).shadowRoot.querySelector(q);
  const nativeCount = d.querySelectorAll('input,textarea,select').length;
  ok(nativeCount === 1, 'before: the browser lookup sees only the photo upload (' + nativeCount + ')');
  const before = await w.eval('(' + fn('scanPage') + ')')();
  ok(before.fields.length === 1, 'without the shadow layer the scan finds 1 field (the reported bug)');
  d.querySelectorAll('[data-applypilot]').forEach(e => e.removeAttribute('data-applypilot'));
  w.eval('(' + fn('shadowDom') + ')()'); w.eval('(' + fn('shadowDom') + ')()');
  const scan = w.eval('(' + fn('scanPage') + ')'), fill = w.eval('(' + fn('fillPage') + ')'), submit = w.eval('(' + fn('submitPage') + ')');
  const r = await scan(); const by = re => r.fields.find(f => re.test(f.question));
  console.log(r.fields.map(f => [f.question, f.type, f.required, f.manual]));
  ok(r.fields.length === 7, 'scan finds all 7 fields (' + r.fields.length + ')');
  ok(by(/^First name/) && by(/^First name/).type === 'text' && by(/^First name/).required, 'First name: label inside the same shadow root, required');
  ok(by(/^Email$/) && by(/^Email$/).type === 'email' && by(/^Email$/).required, 'Email: named and required from the component\'s label / required attributes');
  ok(by(/^Seniority/) && by(/^Seniority/).options.length === 2, 'native select inside a shadow root with its options');
  ok(by(/^Resume/) && by(/^Resume/).type === 'file', 'Resume upload named from the section title (slot text), not "Choose a file": ' + r.fields.filter(f => f.type === 'file').map(f => f.question).join(' | '));
  ok(by(/^Upload profile image$/) && !by(/Fields marked/), 'photo upload keeps its own name, not unrelated nearby text');
  ok(by(/^Let the company know/) && by(/^Let the company know/).type === 'textarea', 'textarea found');
  ok(by(/privacy notice/) && by(/privacy notice/).type === 'checkbox', 'checkbox named from slotted label text');
  const order = r.fields.map(f => f.question.slice(0, 5)).join(',');
  ok(/^Uploa,First,Email,Senio,Resum,Let t,You d$/.test(order), 'fields are in page order: ' + order);
  const seen = []; d.addEventListener('input', e => seen.push(e.composedPath()[0].tagName));
  const item = (f, value) => ({ id: f.id, value, type: f.type, i: r.fields.indexOf(f), question: f.question, options: f.options, manual: f.manual, recoverable: true });
  const res = await fill([item(by(/^First name/), 'Jane'), item(by(/^Email$/), 'jane@example.com'), item(by(/^Seniority/), 'sr'), item(by(/^Let the company/), 'Hello'), item(by(/privacy notice/), 'true')], w.location.href);
  console.log(res.map(x => x.status || x.result || JSON.stringify(x)));
  ok(inner('#first-name-input', 'input').value === 'Jane', 'text input inside a shadow root is filled');
  ok(d.querySelector('#email-input').shadowRoot.querySelector('spl-form-field input').value === 'jane@example.com', 'input slotted into a nested component is filled');
  ok(inner('spl-select', 'select').value === 'sr', 'select inside a shadow root is set');
  ok(inner('spl-textarea', 'textarea').value === 'Hello', 'textarea is filled');
  ok(inner('spl-checkbox', 'input').checked, 'checkbox is ticked');
  ok(seen.length >= 3, 'input events cross the shadow boundary to the page (' + seen.length + ')');
  ok(res.every(x => /^Filled/.test(String(x.status || x.result || x))), 'every fill is verified: ' + JSON.stringify(res.map(x => x.status || x.result || x)));
  const s = await submit(false);
  ok(s.found && s.label === 'Submit', 'submit button inside a shadow root is found by its slotted text: ' + JSON.stringify(s));
  // Report snapshot: shadow content is included (as declarative templates), typed values are redacted, and the copy scans the same.
  const snap = w.eval('(' + fn('snapshotForm') + ')')(['Jane']);
  ok(snap.shadowHosts >= 12 && /<template shadowrootmode="open">/.test(snap.html) && /<input id="in"/.test(snap.html), 'report copy includes shadow content (' + snap.shadowHosts + ' hosts)');
  ok(!/Jane|jane@example\.com|Hello/.test(snap.html) && /\[redacted\]/.test(snap.html), 'typed values inside shadow roots are redacted');
  const w2 = page(snap.html, snap.url); w2.eval('(' + fn('shadowDom') + ')()'); const r2 = await w2.eval('(' + fn('scanPage') + ')')();
  ok(JSON.stringify(r2.fields.map(f => [f.question, f.type])) === JSON.stringify(r.fields.map(f => [f.question, f.type])), 'the report copy scans to the same fields: ' + r2.fields.map(f => f.question.slice(0, 12)).join(' | '));
  // Pages without shadow roots keep the browser's own results.
  const p = page('<form><label for="a">Name</label><input id="a"><div id="x"><span id="y">t</span></div></form>'); p.eval('(' + fn('shadowDom') + ')()');
  const list = p.document.querySelectorAll('input');
  ok(list instanceof p.NodeList && list.length === 1 && p.document.getElementById('y').closest('#x') && p.document.documentElement.parentElement === null && p.document.getElementById('x').innerText === 't', 'no shadow roots: native NodeList, closest, parentElement and innerText unchanged');
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
