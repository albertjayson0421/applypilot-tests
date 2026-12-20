// v0.5.13: outside OpenRouter the model is asked not to think first (a reasoning model spent 8,000 and 16,000 tokens and never
// wrote the files), a length stop says how much was answer and how much reasoning, problem-details errors show their reason,
// Generate answers is streamed on slow providers, and one free model's HTTP 400 does not end a free-only round.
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
let bad = 0;
const ok = (c, n) => {
  console.log(c ? 'PASS' : 'FAIL', n);
  if (!c) bad++;
};
const NVIDIA = 'https://integrate.api.nvidia.com/v1/chat/completions',
  OPENROUTER = 'https://openrouter.ai/api/v1/chat/completions';
const enc = new TextEncoder();
const d = (x) => 'data: ' + JSON.stringify(x) + '\n\n';
const sse = (text) => ({
  ok: true,
  status: 200,
  headers: { get: () => 'text/event-stream' },
  body: new ReadableStream({
    start(c) {
      c.enqueue(enc.encode(text));
      c.close();
    },
  }),
});
const json = (status, body) => ({ ok: status < 300, status, statusText: '', headers: { get: () => 'application/json' }, json: async () => body });
const good = { choices: [{ message: { content: 'OK' }, finish_reason: 'stop' }] };

(async () => {
  // ---- modelRequest ----
  {
    const sent = [];
    let reply;
    const fetch = async (u, o) => {
      const body = JSON.parse(o.body);
      sent.push(body);
      return reply(body);
    };
    eval('async ' + grab('modelRequest'));
    const call = async (url, model, opt = {}) => {
      sent.length = 0;
      try {
        return { value: await modelRequest([], { key: 'secret-key', url: new URL(url) }, model, new AbortController().signal, opt) };
      } catch (e) {
        return { error: e };
      }
    };
    reply = () => json(200, good);
    let r = await call(NVIDIA, 'm1');
    ok(r.value === 'OK' && sent[0].chat_template_kwargs?.enable_thinking === false && !sent[0].reasoning, 'NVIDIA: the model is asked not to think');
    r = await call(OPENROUTER, 'm1');
    ok(r.value === 'OK' && !sent[0].chat_template_kwargs && sent[0].reasoning?.effort === 'low', 'OpenRouter: request unchanged');

    // An endpoint that refuses the setting
    reply = (b) => (b.chat_template_kwargs ? json(400, { error: { message: 'Unrecognized request argument supplied: chat_template_kwargs' } }) : json(200, good));
    r = await call('https://api.strict.example/v1/chat/completions', 'm2');
    ok(r.value === 'OK' && sent.length === 2 && sent[0].chat_template_kwargs && !sent[1].chat_template_kwargs, 'refused setting: same request once more without it');
    r = await call('https://api.strict.example/v1/chat/completions', 'm2');
    ok(r.value === 'OK' && sent.length === 1 && !sent[0].chat_template_kwargs, 'the refusal is remembered for that endpoint and model');
    reply = (b) => (b.chat_template_kwargs ? json(422, {}) : sse(d({ choices: [{ delta: { content: 'hi' }, finish_reason: 'stop' }] }) + 'data: [DONE]\n\n'));
    r = await call('https://api.strict.example/v1/chat/completions', 'm3', { stream: true });
    ok(r.value === 'hi' && sent.length === 2 && sent[1].stream === true, 'the repeat keeps the stream');
    // A 400 for another reason is not hidden
    reply = () => json(400, { error: { message: 'model not found' } });
    r = await call(NVIDIA, 'm4');
    ok(r.error?.message === 'HTTP 400: model not found' && sent.length === 2, 'another HTTP 400 is still reported: ' + r.error?.message);

    // Problem details (RFC 7807)
    reply = () => json(410, { type: 'about:blank', title: 'Gone', status: 410, detail: "The model 'x' has reached its end of life on 2026-08-26T09:00:00Z" });
    r = await call(NVIDIA, 'm5');
    ok(/^HTTP 410: The model 'x' has reached its end of life/.test(r.error?.message || ''), 'problem details: the detail is shown: ' + r.error?.message);
    reply = () => json(403, { title: 'Forbidden', status: 403 });
    r = await call(NVIDIA, 'm5');
    ok(r.error?.message === 'HTTP 403: Forbidden', 'problem details without detail: the title is shown');
    reply = () => json(401, { detail: 'bad key secret-key' });
    r = await call(NVIDIA, 'm5');
    ok(r.error?.message === 'HTTP 401: bad key [redacted]', 'the key is still hidden in such a reason');

    // Length stop: what was answer, what was reasoning
    reply = () =>
      sse(
        d({ choices: [{ delta: { reasoning_content: 'x'.repeat(700) } }] }) +
          d({ choices: [{ delta: { reasoning_content: 'y'.repeat(300), content: '{"a"' } }] }) +
          d({ choices: [{ delta: {}, finish_reason: 'length' }] }) +
          'data: [DONE]\n\n',
      );
    r = await call(NVIDIA, 'm1', { stream: true });
    ok(
      r.error?.message === 'Provider returned incomplete answer (finish reason: length) · answer text 4 characters, reasoning 1000 characters' &&
        r.error.retryable === true,
      'stream: ' + r.error?.message,
    );
    reply = () => json(200, { choices: [{ message: { content: '', reasoning_content: 'z'.repeat(50) }, finish_reason: 'length' }] });
    r = await call(NVIDIA, 'm1');
    ok(/finish reason: length\) · answer text 0 characters, reasoning 50 characters$/.test(r.error?.message || ''), 'plain answer: ' + r.error?.message);
    reply = () => json(200, { choices: [{ message: { content: '' }, finish_reason: 'stop' }] });
    r = await call(NVIDIA, 'm1');
    ok(r.error?.message === 'Provider returned incomplete answer (finish reason: stop)', 'other stops are worded as before');
  }

  // ---- ai() ----
  {
    const calls = [],
      log = [];
    const logStatus = (m) => log.push(m);
    const status = logStatus;
    const preferredModels = new Map(),
      modelCooldown = new Map(),
      incompatibleModels = new Set();
    const incompatibleError = (e) => !!e.incompatible;
    const noteUsage = () => {};
    let endpoint = NVIDIA;
    const apiConfig = async () => ({ key: 'k', url: new URL(endpoint) });
    const discoverFree = async () => ['a/one:free', 'b/two:free', 'c/three:free'];
    let replies = {};
    const modelRequest = async (messages, config, model, signal, opts) => {
      calls.push({ model, opts });
      const r = replies[model];
      if (!r || r.error) throw r?.error || Object.assign(Error('HTTP 429: x'), { retryable: true, httpStatus: 429 });
      return r.value;
    };
    eval(grab('freeId'));
    eval(grab('tryNote'));
    eval('async ' + grab('ai'));
    const run = async (settings, r, options) => {
      calls.length = log.length = 0;
      modelCooldown.clear();
      preferredModels.clear();
      replies = r;
      try {
        return { value: await ai([], settings, new AbortController().signal, options) };
      } catch (e) {
        return { error: e };
      }
    };
    const paid = { consent: true, model: 'p/one', fallbackModel: 'p/two' };
    let r = await run(paid, { 'p/one': { value: '[]' } }, { tokens: 4096, patient: true });
    ok(r.value === '[]' && calls[0].opts.stream === true && calls[0].opts.timeout === 180000, 'slow provider: answers are received as a stream, 3 minutes in all');
    endpoint = OPENROUTER;
    r = await run(paid, { 'p/one': { value: '[]' } }, { tokens: 4096, patient: true });
    ok(r.value === '[]' && !calls[0].opts.stream && calls[0].opts.timeout === undefined, 'OpenRouter: answers are asked as before');
    r = await run(paid, { 'p/one': { value: '{}' } }, { tokens: 8000, timeout: 180000, stream: true });
    ok(calls[0].opts.stream === true && calls[0].opts.timeout === 180000, 'tailoring call is unchanged');

    // Free-only: one model's HTTP 400 does not end the round
    const invalid = { error: Object.assign(Error('HTTP 400: Provider returned error'), { httpStatus: 400 }) };
    const free = { consent: true, model: 'a/one:free', fallbackModel: 'b/two:free', freeOnly: true };
    r = await run(free, { 'a/one:free': invalid, 'b/two:free': invalid, 'c/three:free': { value: 'done' } });
    ok(r.value === 'done' && calls.length === 3, 'free-only: after HTTP 400 the next free model is tried');
    r = await run(free, { 'a/one:free': { error: Object.assign(Error('HTTP 401: no'), { httpStatus: 401 }) }, 'b/two:free': { value: 'x' } });
    ok(r.error?.message === 'HTTP 401: no' && calls.length === 1, 'free-only: a refused key still stops at once');
    // Paid: an invalid request is reported at once, as before
    r = await run(paid, { 'p/one': { error: Object.assign(Error('HTTP 400: bad'), { httpStatus: 400 }) }, 'p/two': { value: 'x' } });
    ok(r.error?.message === 'HTTP 400: bad' && calls.length === 1, 'paid: HTTP 400 is reported at once, no other model');
  }

  // ---- source ----
  ok(/timeout: 60000, tokens: 256/.test(src) && !/timeout: 15000, tokens: 256/.test(src), 'connection test waits up to 60 seconds');
  ok(/patient: true/.test(src), 'Generate answers asks for the patient mode');
  process.exit(bad ? 1 : 0);
})();
