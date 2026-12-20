// v0.5.2: tailoring is asked as a stream. The answer is put together from its pieces, the progress is reported, a model that
// never starts or stops half-way is given up early, and every answered request is counted with the tokens the provider reported.
const src = require('fs').readFileSync(process.argv[2] || require('path').join(require('./ext'), 'panel.js'), 'utf8');
const grab = (n) => {
  const i = src.indexOf('function ' + n + '(');
  let d = 0, j = src.indexOf('{\n', i);
  for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; }
  return src.slice(i, j + 1);
};
let reply, sent;
const fetch = async (u, o) => { sent = JSON.parse(o.body); return typeof reply === 'function' ? reply(o, sent) : reply; };
eval('async ' + grab('modelRequest'));
eval(grab('tailorProgress'));
let bad = 0;
const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const enc = new TextEncoder();
// parts: strings sent as they are, numbers are pauses in ms; hang: the stream is never closed
const sse = (parts, { hang = false } = {}) => (o) => ({
  ok: true, status: 200, headers: { get: () => 'text/event-stream; charset=utf-8' },
  body: new ReadableStream({
    async start(c) {
      o.signal.addEventListener('abort', () => { try { c.error(Object.assign(Error('aborted'), { name: 'AbortError' })); } catch {} });
      for (const p of parts) { if (typeof p === 'number') await new Promise((r) => setTimeout(r, p)); else try { c.enqueue(enc.encode(p)); } catch { return; } }
      if (!hang) try { c.close(); } catch {}
    },
  }),
});
const d = (x) => 'data: ' + JSON.stringify(x) + '\n\n';
const piece = (t, extra = {}) => d({ choices: [{ delta: { content: t }, ...extra }] });
const call = async (opt = {}) => {
  const seen = { texts: [], usage: [] };
  try {
    seen.value = await modelRequest([], { key: 'secret-key', url: new URL('https://openrouter.ai/api/v1/chat/completions') }, 'm', new AbortController().signal,
      { stream: true, onText: (t) => seen.texts.push(t), onUsage: (u) => seen.usage.push(u), ...opt });
  } catch (e) { seen.error = e; }
  return seen;
};
(async () => {
  // 1. A normal stream, cut at awkward places, with a keep-alive comment
  const all = piece('{"sum') + ': OPENROUTER PROCESSING\n\n' + piece('mary":"x"}') + d({ choices: [{ delta: {}, finish_reason: 'stop' }] }) + d({ choices: [], usage: { prompt_tokens: 900, completion_tokens: 40 } }) + 'data: [DONE]\n\n';
  reply = sse([all.slice(0, 17), all.slice(17, 60), all.slice(60)]);
  let r = await call();
  ok(r.value === '{"summary":"x"}', 'pieces are put together: ' + r.value);
  ok(sent.stream === true && sent.stream_options?.include_usage === true, 'the request asks for a stream with usage');
  ok(r.texts.length === 2 && r.texts[1] === '{"summary":"x"}', 'progress is reported with the text so far');
  ok(r.usage.length === 1 && r.usage[0].prompt_tokens === 900 && r.usage[0].completion_tokens === 40, 'tokens the provider reported are counted once');
  // 2. No piece ever comes: given up after the start limit, fallback may be tried
  reply = sse([': OPENROUTER PROCESSING\n\n'], { hang: true });
  let t = Date.now(); r = await call({ startTimeout: 300, timeout: 5000 });
  ok(r.error?.message === 'Timed out: no answer started within 0.3s' && r.error.retryable === true && Date.now() - t < 2000, 'a model that never starts is given up early: ' + r.error?.message);
  ok(r.usage.length === 1 && r.usage[0] === null, 'that request is counted, without tokens');
  // 3. Starts, then stops arriving
  reply = sse([piece('{"a"'), 1500], { hang: true });
  r = await call({ startTimeout: 300, idleTimeout: 400, timeout: 5000 });
  ok(r.error?.message === 'Timed out: the answer stopped arriving for 0.4s' && r.error.retryable === true, 'an answer that stops half-way is given up: ' + r.error?.message);
  // 4. Stream closed without its end: not taken as a whole answer
  reply = sse([piece('{"a":1')]);
  r = await call();
  ok(/finish reason: unknown/.test(r.error?.message || '') && r.error.retryable === true && r.value === undefined, 'a stream cut off without its end mark is not an answer');
  // 5. Cut at the length limit
  reply = sse([piece('{"a":1'), d({ choices: [{ delta: {}, finish_reason: 'length' }], usage: { prompt_tokens: 10, completion_tokens: 8000 } }), 'data: [DONE]\n\n']);
  r = await call();
  ok(r.error?.message === 'Provider returned incomplete answer (finish reason: length) · answer text 6 characters, reasoning 0 characters' && r.usage[0]?.completion_tokens === 8000, 'length cut-off is reported with what arrived, its tokens counted');
  // 6. Failure inside the stream
  reply = sse([piece('{"a"'), d({ error: { message: 'Upstream overloaded', code: 502 }, choices: [{ delta: {}, finish_reason: 'error' }] }), 'data: [DONE]\n\n']);
  r = await call();
  ok(r.error?.message === 'Provider returned incomplete answer (finish reason: error): Upstream overloaded' && r.error.retryable === true && r.error.httpStatus === 502, 'a failure inside the stream shows its reason: ' + r.error?.message);
  // 7. Provider ignores "stream" and answers the plain way
  reply = { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: 'plain' } }], usage: { prompt_tokens: 5, completion_tokens: 1 } }) };
  r = await call();
  ok(r.value === 'plain' && r.usage[0].prompt_tokens === 5, 'a plain answer to a stream request is read the plain way');
  // 8. Endpoint refuses streaming: asked again without it
  let n = 0;
  reply = (o, body) => { n++; return body.stream ? { ok: false, status: 400, json: async () => ({ error: { message: 'Unknown parameter: stream_options' } }) } : { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: 'second' } }] }) }; };
  r = await call();
  ok(r.value === 'second' && n === 2 && r.usage.length === 1 && r.usage[0] === null, 'an endpoint without streaming is asked the plain way; no token count is counted as unknown');
  // 9. Without stream nothing changes in the request
  reply = { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: 'x' } }] }) };
  await modelRequest([], { key: 'k', url: new URL('https://example.com/v1') }, 'm', new AbortController().signal);
  ok(!('stream' in sent) && !('stream_options' in sent), 'ordinary requests are not streamed');
  // 10. Progress wording
  ok(tailorProgress('{"title":"X","summary":"Seasoned engineer') === 'Writing a resume and cover letter for this job… summary · 5 words so far', 'progress: ' + tailorProgress('{"title":"X","summary":"Seasoned engineer'));
  const p = tailorProgress('{"summary":"a","skills":[],"experience":[{"title":"Dev","company":"A","bullets":["x"]},{"title":"Lead","company":"B"');
  ok(/experience, job 2 · \d+ words so far$/.test(p), 'progress names the job being written: ' + p);
  ok(/cover letter · /.test(tailorProgress('{"experience":[{"company":"A"}],"education":[],"coverLetter":"Dear')), 'progress reaches the cover letter');
  ok(tailorProgress('') === 'Writing a resume and cover letter for this job… 0 words so far', 'progress before any part');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('ERR', e); process.exit(2); });
