// Every failed model try leaves its reason in the problem report's status log (v0.5.3),
// so a report shows why a model was dropped, not only "Provider unavailable".
const src = require('fs').readFileSync(process.argv[2] || require('path').join(require('./ext'), 'panel.js'), 'utf8');
const grab = (n) => {
  const i = src.indexOf('function ' + n + '(');
  let d = 0,
    j = src.indexOf('{\n', i);
  for (; j < src.length; j++) {
    if (src[j] === '{') d++;
    else if (src[j] === '}' && --d === 0) break;
  }
  return src.slice(i, j + 1);
};
const log = [],
  shown = [];
const logStatus = (m) => log.push(m);
const status = (m) => {
  shown.push(m);
  logStatus(m);
};
const preferredModels = new Map(),
  modelCooldown = new Map(),
  incompatibleModels = new Set();
const incompatibleError = (e) => !!e.incompatible;
const freeId = () => false;
const noteUsage = () => {};
const apiConfig = async () => ({ key: 'secret-key', url: new URL('https://example.com/v1/chat/completions') });
let replies = [];
const modelRequest = async () => {
  const r = replies.shift();
  if (r instanceof Error) throw r;
  return r;
};
eval(grab('tryNote'));
eval('async ' + grab('ai'));
let bad = 0;
const ok = (c, n) => {
  console.log(c ? 'PASS' : 'FAIL', n);
  if (!c) bad++;
};
const err = (m, o = {}) => Object.assign(Error(m), o);
const settings = { consent: true, model: 'first/model', fallbackModel: 'second/model' };
const run = async (list) => {
  log.length = shown.length = 0;
  modelCooldown.clear();
  preferredModels.clear();
  replies = list;
  try {
    return { value: await ai([], settings, new AbortController().signal) };
  } catch (e) {
    return e;
  }
};
(async () => {
  let r = await run([err('Timed out: no answer started within 60s', { retryable: true }), 'fine']);
  ok(r.value === 'fine', 'the fallback model answers after the first one fails');
  ok(log.includes('Model first/model failed: Timed out: no answer started within 60s'), 'the log names the model and the timeout');
  ok(!shown.some((m) => /first\/model/.test(m)), 'the reason is not put on the status line');
  ok(shown.includes('Provider unavailable; checking alternative model…'), 'the status line is unchanged');

  r = await run([err('HTTP 429: Rate limit exceeded', { retryable: true, httpStatus: 429 }), err('HTTP 503: overloaded', { retryable: true, httpStatus: 503 })]);
  ok(log.includes('Model first/model failed: HTTP 429: Rate limit exceeded'), 'a rate limit is logged once, without a doubled HTTP code');
  ok(log.includes('Model second/model failed: HTTP 503: overloaded'), 'the second failed try is logged too');
  ok(r.providerUnavailable === true, 'both failing still ends as provider unavailable');

  r = await run([err('Provider returned incomplete answer (finish reason: unknown): upstream gone', { retryable: true, httpStatus: 502 }), 'fine']);
  ok(log.some((m) => m.startsWith('Model first/model failed (HTTP 502): Provider returned incomplete answer')), 'a code that is not in the message is added');

  r = await run([err('HTTP 401: User not found.', { httpStatus: 401 })]);
  ok(r.message === 'HTTP 401: User not found.', 'a non-retryable error is still thrown at once');
  ok(log.includes('Model first/model failed: HTTP 401: User not found.'), 'and its reason is logged');

  r = await run([err('x'.repeat(500) + '\n\nmore', { retryable: true }), 'fine']);
  ok(Math.max(...log.map((m) => m.length)) < 260 && !log.some((m) => /\n/.test(m)), 'a long reason is cut and kept on one line');
  process.exit(bad ? 1 : 0);
})();
