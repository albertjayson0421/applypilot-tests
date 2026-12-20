// v0.5.11: in free-only mode quick refusals no longer use up the three tries, and a model that accepted the request
// but did not start within a minute gets one long wait when nothing else is left.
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
  shown = [],
  calls = [];
const logStatus = (m) => log.push(m);
const status = (m) => {
  shown.push(m);
  logStatus(m);
};
const preferredModels = new Map(),
  modelCooldown = new Map(),
  incompatibleModels = new Set();
const incompatibleError = (e) => !!e.incompatible;
const noteUsage = () => {};
const apiConfig = async () => ({ key: 'secret-key', url: new URL('https://openrouter.ai/api/v1/chat/completions') });
const catalog = ['a/one:free', 'b/two:free', 'c/three:free', 'd/four:free', 'e/five:free', 'f/six:free', 'g/seven:free', 'h/eight:free', 'i/nine:free'];
const discoverFree = async () => catalog;
// A fake clock: a reply of { after, ... } takes that many milliseconds.
let clock = 1e12;
const realNow = Date.now;
Date.now = () => clock;
let replies = {};
const modelRequest = async (messages, config, model, signal, opts) => {
  calls.push({ model, opts });
  const list = replies[model] || [refused()];
  const r = list.length > 1 ? list.shift() : list[0];
  clock += r.after || 1000;
  if (r.error) throw r.error;
  return r.value;
};
eval(grab('freeId'));
eval(grab('tryNote'));
eval('async ' + grab('ai'));
let bad = 0;
const ok = (c, n) => {
  console.log(c ? 'PASS' : 'FAIL', n);
  if (!c) bad++;
};
const err = (m, o = {}) => Object.assign(Error(m), o);
const refused = () => ({ error: err('HTTP 429: Provider returned error', { retryable: true, httpStatus: 429 }) });
const silent = (s = 60) => ({ after: s * 1000, error: err('Timed out: no answer started within ' + s + 's', { retryable: true }) });
const free = { consent: true, model: 'a/one:free', fallbackModel: 'b/two:free', freeOnly: true };
const run = async (settings, r, options = {}) => {
  log.length = shown.length = calls.length = 0;
  modelCooldown.clear();
  preferredModels.clear();
  replies = r;
  try {
    return { value: await ai([], settings, new AbortController().signal, options) };
  } catch (e) {
    return e;
  }
};
(async () => {
  // The report: one silent model, two refusals, and before v0.5.11 nothing more was tried.
  let r = await run(free, { 'a/one:free': [silent()], 'd/four:free': [{ value: 'files' }] }, { stream: true, tokens: 8000, timeout: 180000 });
  ok(r.value === 'files', 'a fourth free model answers after one silent model and two refusals');
  ok(calls.map((c) => c.model).join() === 'a/one:free,b/two:free,c/three:free,d/four:free', 'tried in order: ' + calls.map((c) => c.model).join());
  ok(preferredModels.size === 1 && [...preferredModels.values()][0] === 'd/four:free', 'the model that answered is used first next time');

  r = await run(free, { 'a/one:free': [silent(), { after: 90000, value: 'late files' }] }, { stream: true, tokens: 8000, timeout: 180000 });
  ok(calls.length === 9 && new Set(calls.map((c) => c.model)).size === 8, 'eight free models are tried, then one more request: ' + calls.length);
  const lastCall = calls[calls.length - 1];
  ok(lastCall.model === 'a/one:free' && lastCall.opts.startTimeout === 180000, 'the silent model gets the long wait (3 minutes to start)');
  ok(lastCall.opts.timeout === 300000 && lastCall.opts.stream === true && lastCall.opts.tokens === 8000, 'with two more minutes in all, the same length limit, as a stream');
  ok(r.value === 'late files', 'and its late answer is used');
  ok(shown.some((m) => m === 'No other model is available; waiting up to 3 minutes for a/one:free to start…'), 'the status says what is waited for');

  r = await run(free, { 'a/one:free': [silent(), silent(180)] }, { stream: true, tokens: 8000, timeout: 180000 });
  ok(r.providerUnavailable === true && calls.length === 9, 'still silent after the long wait: provider unavailable');
  ok(
    r.summary === 'no model answered, 9 tries: 1× Timed out: no answer started within 60s; 7× HTTP 429: Provider returned error; 1× Timed out: no answer started within 180s',
    'the short form counts each reason once: ' + r.summary,
  );
  ok(r.summary.length < 300, 'and fits a card note whole (' + r.summary.length + ' characters)');
  ok(log.filter((m) => /^Model .* failed: /.test(m)).length === 9, 'every failed try is in the report log');

  r = await run(free, { 'a/one:free': [silent()], 'b/two:free': [silent()], 'c/three:free': [silent()] }, { stream: true });
  ok(calls.length === 4 && calls[3].model === 'a/one:free', 'three slow tries end the round (as before), then the first silent model gets the long wait');

  r = await run(free, {}, { stream: true });
  ok(calls.length === 8 && r.providerUnavailable === true, 'only refusals: eight tries, no long wait');
  r = await run(free, { 'a/one:free': [silent()] }, {});
  ok(calls.length === 8, 'a request that is not a stream gets no long wait');
  ok(calls.every((c) => c.model.endsWith(':free')), 'free-only never leaves the free models');

  // Paid models: two tries as before, and never a free model.
  const paid = { consent: true, model: 'x/paid', fallbackModel: 'y/paid' };
  r = await run(paid, { 'x/paid': [refused()], 'y/paid': [refused()] }, { stream: true });
  ok(calls.map((c) => c.model).join() === 'x/paid,y/paid' && r.providerUnavailable === true, 'paid: the two set models only: ' + calls.map((c) => c.model).join());
  ok(r.summary === 'no model answered, 2 tries: 2× HTTP 429: Provider returned error', 'paid summary: ' + r.summary);
  r = await run(paid, { 'x/paid': [silent(), { after: 70000, value: 'paid files' }], 'y/paid': [refused()] }, { stream: true });
  ok(r.value === 'paid files' && calls.map((c) => c.model).join() === 'x/paid,y/paid,x/paid', 'paid: the silent model gets the long wait too, no other model');
  r = await run(paid, { 'x/paid': [{ error: err('HTTP 401: User not found.', { httpStatus: 401 }) }] }, { stream: true });
  ok(r.message === 'HTTP 401: User not found.' && calls.length === 1, 'an error that is not a provider outage still stops at once');

  ok(/'Tailoring failed \(' \+\s*String\(e\.summary \|\| e\.message\)\.slice\(0, 300\)/.test(src), 'the upload card note uses the short form');
  Date.now = realNow;
  process.exit(bad ? 1 : 0);
})();
