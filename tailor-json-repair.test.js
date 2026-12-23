// Tailoring JSON repair (v0.5.37): a long answer with real line breaks inside a string, a comma before } or ], or a quotation
// mark that was not escaped is repaired in code and read; an answer that cannot be repaired still fails, and the error says why
// JSON.parse refused it without quoting the answer's own text.
const path = require('path');
const dir = require('./ext');
const T = require(path.join(dir, 'tailor.js'));
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const read = (raw) => { try { return { data: T.parseTailored(raw) }; } catch (e) { return { err: e }; } };

// Real line breaks in the cover letter (the most common fault).
const lines = '{"title": "Engineer", "summary": "Builds things.", "coverLetter": "Dear Hiring Team,\n\nI build React services.\r\n\r\nSincerely,\nJane", "skills": [], "experience": [], "education": []}';
let r = read(lines);
ok(r.data, 'real line breaks inside a string are repaired');
ok(r.data && r.data.coverLetter === 'Dear Hiring Team,\n\nI build React services.\n\nSincerely,\nJane', 'line breaks kept as line breaks in the cover letter');

// A tab inside a string.
r = read('{"title": "Engineer", "summary": "A\tB"}');
ok(r.data && r.data.summary === 'A\tB', 'a real tab inside a string is repaired');

// Commas before } and ].
r = read('{"title": "Engineer", "skills": [{"category": "Frontend", "items": ["React", "Vue",],},], "gaps": [],}');
ok(r.data && r.data.skills[0].items.join() === 'React,Vue', 'commas before } and ] are removed');

// A comma inside a string before a bracket is kept.
r = read('{"title": "A, ]", "summary": "x",}');
ok(r.data && r.data.title === 'A, ]', 'a comma inside a string is not touched');

// A quotation mark inside a string that was not escaped.
r = read('{"title": "Engineer", "summary": "I led the "Atlas" project.", "gaps": []}');
ok(r.data && r.data.summary === 'I led the "Atlas" project.', 'an unescaped quotation mark inside a string is repaired');

// Several faults together, with text after the object and markdown fences.
r = read('```json\n{"title": "Engineer", "coverLetter": "Hi,\n\nThanks.", "gaps": ["AWS",],}\n```\nHope this helps!');
ok(r.data && r.data.coverLetter === 'Hi,\n\nThanks.' && r.data.gaps.join() === 'AWS', 'several faults with fences and trailing text');

// Valid JSON is read as before.
const valid = JSON.stringify({ title: 'Engineer', summary: 'Quote " and \\ and\nline', gaps: [] });
r = read(valid);
ok(r.data && r.data.summary === 'Quote " and \\ and\nline', 'valid JSON unchanged');

// Escaped characters stay escaped.
r = read('{"title": "Say \\"hi\\"", "summary": "a\\nb",}');
ok(r.data && r.data.title === 'Say "hi"' && r.data.summary === 'a\nb', 'escaped quotes and \\n kept while repairing');

// Not repairable: the error stays "broken JSON" and carries the reason, without the answer text.
r = read('{"title": "Secret Resume Text", "summary": tru}');
ok(r.err && /broken JSON/.test(r.err.message), 'an answer that cannot be repaired still fails as broken JSON');
ok(r.err && r.err.detail && /JSON/.test(r.err.detail), 'the error says why JSON.parse refused it: ' + (r.err && r.err.detail));
ok(r.err && r.err.detail && !/Secret|Resume Text/.test(r.err.detail), 'the reason does not quote the answer');

// No object at all: unchanged message.
r = read('Sorry, I cannot help with that.');
ok(r.err && /did not return JSON/.test(r.err.message), 'plain text is still "did not return JSON"');

// The panel logs the reason.
const fs = require('fs');
const panel = fs.readFileSync(path.join(dir, 'panel.js'), 'utf8');
ok(/e\.detail \? ' · ' \+ e\.detail/.test(panel) && /Wrong format again: ' \+ e\.detail/.test(panel), 'panel logs why the format was wrong');

if (bad) { console.log(bad + ' failed'); process.exit(1); }
console.log('All passed');
