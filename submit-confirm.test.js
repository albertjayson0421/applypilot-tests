// v0.5.49: what the code review of the Submit part found. Only words that confirm the application record it, a question of the site or a
// step in between does not, a second click is asked about, and nothing the site said reaches the log of a problem report. The cases wait side by side.
const { panel, wait } = require('./lib/panel');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const FORM = '<div id="app"><form><label for="a">Favourite tool</label><input id="a" value="x"><button type="submit">Submit application</button></form></div>';
const ZOHO = 'Success! Thank you. We will get back to you soon...';
const add = (site, h) => site.document.body.insertAdjacentHTML('beforeend', h), jobs = (site) => { site.document.getElementById('app').innerHTML = '<h1>Our jobs</h1>'; };
const press = async (p, id = 'submitapp') => { p.$(id).click(); await p.idle(); };
const submit = async (onClick, form = FORM) => { const p = await panel(form, { onClick }); await press(p); return p; };
const recorded = (p) => /Submitted successfully/.test(p.st()), first = (p) => p.st().split('\n').slice(0, 2).join(' | ').slice(0, 230);
const later = async (p, test, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms && !test(p); ) await wait(200); return test(p); };
const ASKS = '<div role="dialog" id="pop"><h2>Submit application?</h2><p>Once your application is submitted, you cannot make any changes.</p><button type="button">Cancel</button><button type="button">Yes, send it</button></div>';
const log = (p) => p.w.eval('JSON.stringify(reportLog)');
const cases = [
  // The site's own question, cancelled by the user: nothing was sent, and the next click is a normal one.
  async () => {
    let sent = 0; const p = await submit((site) => { if (++sent === 1) add(site, ASKS); });
    ok(!recorded(p) && !/Do not submit again|submit again/.test(p.st()) && /The website showed: "Submit application\?/.test(p.st()), 'a question of the site is shown, and is neither a confirmation nor an error: ' + first(p));
    p.d.getElementById('pop').remove(); const n = p.asked.length; await press(p); ok(sent === 2 && p.asked.length === n + 1, 'cancelled there: Submit works again, without another question (' + sent + ' clicks)');
  },
  async () => {
    const p = await submit((site) => add(site, ASKS)); p.d.getElementById('pop').remove(); p.d.getElementById('app').innerHTML = '<h1>Step 2 of 3</h1><form><label for="q">Street</label><input id="q"></form>';
    await wait(5000); ok(!recorded(p) && p.$('jd').value === 'Some JD', 'cancelled there and one step back: nothing is recorded, nothing is cleared');
  },
  // Thanks and success that are no confirmation. The form is gone in each of them. (jsdom puts no line break between blocks: \n does.)
  ...['Thank you! Please check your email and confirm your address to complete your application.', 'Thank you. Unfortunately this position has been closed.', 'Success! Your details were received. Two more pages to go.', "Thank you, but your answers weren't sent. Please correct the errors below.", 'Success! Thank you.', 'No application was submitted.', 'Your application is sent when you press Confirm.', 'Success! Resume parsed. We will get back to you if it cannot be read.'].map((words) => async () => {
    const p = await submit((site) => { add(site, `\n<div role="alert">${words}</div>\n`); site.document.getElementById('app').innerHTML = '<h1>Step 2</h1><form><label for="q">Street</label><input id="q"></form>'; });
    ok(!recorded(p) && p.$('jd').value === 'Some JD', 'no confirmation: "' + words + '"');
  }),
  // Confirmations that were missed.
  ...[['Your submission was successful.', 'other words'], ['Your response has been recorded.', 'a form service'], ['<button type="button" class="close"><span>×</span></button> ' + ZOHO, 'a cross in front'], ['<div><strong>Acme Careers</strong> <small>just now</small></div>\n<div>' + ZOHO + '</div>', 'a toast with a header'], ['<h3>Submission received</h3><p>Your application was sent.</p><button type="button">Close</button>', 'a popup with its button']].map(([html, what]) => async () => {
    const p = await submit((site) => { setTimeout(() => { add(site, `<div role="alert" class="toast" id="pop">${html}</div>`); jobs(site); setTimeout(() => site.document.getElementById('pop').remove(), 900); }, 300); });
    ok(recorded(p), what + ': ' + first(p));
  }),
  async () => { const p = await submit((site) => { site.document.getElementById('m').style.opacity = '1'; jobs(site); setTimeout(() => site.document.getElementById('m').remove(), 900); }, FORM + '<div class="success-message" id="m" style="opacity:0">Your application has been submitted.</div>'); ok(recorded(p), 'a message that was on the page unseen and is faded in: ' + first(p)); },
  async () => {
    const p = await submit((site) => { let n = 0; const t = setInterval(() => { site.document.getElementById('live').textContent = 'Sending your files ' + (n += 7) + ' %'; if (n < 98) return; clearInterval(t); add(site, `<div role="alert" id="pop">${ZOHO}</div>`); setTimeout(() => { site.document.getElementById('pop').remove(); jobs(site); }, 900); }, 320); }, FORM + '<div aria-live="polite" id="live"></div>');
    ok(recorded(p), 'a long line of progress messages before it does not hide it: ' + first(p));
  },
  // A greeting that a page can always show.
  async () => {
    const p = await submit((site) => { const app = site.document.getElementById('app'); app.innerHTML = '<p>Submitting…</p>'; setTimeout(() => { app.innerHTML = '<p>Something went wrong, please try again.</p>' + FORM; }, 1500); }, `<div role="dialog"><h2>Thank you for your interest in Acme!</h2>${FORM}</div>`);
    ok(!recorded(p) && p.$('jd').value === 'Some JD', 'the greeting of the popup, drawn anew after an error, is none: ' + first(p));
  },
  async () => { const p = await submit((site) => { site.document.body.innerHTML = '<h1>Engineer at Beta</h1><p>Thank you for your interest in Beta.</p><button>Apply now</button>'; }); ok(!recorded(p), 'nor is the greeting of the next job posting, beside its button to apply'); },
  // The site empties the form after it took the application.
  async () => {
    const two = '<div id="app"><form><label for="a">First name</label><input id="a" required value="Jane"><label for="b">Phone</label><input id="b" required value="0912"><button type="submit">Submit application</button></form></div>', empty = (site) => { for (const id of ['a', 'b']) site.document.getElementById(id).value = ''; };
    const [p, q] = await Promise.all([submit((site) => { add(site, `<div role="status">${ZOHO}</div>`); empty(site); }, two), submit(empty, two)]);
    ok(recorded(p), 'emptied, with a message: recorded: ' + first(p));
    ok(!recorded(q) && /emptied the form/.test(q.st()) && /before you submit again/.test(q.st()) && !/fix them/.test(q.st()), 'emptied without a word: the user is told to look, not to fix it and submit again: ' + first(q));
  },
  // The message is closed and the site loads another page: a new document, and a new world for the extension's scripts.
  async () => {
    const p = await submit((site) => add(site, `<div role="alert" id="pop">${ZOHO}</div>`)); ok(/leave this page/.test(p.st()), 'the form still behind it: ' + first(p));
    p.d.body.innerHTML = '<h1>Our jobs</h1><p>Search all openings</p>'; p.site.eval('delete globalThis.__applypilotSaid'); ok(await later(p, recorded), 'another page loads: recorded with the words shown before');
  },
  // Another button in between, the message still open: the next click is asked about; accepted, it is a normal click.
  async () => {
    let sent = 0; const p = await submit((site) => { if (++sent === 1) add(site, `<div role="alert" id="pop">${ZOHO}</div>`); });
    p.w.URL.createObjectURL = () => 'blob:x'; p.w.URL.revokeObjectURL = () => {}; await press(p, 'report');
    p.w.confirm = (m) => { p.asked.push(m); return false; }; await press(p);
    ok(sent === 1 && /send it twice/.test(p.asked.at(-1)) && p.asked.at(-1).includes(ZOHO) && /Nothing was clicked again/.test(p.st()), 'pressed again after another button: asked first, declined, not clicked: ' + first(p));
    p.w.confirm = (m) => { p.asked.push(m); return true; }; await press(p); ok(sent === 2, 'accepted: it is clicked (' + sent + ' clicks)');
  },
  // Another button does not end the watch.
  async () => { const p = await submit(() => {}); await press(p, 'approveall'); await press(p, 'report'); p.d.getElementById('app').innerHTML = '<h1>Thank you for applying!</h1>'; ok(await later(p, recorded), 'the watch goes on after another button'); },
  // The next job is already in the panel when the site confirms.
  async () => {
    const p = await submit(() => {}, FORM); const jd = 'Senior Engineer\nhttps://jobs.example.com/beta/7\nBuild things'; p.$('jd').value = jd; p.$('jd').dispatchEvent(new p.w.Event('change'));
    p.d.getElementById('app').innerHTML = '<h1>Your application has been submitted.</h1>'; ok(await later(p, recorded) && p.$('jd').value === jd, 'the job description of the next job is kept');
    ok(p.w.eval('submitted.length') === 1 && p.w.eval('submitted[0].url') === 'https://jobs.example.com/apply/42' && !p.w.eval('submitted[0].unconfirmed'), 'and the earlier job is the one recorded: ' + p.w.eval('submitted[0].url'));
  },
  // A named mistake asks to correct the form, and the site's words stay out of the log when they can hold an answer.
  async () => {
    const p = await submit((site) => { site.document.getElementById('a').setAttribute('aria-invalid', 'true'); add(site, '<div role="alert">Your answer Female is invalid. Expected salary 85,000 PHP is too high.</div>'); });
    ok(/fix them on the website and submit again/.test(p.st()) && /Female/.test(p.st()), 'an error: ' + first(p)); ok(!/Female|85,000/.test(log(p)) && /\[message of the website, \d+ words\]/.test(log(p)), 'the log of a report holds none of it');
  },
  async () => { const p = await submit((site) => add(site, '<div role="alert">Something went wrong. Please try again.</div>')); ok(/Something went wrong\. Please try again/.test(log(p)), 'everyday words stay in the log: ' + first(p)); },
];
(async () => {
  await Promise.all(cases.map((c) => c().catch((e) => ok(false, 'ERR ' + e.stack.split('\n').slice(0, 2).join(' ')))));
  console.log(bad ? '\n' + bad + ' FAILED' : '\nAll submit-confirm tests passed'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
