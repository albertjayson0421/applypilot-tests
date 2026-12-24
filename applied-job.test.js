// v0.5.43: "Which role are you applying to?" is answered for this job only: its answer is not saved and not reused on another form.
// Questions that only mention the job ("How did you hear about this position?") are still remembered.
const fs = require('fs'); const path = require('path');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const m = new Function(fs.readFileSync(path.join(require('./ext'), 'memory.js'), 'utf8') + '\nreturn { jobSpecificQuestion, rememberAnswer, savedAnswer, answerKey };')();
const job = ['Which role are you applying to?', 'Which role are you applying to? *', 'What position are you applying for?', 'Position applied for', 'Role you are applying for', "Job you're applying to", 'Please select the position you are applying for', 'Position', 'Role *', 'Desired position', 'Preferred role', 'Applying for', 'Which position would you like to apply for?', 'Which of the following positions are you interested in?', 'What role would you like to be considered for?', 'Which team are you applying to?', 'Which location are you applying for?', 'Job reference number', 'Requisition ID', 'Role/Position applied for', 'Position(s) applied for'];
const own = ['How did you hear about this position?', 'How did you hear about the position you are applying for?', 'Current position', 'Current role', 'What is your current position?', 'Job title', 'Work Experience 1 — Position', 'Do you meet the minimum age requirement for the position you are applying for?', 'Do you require visa sponsorship for this position?', 'What are your salary expectations for this role?', 'How many years of experience do you have in this role?', 'Which role best describes your experience?', 'Notice period', 'Preferred location', 'Have you worked with a remote team before?', 'What is your preferred job type?', 'Are you willing to relocate for this position?'];
const w1 = job.filter((q) => !m.jobSpecificQuestion(q)), w2 = own.filter((q) => m.jobSpecificQuestion(q));
ok(!w1.length, job.length + ' questions about the job applied for are recognised ' + w1.join(' | '));
ok(!w2.length, own.length + ' questions about the person stay reusable ' + w2.join(' | '));
const f = (question, options = []) => ({ id: 'x', type: options.length ? 'combobox' : 'text', question, options: options.map((v) => ({ value: v, label: v })), manual: false, existing: false });
const mem = { facts: {}, knowledge: [], answers: {} }, roles = ['Lead Developer', 'QA Engineer'];
m.rememberAnswer(mem, f('Which role are you applying to?', roles), 'QA Engineer'); m.rememberAnswer(mem, f('How did you hear about this position?'), 'LinkedIn');
const kept = JSON.stringify(mem);
ok(!/QA Engineer/.test(kept) && /LinkedIn/.test(kept), 'filling a form saves the second answer only');
// An answer that an earlier version saved is not used either.
const saved = (q, v) => ({ answers: { [m.answerKey(q)]: { q, v, labels: [v], t: 1 } } });
ok(m.savedAnswer(f('Which role are you applying to?', roles), saved('Which role are you applying to?', 'QA Engineer')) === '', 'an answer saved by an earlier version is not reused');
ok(m.savedAnswer(f('Notice period', ['2 weeks', '1 month']), saved('Notice period', '2 weeks')) === '2 weeks', 'other saved answers are reused');
process.exit(bad ? 1 : 0);
