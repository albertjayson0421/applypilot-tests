// v0.5.10: Ashby (report 2026-12-19, SiteMinder). After Submit the site showed "Success — Hooray, you've applied!",
// a wording the confirmation check did not know, so the application was never recorded and the panel kept waiting.
const { fn, page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const res = html => { const w = page('<body>' + html + '</body>', 'https://jobs.example.com/x/application'); const r = w.eval('(' + fn('submitResult') + ')')(); w.close(); return r; };
// The confirmation block of the report's page copy.
const ashby = `<div tabindex="0" role="tabpanel" id="form"><div role="status" aria-live="polite" class="ashby-application-form-success-container"><h2>Success</h2><p>Hooray, you've applied!</p></div></div>`;
const r = res(ashby);
console.log(JSON.stringify(r));
ok(/^you've applied/i.test(r.confirmation) && r.left === 0, 'Ashby "Hooray, you\'ve applied!" is read as the confirmation, with no form left');
for (const t of ['You have applied!', 'You’ve applied', 'You have successfully applied.', "You've now applied", 'Thank you for applying', 'Application submitted!', 'We’ve received your application'])
  ok(!!res('<p>' + t + '</p>').confirmation, 'confirmation: ' + t);
for (const t of ["Jobs you've applied to", 'You have applied for 3 jobs this month', "Clear the filters you've applied filters", 'Apply now', 'Have you applied before?', 'Submit application'])
  ok(!res('<p>' + t + '</p>').confirmation, 'not a confirmation: ' + t);
console.log(bad ? bad + ' FAILED' : 'confirm-words: all passed'); process.exitCode = bad ? 1 : 0;
