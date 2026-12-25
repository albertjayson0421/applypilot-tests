// v0.5.49: the real panel beside real pages in Chrome. What a website shows after Submit (faded in, with a heading and a cross, as a question
// with Cancel, on another page, above an emptied form) is read there with its real line breaks and its real visibility. And questions whose
// required mark goes away once they are filled keep their own answers.
const { start } = require('./lib/chrome-panel');
let bad = 0; const lines = [];
const STYLE = '<style>.toast{position:fixed;top:12px;right:12px;padding:12px;border:1px solid;opacity:0;transition:opacity .4s}.toast.on{opacity:1}[role=dialog]{position:fixed;inset:80px 200px auto;padding:20px;background:#fff;border:1px solid}</style>';
const FORM = '<form novalidate><p><label for="a">First name</label><br><input id="a" value="Jane" required></p><p><label for="b">Why Acme?</label><br><textarea id="b">Because.</textarea></p><button>Submit application</button></form>';
const page = (script, form = FORM, extra = '') => `<!doctype html><html lang="en"><meta charset="utf-8"><title>Apply - Acme</title>${STYLE}<main><h1>Senior Engineer</h1>${form}</main>${extra}<script>const $=(x)=>document.querySelector(x),form=$('form');const add=(h)=>{const d=document.createElement('div');d.innerHTML=h;document.body.append(d);return d};form?.addEventListener('submit',(e)=>{e.preventDefault();window.clicks=(window.clicks||0)+1;sent()});${script}</script>`;
const PAGES = {
  // Zoho Recruit: the message stands ready in the page, fades in, and closes again before the form goes.
  '/zoho': page(`function sent(){const t=$('.toast');setTimeout(()=>{t.classList.add('on');setTimeout(()=>{t.classList.remove('on');setTimeout(()=>form.remove(),700)},2200)},700)}`, FORM, '<div class="toast alert-success-box"><div>Success!</div><div>Thank you. We will get back to you soon...</div><button type="button">Ok</button></div>'),
  // The same, but only the container around the message is transparent, or outside the window.
  '/container': page(`function sent(){setTimeout(()=>{$('.holder').style.opacity=1;setTimeout(()=>{$('.holder').style.opacity=0;form.remove()},2000)},500)}`, FORM, '<div class="holder" style="opacity:0"><p class="toast-message">Application sent!</p></div>'),
  '/slide': page(`function sent(){setTimeout(()=>{$('.holder').style.top='10px';setTimeout(()=>{$('.holder').style.top='-300px';form.remove()},2000)},500)}`, FORM, '<div class="holder" style="position:fixed;top:-300px;transition:top .3s"><p role="status">Application sent!</p></div>'),
  '/dialog': page(`function sent(){setTimeout(()=>add('<div role="dialog"><button type="button" aria-label="Close" id="x">×</button><h2>Application submitted</h2><p>We have received your application.</p></div>'),500)}document.addEventListener('click',(e)=>{if(e.target.id==='x'){$('[role=dialog]').remove();form.remove()}})`),
  '/ask': page(`function sent(){setTimeout(()=>add('<div role="dialog"><h2>Submit application?</h2><p>Once your application is submitted, you cannot make any changes.</p><button type="button">Cancel</button><button type="button" id="yes">Submit</button></div>'),300)}document.addEventListener('click',(e)=>{if(e.target.id==='yes'){$('[role=dialog]').remove();$('main').innerHTML='<h1>Thank you for applying!</h1>'}})`),
  '/next': page(`function sent(){setTimeout(()=>{location.href='/thanks'},600)}`),
  '/thanks': page('', '<h2>Your submission was successful.</h2><p>See our other jobs.</p>'),
  '/reset': page(`function sent(){setTimeout(()=>{$('#a').value=$('#b').value='';add('<p role="status">Your response has been recorded.</p>')},500)}`),
  '/mistake': page(`function sent(){$('#a').setAttribute('aria-invalid','true');add('<p role="alert">Please enter your full name.</p>')}`),
  '/attached': page(`function sent(){const t=add('<div class="toast">Success! Resume attached.</div>').firstChild;setTimeout(()=>t.classList.add('on'),50)}`),
  '/job': page('', '<p>Thank you for your interest in Acme.</p><a href="#apply">Apply now</a>'),
  '/posting': page(`function sent(){setTimeout(()=>{location.href='/job'},400)}`),
  // The * of a question goes once it is filled; two required questions and an optional one have the same name.
  '/stars': page(`function sent(){}document.addEventListener('input',(e)=>{const s=document.querySelector('label[for='+e.target.id+'] .star');if(s&&e.target.value)s.remove()})`,
    '<form novalidate>' + [['a', 'First Name', 1], ['c1', 'Company', 1], ['c2', 'Company', 1], ['c3', 'Company', 0]].map(([id, q, star]) => `<p><label for="${id}">${q}${star ? ' <span class="star">*</span>' : ''}</label><br><input id="${id}"${star ? ' required' : ''}></p>`).join('') + '<button>Submit application</button></form>'),
};
(async () => {
  const c = await start(PAGES), t0 = Date.now();
  const check = (name, ok, text) => { lines.push([ok, name + ': ' + text]); if (!ok) bad++; };
  const at = async (url, options, test) => {
    const name = url.slice(1);
    try {
      const p = await c.open({ url, ...options }); await p.press('scan');
      await test(p, (ok, text) => check(name, ok, text));
      check(name, !p.errors.length, 'no script error' + (p.errors.length ? ': ' + p.errors.join(' | ') : '')); await p.close();
    } catch (e) { check(name, false, e.message.split('\n')[0]); }
  };
  const flat = (t) => t.replace(/\n/g, ' | ').slice(0, 260), DONE = /^Submitted successfully/;
  const clicks = (p) => p.site.evaluate(() => window.clicks || 0);
  await Promise.all([
    at('/zoho', {}, async (p, ok) => {
      const t = await p.press('submitapp'), s = await p.submitted();
      ok(DONE.test(t) && /"Success! Thank you\. We will get back to you soon\.\.\."/.test(t), 'a message that faded in and closed again confirms: ' + flat(t));
      ok(s.length === 1 && !s[0].unconfirmed, 'the application is recorded once: ' + JSON.stringify(s));
    }),
    ...['/container', '/slide'].map((x) => at(x, {}, async (p, ok) => { const t = await p.press('submitapp'); ok(DONE.test(t) && /"Application sent!"/.test(t), 'a message that was ready in a hidden container confirms once it is shown: ' + flat(t)); })),
    at('/dialog', { say: (question) => !/could send it twice/.test(question) }, async (p, ok) => {
      let t = await p.press('submitapp');
      ok(/the form is still behind it\. Do not submit again/.test(t), 'a message in front of the form: ' + flat(t));
      ok((await p.submitted())[0]?.unconfirmed === true, 'kept as not confirmed until then');
      t = await p.press('submitapp');
      ok(p.asked.some((x) => /could send it twice/.test(x)) && /^Nothing was clicked again/.test(t) && (await clicks(p)) === 1, 'Submit pressed again asks and clicks nothing: ' + flat(t));
      await p.site.click('#x'); t = await p.until(DONE, 9000);
      ok(DONE.test(t) && (await p.submitted()).length === 1 && !(await p.submitted())[0].unconfirmed, 'closing the message records it: ' + flat(t));
    }),
    at('/ask', {}, async (p, ok) => {
      let t = await p.press('submitapp');
      ok(!DONE.test(t) && (await p.submitted())[0]?.unconfirmed === true, 'a question of the site ("Once … submitted, you cannot …") confirms nothing: ' + flat(t));
      ok(!/fix them|correct it/.test(t), 'and is no mistake to correct');
      await p.site.click('#yes'); t = await p.until(DONE, 9000);
      ok(DONE.test(t) && /Thank you for applying/.test(t), 'the answer to it does: ' + flat(t));
    }),
    at('/next', {}, async (p, ok) => { const t = await p.press('submitapp'); ok(DONE.test(t) && /"Your submission was successful\./.test(t), 'a confirmation on the next page: ' + flat(t)); }),
    at('/reset', {}, async (p, ok) => { const t = await p.press('submitapp'); ok(DONE.test(t) && /"Your response has been recorded\./.test(t), 'a confirmation above the emptied form: ' + flat(t)); }),
    at('/mistake', {}, async (p, ok) => {
      const t = await p.press('submitapp');
      ok(/Submission not confirmed: fix them on the website and submit again\./.test(t) && /Please enter your full name/.test(t), 'a named mistake: ' + flat(t));
    }),
    at('/attached', {}, async (p, ok) => {
      const t = await p.press('submitapp');
      ok(!DONE.test(t) && /Check the website for the confirmation message/.test(t) && !/submit again/.test(t), '"Success! Resume attached." confirms nothing and asks for no second click: ' + flat(t));
    }),
    at('/posting', {}, async (p, ok) => {
      const t = await p.press('submitapp');
      ok(!DONE.test(t) && (await p.submitted())[0]?.unconfirmed === true, 'the job posting with "Thank you for your interest" confirms nothing: ' + flat(t));
    }),
    at('/stars', { reply: (f) => (/First/.test(f.question) ? 'Ana' : /1 of/.test(f.question) ? 'One' : /2 of/.test(f.question) ? 'Two' : 'Three'), info: 'Email: jane.doe@example.com' }, async (p, ok) => {
      const asked = (await p.cards()).map((x) => x.question);
      await p.press('generate'); await p.press('approveall'); const t = await p.press('fill');
      const got = await p.site.evaluate(() => [...document.querySelectorAll('input')].map((x) => x.value).join(','));
      ok(got === 'Ana,One,Two,Three', 'each answer is in its own box although every * goes away: ' + got + ' · ' + asked.join(' / '));
      ok(!/new question/i.test(t), 'nothing is announced as new: ' + flat(t));
      const again = await p.press('scan'), cards = await p.cards();
      ok(cards.length === 4 && !/new question/i.test(again), 'the next scan knows them: ' + cards.map((x) => x.question).join(' / '));
    }),
  ]);
  await c.close();
  for (const [ok, text] of lines) console.log(ok ? 'PASS' : 'FAIL', text);
  console.log(Math.round((Date.now() - t0) / 1000) + ' s'); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
