// The reason a provider gives for refusing a request must reach the user,
// whatever shape the provider wraps it in.
const src = require('fs').readFileSync(process.argv[2] || require('path').join(require('./ext'), 'panel.js'), 'utf8');
const grab = (n) => {
  const i = src.indexOf('function ' + n + '(');
  let d = 0,
    j = src.indexOf('{\n', i); // body brace, past the destructured options
  for (; j < src.length; j++) {
    if (src[j] === '{') d++;
    else if (src[j] === '}' && --d === 0) break;
  }
  return src.slice(i, j + 1);
};
let reply;
const fetch = async () => reply;
eval('async ' + grab('modelRequest'));
let bad = 0;
const ok = (c, n) => {
  console.log(c ? 'PASS' : 'FAIL', n);
  if (!c) bad++;
};
const ask = async (status, body, statusText = '') => {
  reply = {
    ok: false,
    status,
    statusText,
    json: async () => {
      if (body === undefined) throw Error('not json');
      return body;
    },
  };
  try {
    await modelRequest([], { key: 'secret-key', url: new URL('https://example.com/v1/chat/completions') }, 'm', new AbortController().signal);
    return 'no error';
  } catch (e) {
    return e.message;
  }
};
(async () => {
  ok(
    (await ask(400, [{ error: { code: 400, message: 'Please pass a valid API key', status: 'INVALID_ARGUMENT' } }])) ===
      'HTTP 400: Please pass a valid API key',
    'error wrapped in an array (Google) shows its reason',
  );
  ok((await ask(401, { error: { message: 'User not found.' } })) === 'HTTP 401: User not found.', 'plain error object still shows its reason');
  ok((await ask(403, { message: 'Forbidden for this project' })) === 'HTTP 403: Forbidden for this project', 'top-level message shows');
  ok((await ask(404, undefined)) === 'HTTP 404: no reason given by the provider', 'empty answer says the provider gave no reason');
  ok((await ask(400, [])) === 'HTTP 400: no reason given by the provider', 'empty array says the provider gave no reason');
  ok((await ask(400, { error: { message: 'bad key secret-key' } })) === 'HTTP 400: bad key [redacted]', 'key is still redacted');
  // "200 OK" that carries the provider's own failure (v0.4.123).
  const ask200 = async (body) => {
    reply = { ok: true, status: 200, json: async () => body };
    try {
      return { value: await modelRequest([], { key: 'secret-key', url: new URL('https://example.com/v1/chat/completions') }, 'm', new AbortController().signal) };
    } catch (e) {
      return e;
    }
  };
  let e = await ask200({ error: { message: 'Upstream host timed out secret-key', code: 504 } });
  ok(e.message === 'Provider returned incomplete answer (finish reason: unknown): Upstream host timed out [redacted]', '200 with an error object shows the reason, key redacted');
  ok(e.retryable === true && e.httpStatus === 504, 'such an answer lets the fallback model be tried and keeps the provider code');
  e = await ask200({ choices: [{ finish_reason: 'error', message: { content: '' }, error: { message: 'Overloaded', code: 'overloaded' } }] });
  ok(e.message === 'Provider returned incomplete answer (finish reason: error): Overloaded' && e.retryable === true && e.httpStatus === undefined, 'error on the choice shows its reason');
  e = await ask200({ choices: [] });
  ok(e.message === 'Provider returned incomplete answer (finish reason: unknown)' && e.retryable === true, 'no choices and no reason: plain message, fallback tried');
  e = await ask200({ choices: [{ finish_reason: 'stop', message: { content: '' } }] });
  ok(e.retryable === false, 'an empty answer the model chose to end is not retried');
  e = await ask200({ choices: [{ finish_reason: 'tool_calls', message: { content: null, tool_calls: [{}] } }] });
  ok(e.incompatible === true && e.retryable === false, 'tool-call answer is still incompatible');
  e = await ask200({ choices: [{ finish_reason: 'length', message: { content: 'abc' } }] });
  ok(e.message === 'Provider returned incomplete answer (finish reason: length) · answer text 3 characters, reasoning 0 characters' && e.retryable === true, 'length cut-off says what arrived');
  e = await ask200({ choices: [{ finish_reason: 'stop', message: { content: 'hello' } }] });
  ok(e.value === 'hello', 'a normal answer is returned');
  process.exit(bad ? 1 : 0);
})();
