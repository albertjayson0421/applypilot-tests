// v0.5.5: setting "Use the tailored files without my review". Off by default: the files wait for the user's confirmation as before.
// On: the written files go onto the upload cards at once, Generate answers receives their content, and the user can still view them or go back to the saved files.
// The panel harness is the one of tailor.test.js.
const head = require('fs').readFileSync(require('path').join(__dirname, 'tailor.test.js'), 'utf8');
const body = async () => {
  const step = (q) => q.$('tailorStep') || [...q.w.document.querySelectorAll('div,section')].find(d => /^Resume and cover letter/.test(d.textContent) && d.querySelector('button'));
  const btn = (q, re) => [...q.w.document.querySelectorAll('button')].find(b => re.test(b.textContent));
  // Default: nothing changes.
  let q = await panel({ tailor: { on: true, prompt: PROMPT } });
  ok(q.seen.refCalls === 1 && !q.store.tailorSession && q.$('answer1').value === 'saved-resume.pdf' && /read and confirm them/.test(q.$('status').textContent), 'setting off: the files wait for the confirmation, the saved file stays: ' + q.$('answer1').value);
  ok(!q.$('tailorNoReview').checked, 'the setting is off by default');
  // Setting on.
  q = await panel({ tailor: { on: true, prompt: PROMPT, noReview: true } });
  ok(q.seen.asked === 1 && q.seen.refCalls === 1, 'still asked once, still one request');
  ok(q.store.tailorSession?.unreviewed === true && q.store.tailorSession.resume?.name === 'Jane_Doe_Resume.pdf' && Array.isArray(q.store.tailorSession.missing), 'the files are taken over at once and marked as not reviewed');
  ok(q.$('answer1').value === 'Jane_Doe_Resume.pdf', 'the tailored resume is on the upload card: ' + q.$('answer1').value);
  ok(/used without your review \(setting in Profile\) · beyond your profile: \d+\. Click Generate answers\./.test(q.$('status').textContent), 'the status says so and counts what goes beyond the profile: ' + q.$('status').textContent);
  ok(/used without your review/.test(q.card(/^Resume/).textContent), 'the upload card says the file was not reviewed');
  ok(!!btn(q, /^View tailored resume$/) && !!btn(q, /^Use my saved files instead$/) && !btn(q, /^Use these files for this application$/), 'the resume step offers View and the way back, not the confirmation');
  ok(/used without your review \(setting in Profile\)\. Beyond your profile they contain: /.test(q.w.document.body.textContent), 'the resume step lists what goes beyond the profile');
  q.$('generate').click(); await q.idle();
  ok(/^Confirmed /.test(q.seen.gen?.confirmedForThisApplication || '') && q.$('answer1').value === 'Jane_Doe_Resume.pdf', 'Generate answers receives the content of the tailored resume');
  btn(q, /^Use my saved files instead$/).click(); await q.idle();
  ok(!q.store.tailorSession && q.$('answer1').value === 'saved-resume.pdf', 'the way back: saved file again, session removed: ' + q.$('answer1').value);
  // Reopened panel: still marked.
  q = await panel({ tailor: { on: true, prompt: PROMPT, noReview: true } });
  const ses = JSON.parse(JSON.stringify(q.store.tailorSession));
  q = await panel({ tailor: { on: true, prompt: PROMPT, noReview: true }, extra: { tailorSession: ses } });
  ok(q.seen.refCalls === 0 && q.$('answer1').value === 'Jane_Doe_Resume.pdf' && /used without your review/.test(q.card(/^Resume/).textContent), 'after reopening the panel the files are kept and still marked');
  // A failed tailoring: saved file, as before.
  q = await panel({ tailor: { on: true, prompt: PROMPT, noReview: true }, junk: 5 });
  ok(!q.store.tailorSession && q.$('answer1').value === 'saved-resume.pdf' && /not tailored/.test(q.$('status').textContent), 'a failed tailoring still falls back to the saved file');
  // The switch in Profile.
  q = await panel({ tailor: { on: true, prompt: PROMPT }, tailorNow: false });
  let said = ''; q.w.confirm = (m) => { said = m; return false; };
  q.$('tailorNoReview').checked = true; q.$('tailorNoReview').dispatchEvent(new q.w.Event('change')); await wait(100);
  ok(/without reading them first/.test(said) && !q.$('tailorNoReview').checked && !q.store.tailor.noReview, 'switching on asks first; Cancel leaves it off');
  q.w.confirm = () => true;
  q.$('tailorNoReview').checked = true; q.$('tailorNoReview').dispatchEvent(new q.w.Event('change')); await wait(100);
  ok(q.store.tailor.noReview === true && q.store.tailor.on === true && !!q.store.tailor.prompt, 'OK stores it and keeps the other tailoring settings');
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
};
eval(head.slice(0, head.indexOf('(async () => {')) + '\n(' + body.toString() + ')().catch(e => { console.error(e); process.exit(1); });');
