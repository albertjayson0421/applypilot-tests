// v0.5.48: what the website says after the Submit click, also in a popup that closes again (Zoho Recruit: "Success! Thank you. We will get
// back to you soon..."). A confirmation is recorded, anything else is only shown, and nothing is clicked twice. The cases wait side by side.
const { panel, wait } = require('./lib/panel');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const box = (words) => `<div role="alert" class="alert-success-box" id="pop">${words}</div>`;
const FORM = '<div id="app"><form><label for="a">Favourite tool</label><input id="a" value="x"><button type="submit">Submit application</button></form></div>';
// The site answers after a moment with a popup that closes by itself; the form goes, unless `keep`.
const popup = (words, keep) => (site) => { const d = site.document; setTimeout(() => { d.body.insertAdjacentHTML('beforeend', box(words)); if (!keep) d.getElementById('app').innerHTML = '<h1>Senior Developer</h1><p>Our jobs</p>'; setTimeout(() => d.getElementById('pop').remove(), 900); }, 300); };
const submit = async (onClick, form = FORM) => { const p = await panel(form, { onClick }); p.$('submitapp').click(); await p.idle(); return p; };
const recorded = (p) => /Submitted successfully/.test(p.st()), first = (p) => p.st().split('\n')[0].slice(0, 170);
const cases = [
  async () => { const p = await submit(popup('Your application has been submitted.')); ok(recorded(p), 'a confirmation in a popup that is closed by now counts: ' + first(p)); },
  async () => { const p = await submit(popup('Your application has been submitted.', true)); ok(!recorded(p), 'not while the form is still on the page'); },
  async () => { const p = await submit(popup("<p id='thanks-message'>Success!</p> <p>Thank you. We will get back to you soon...</p> <span>Ok</span>")); ok(recorded(p) && /Success! Thank you/.test(p.st()), 'the success popup of Zoho Recruit confirms the application: ' + first(p)); },
  ...['Success! Your draft was saved.', 'Thank you. Something went wrong, please try again.', 'Thank you! We sent a verification code to your address.', 'You have already applied for this position.'].map((words) => async () => { const p = await submit(popup(words)); ok(!recorded(p) && /not confirmed/.test(p.st()), 'no confirmation: "' + words + '"'); }),
  async () => { const p = await submit(popup('Danke! Wir melden uns bald.')); ok(/not confirmed/.test(p.st()) && /The website showed: "Danke! Wir melden uns bald/.test(p.st()), 'unknown words are shown and claim nothing: ' + p.st().split('\n').slice(0, 2).join(' | ')); },
  // The form stays behind the popup until Ok is pressed (Zoho Recruit): no second click, and recorded once the popup is closed.
  async () => {
    let sent = 0; const p = await submit((site) => { sent++; site.document.body.insertAdjacentHTML('beforeend', box('Success! Thank you. We will get back to you soon...')); });
    ok(/Do not submit again/.test(p.st()) && /Success! Thank you/.test(p.st()) && !/fix them/.test(p.st()) && !recorded(p), 'the form still behind the popup: ' + first(p));
    // Since v0.5.49 the user is asked: the site can also have thanked for something else.
    p.w.confirm = (m) => { p.asked.push(m); return false; }; p.$('submitapp').click(); await p.idle(); ok(sent === 1 && /Nothing was clicked again/.test(p.st()) && /send it twice/.test(p.asked.at(-1)), 'Submit pressed again: asked first, and nothing is clicked a second time (' + sent + ' click)');
    p.d.getElementById('pop').remove(); p.d.getElementById('app').innerHTML = '<h1>Our jobs</h1>'; for (let i = 0; i < 40 && !recorded(p); i++) await wait(200);
    ok(recorded(p), 'popup closed: the application is recorded');
  },
  async () => { const p = await submit((site) => { site.document.getElementById('a').setAttribute('aria-invalid', 'true'); site.document.body.insertAdjacentHTML('beforeend', '<div role="alert">Please fill in the missing answers</div>'); }); ok(/fix them on the website/.test(p.st()) && !recorded(p), 'an error message still asks to fix the form'); },
  // The message stands on the page from the start and is only faded in.
  async () => {
    const p = await submit((site) => { const t = site.document.getElementById('toast'); setTimeout(() => { t.style.visibility = 'visible'; site.document.getElementById('app').innerHTML = '<h1>Our jobs</h1>'; setTimeout(() => t.remove(), 900); }, 300); }, FORM + '<div role="status" id="toast" style="visibility:hidden">Success! Thank you. We will get back to you soon...</div>');
    ok(recorded(p), 'a message that was on the page invisibly counts when it is shown: ' + first(p));
  },
  // A greeting that stood on the page before the click says nothing about it.
  async () => { const p = await submit((site) => { site.document.getElementById('app').innerHTML = '<h1>Our jobs</h1>'; }, FORM + '<div role="status">Thank you for visiting us</div>'); ok(!recorded(p), 'a thank-you that was there before the click is no confirmation'); },
];
(async () => {
  await Promise.all(cases.map((c) => c()));
  console.log(bad ? '\n' + bad + ' FAILED' : '\nAll submit-message tests passed'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
