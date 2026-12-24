// v0.5.43: the answers in a model's reply (parseAnswers). A good reply is read whole, whatever stands around it; a draft from the reasoning is
// never used instead of the final answer; an answer that cannot be read whole is refused, never cut or swapped.
const fs = require('fs'); const path = require('path'); const { fn } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const parse = new Function(fs.readFileSync(path.join(require('./ext'), 'tailor.js'), 'utf8') + '\n' + fn('parseAnswers') + '\nreturn parseAnswers;')();
const none = 'Invalid batch JSON';
const read = (reply, ids) => { try { return JSON.stringify(Object.fromEntries(parse(reply, ids).map((x) => [x.id, x.value ?? x.answer]))); } catch (e) { return e.message; } };
const t = (name, reply, ids, want) => { const got = read(reply, ids), w = want === none ? none : JSON.stringify(want); ok(got === w, name + (got === w ? '' : ': got ' + got + ' instead of ' + w)); };
const L = '[{"id":"0","value":"A"},{"id":"1","value":"B"},{"id":"2","value":"C"}]', W = { 0: 'A', 1: 'B', 2: 'C' }, I = [0, 1, 2];
t('a sentence with braces before the list', 'Here are the answers as {id, value, note} objects:\n' + L, I, W);
t('an object around the list', 'Here are the answers:\n{"fields":' + L + '}', I, W);
t('a draft in the reasoning is not used', '<think>First idea: {"id":"0","value":"draft"}</think>\n' + L, I, W);
t('a draft list, then the final list', 'Draft: [{"id":"0","value":"x"}]\nFinal: ' + L, I, W);
t('reasoning that never ends holds no answer', '<think>First idea: {"id":"0","value":"draft"} hmm', [0], none);
t('only the end of the reasoning is marked', 'maybe {"id":"0","value":"draft"}\n</think>\n\n[{"id":"0","value":"final"}]', [0], { 0: 'final' });
t('null and a remark in the list', '[{"id":"0","value":"A"},null,"remark",{"id":"1","value":"B"}]', [0, 1], { 0: 'A', 1: 'B' });
t('objects one after another', '{"id":"0","value":"A"}\n{"id":"1","value":"B"}', [0, 1], { 0: 'A', 1: 'B' });
t('an answer with code and stray quotes is refused, not cut', '[{"id":"0","value":"I render them with <Trans i18nKey="welcome" values={{ name: "Jane" }} />. I also check plural forms."}]', [0], none);
t('the same as one object', '{"id":"0","value":"I render them with <Trans i18nKey="welcome" values={{ name: "Jane" }} />. I also check plural forms."}', [0], none);
t('the good answer beside a broken one is kept', '[{"id":"0","value":"use values={{ name: "Jane" }} />. Then more."},{"id":"1","value":"B"}]', [0, 1], { 1: 'B' });
t('JSON inside an answer', '[{"id":"0","value":"send {"value": "x"} to the API now"}]', [0], none);
t('a line break and quotes are repaired', '{"id":"x","answer":"Yes.\nI worked at an agency "Azumo" for 3 years."}', ['x'], { x: 'Yes.\nI worked at an agency "Azumo" for 3 years.' });
t('a code block with a friendly sentence', '```json\n' + L + '\n```\nHope this helps, "good luck"!', I, W);
t('a reply cut off after the first answer', '[{"id":"0","value":"A"},{"id":"1","value":"B tru', [0, 1], { 0: 'A' });
t('an answer that is a list', '{"id":"4","value":["English"],"note":"line1\n line2"}', [4], { 4: ['English'] });
t('no JSON at all', 'no json here', [0], none); t('an empty list', '[]', [0], none); t('a list of texts', '["a","b"]', [0], none);
// Many random replies: answers with quotes, code, brackets and line breaks, some quotation marks left as they are, text around them.
let seed = 7; const rnd = (n) => { seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) % n; }; const one = (a) => a[rnd(a.length)];
const bits = ['I built', 'a "design system"', 'with {{ name: "Jane" }}', '<Trans k="hi" />', 'and [1, 2]', '"quoted", then', '{"a": 1}', '{ "id": "9" }', 'line\nbreak', 'end.', 'C++ & "Rust"', '} else {', '"], "', "it's", '5" pipe', '"x": "y"'];
let valid = 0, whole = 0, changed = 0, sample = '';
for (let n = 0; n < 12000; n++) {
  const vals = Array.from({ length: 1 + rnd(3) }, () => Array.from({ length: 1 + rnd(5) }, () => one(bits)).join(' ')), sloppy = rnd(3) === 0;
  const str = (v) => (sloppy ? '"' + v.split('').map((c) => (c === '"' ? (rnd(4) ? '"' : '\\"') : c === '\n' ? (rnd(2) ? '\n' : '\\n') : c)).join('') + '"' : JSON.stringify(v));
  const objs = vals.map((v, i) => '{"id":"' + i + '","value":' + str(v) + (rnd(2) ? ',"note":"n"' : '') + '}');
  const body = one([() => '[' + objs.join(',') + ']', () => '{"answers":[' + objs.join(', ') + ']}', () => objs.join('\n')])();
  const reply = one(['', 'Here you are {id, value}:\n', '<think>try {"id":"0","value":"draft"}</think>', '```json\n']) + body + one(['', '\n```', '\nDone.']);
  let r = []; try { r = parse(reply, vals.map((_, i) => i)); } catch {}
  const of = vals.map((v, i) => { const m = r.filter((x) => String(x.id) === String(i)); return m.length === 1 ? m[0].value === v : m.length ? false : null; });
  if (of.includes(false)) { changed++; sample ||= reply; }
  if (!sloppy) { valid++; if (of.every((x) => x === true)) whole++; }
}
ok(valid > 5000 && whole === valid, `random replies: every valid one is read whole (${whole} of ${valid})`);
ok(!changed, 'random replies: no answer is changed ' + (changed ? changed + ', e.g. ' + JSON.stringify(sample) : ''));
process.exit(bad ? 1 : 0);
