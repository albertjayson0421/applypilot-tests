// v0.5.49: what is a CAPTCHA and what is a question about one, a small box for years, a box that refuses its answer, and answers that no
// other form can use.
const { panel, answer } = require('./lib/panel');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const text = (id, q, more = '') => `<label for="${id}">${q}</label><input id="${id}" ${more}>`;
const press = async (p, ...ids) => { for (const id of ids) { p.$(id).click(); await p.idle(); } };
const val = (p, id) => p.d.getElementById(id)?.value, st = (p) => p.st().replace(/\n/g, ' | ').slice(0, 260);
const each = (list, f) => list.filter((x) => !f(x));
const cases = [
  async () => {
    const p = await panel(`<form>${text('a', 'Favourite tool')}</form>`); const is = (question, type = 'text') => p.w.eval(`isCaptcha(${JSON.stringify({ type, question })})`);
    let wrong = each(['CAPTCHA *', 'Captcha code', 'Please solve the CAPTCHA *', 'Enter the captcha shown (not case sensitive)', 'Type the characters shown in the image', 'Please enter the characters you see in the image below *', 'Enter the text shown in the image', 'Enter the code from the image', 'Type the letters and numbers shown in the picture', 'Enter the characters you see', 'Type the image text', 'What is 4 + 5?', '4 + 5 = *', 'What’s 3 x 7 ?', 'Security question: 12 - 5 ='], (q) => is(q));
    ok(!wrong.length, 'recognised by their words: ' + (wrong.join(' / ') || 'all'));
    wrong = each(['Which CAPTCHA provider did your last project use?', 'Link to your CAPTCHA project', 'Do you have experience with CAPTCHA solving in web scraping?', 'reCAPTCHA implementation experience', 'Enter your GitHub code sample or image link', 'Please type the code of the course and the picture title', 'Enter the discount code from the picture of your badge', 'Security code', 'Can we contact you 24/7?', 'Salary range 5 - 10?'], (q) => !is(q));
    ok(!wrong.length, 'questions stay questions: ' + (wrong.join(' / ') || 'all'));
    wrong = each(["I'm not a robot", 'I am human *', 'Please confirm that you are not a robot'], (q) => is(q, 'checkbox')).concat(each(['I agree to the Privacy Policy. This site is protected by reCAPTCHA and the Google Privacy Policy and Terms of Service apply. *', 'I confirm that I am not a robot and accept the privacy policy', 'I am human resources certified'], (q) => !is(q, 'checkbox')));
    ok(!wrong.length, 'of boxes to tick only the check itself, not a consent that mentions reCAPTCHA: ' + (wrong.join(' / ') || 'all'));
    const years = (maxLength, value, question = 'Years of experience') => p.w.eval(`yearsNumber(${JSON.stringify({ maxLength, question })}, ${JSON.stringify(value)})`);
    wrong = each([['10+ years', '10'], ['About 7 years', '7'], ['2.5 years', '2.5'], ['More than 12 yrs.', '12'], ['5 years of relevant work experience', '5'], ['<1 year', ''], ['18 mos', ''], ['Never used PHP 8', ''], ['Five years, C++17', ''], ['Over ten years, 4 of them in React', ''], ['2 decades', ''], ['5-7 years', '']], ([v, want]) => years(5, v) === want);
    ok(!wrong.length, 'a small box for years takes the number only when the whole draft is one: ' + (wrong.map((x) => x[0] + ' → ' + years(5, x[0])).join(' / ') || 'all'));
    ok(years(250, '5 years', 'Where do you see yourself in 5 years?') === '', 'a long answer is never cut down to a number');
    wrong = each(['If yes, please explain *', 'If yes, please explain (2 of 2)', 'Please specify', 'If other, please specify', 'Comments', 'Please provide details'], (q) => p.w.eval(`!rememberAnswer({ answers: {} }, { type: 'text', question: ${JSON.stringify(q)}, options: [] }, 'x')`)).concat(each(['Company', 'Description (1 of 2)', 'If yes, please provide the name of the employee who referred you', 'Describe your experience with Java', 'Reason for leaving'], (q) => p.w.eval(`rememberAnswer({ answers: {} }, { type: 'text', question: ${JSON.stringify(q)}, options: [] }, 'x')`)));
    ok(!wrong.length, 'answers to "If yes, please explain" and the like are not kept for other forms: ' + (wrong.join(' / ') || 'all'));
  },
  // Names a site gives its box.
  async () => {
    const sent = async (html) => { const p = await panel('<form>' + text('z', 'Favourite tool') + html + '</form>'); await press(p, 'generate'); return p.calls.flatMap((c) => c.fields.map((x) => x.question)).join(' / '); };
    for (const [html, want, what] of [
      [text('m', 'Security check', 'name="mathcaptcha-795"'), 'Favourite tool', 'mathcaptcha-795'], [text('m', 'Security check', 'name="secureCaptcha"'), 'Favourite tool', 'secureCaptcha'], ['<div><label for="s">Security check</label><canvas class="captcha-canvas"></canvas><input id="s"></div>', 'Favourite tool', 'a drawn picture'],
      ...['g-recaptcha-field', 'invisibleRecaptcha', 'hCaptcha_note', 'reCaptchaLabel', 'my_recaptcha'].map((n) => [text('m', 'Security check', `name="${n}"`), 'Favourite tool / Security check', n]),
    ]) { const got = await sent(html); ok(got === want, 'box named ' + what + (want.includes('/') ? ' is a question' : ' is a CAPTCHA') + ', sent to the AI: ' + got); }
  },
  // Its card.
  async () => {
    const p = await panel(`<form>${text('a', 'Favourite tool')}${text('c', 'CAPTCHA *', 'maxlength="10" value="h7Kp"')}</form>`); await press(p, 'generate'); ok(p.$('retryFailed').hidden, 'a CAPTCHA is no failed answer to retry');
    p.d.getElementById('c').value = ''; await press(p, 'scan'); const at = p.card(/CAPTCHA/); ok(!p.$('answer' + at).value && /on the website yourself/.test(p.note(/CAPTCHA/)), 'what was typed for the old picture is not kept: "' + p.$('answer' + at).value + '"');
    await press(p, 'generatefill'); ok(!val(p, 'c') && val(p, 'a') === 'x', 'and not typed again');
  },
  async () => {
    const p = await panel(`<form>${text('a', 'Favourite tool')}<div id="more"></div></form>`); p.d.getElementById('a').addEventListener('input', () => { const m = p.d.getElementById('more'); if (!m.firstChild) m.innerHTML = text('n', 'CAPTCHA *'); });
    await press(p, 'generate', 'approveall', 'fill'); ok(/1 new question/.test(p.st()) && !/with a draft|Review, approve/.test(p.st()) && /on the website yourself/.test(p.st()), 'one that appears while filling: ' + st(p));
  },
  async () => {
    const p = await panel(`<form>${text('c', 'CAPTCHA *', 'aria-required="true"')}${text('a', 'Favourite tool')}${text('b', 'Notice period *', 'required')}<button type="submit">Submit application</button></form>`, { reply: (m, f) => answer(f, (x) => (/Notice/.test(x.question) ? '' : 'x')) });
    await press(p, 'generate', 'submitapp'); const marked = p.w.document.querySelector('.attention-flash strong')?.textContent || ''; ok(/Submit blocked/.test(p.st()) && /Notice period/.test(marked), 'Submit blocked: the card shown is the one that is named (' + marked + ')');
  },
  // A box that refuses its answer.
  async () => {
    const p = await panel(`<form>${text('a', 'Personal page', 'type="url"')}${text('b', 'Second page', 'type="url"')}</form>`, { reply: (m, f) => answer(f, (x) => (/Personal/.test(x.question) ? 'linkedin.com/in/jane' : 'not yet')) }); await press(p, 'generate', 'approveall', 'fill');
    ok(val(p, 'a') === 'https://linkedin.com/in/jane' && p.d.getElementById('a').validity.valid, 'a web address without https:// gets it: ' + val(p, 'a')); ok(/1 filled/.test(p.st()) && /Second page: Check validation/.test(p.st()), 'a box that refuses its answer is not reported as filled: ' + st(p));
  },
];
(async () => {
  for (let i = 0; i < cases.length; i += 3) await Promise.all(cases.slice(i, i + 3).map((c) => c().catch((e) => ok(false, 'ERR ' + e.stack.split('\n').slice(0, 2).join(' ')))));
  console.log(bad ? '\n' + bad + ' FAILED' : '\nAll captcha-years tests passed'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
