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
  process.exit(bad ? 1 : 0);
})();
