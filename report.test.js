// Report problem (v0.4.49): snapshotForm removes personal data but keeps the form structure the scanner needs.
const { fn, page, scanHtml } = require('./lib/page');
let bad = 0;
const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };

const html = `<header>Signed in as Jane Doe · jane.doe@example.com</header>
<script>window.token='abc'</script><style>.x{}</style><!-- comment -->
<form action="/apply?user=jane.doe@example.com">
<input type="hidden" name="csrf" value="SECRET-TOKEN-123">
<label for="fn">First name *</label><input id="fn" name="first" required>
<label for="em">Email *</label><input id="em" type="email" required>
<label for="ph">Phone</label><input id="ph" type="tel" placeholder="+1 (555) 555-5555">
<label for="web">Website</label><input id="web" value="https://">
<label for="cl">Cover letter</label><textarea id="cl"></textarea>
<label for="ct">Country</label><select id="ct"><option value="">Select…</option><option>Philippines</option><option>Annual Mars Base</option></select>
<fieldset><legend>Gender</legend><label><input type="radio" name="g" value="f">Female</label><label><input type="radio" name="g" value="m">Male</label></fieldset>
<div class="upload"><span>Resume</span><span class="file-name">Jane_Doe_Resume.pdf</span><input type="file" aria-hidden="true" tabindex="-1"></div>
<div style="display:none"><label for="hid">Hidden</label><input id="hid"></div>
<div contenteditable="true" aria-label="Notes">Private notes by Jane</div>
<svg><path d="M0 0L10 10"/></svg>
<button type="button" onclick="steal()">Next</button>
</form>`;

(async () => {
  const w = page(html, 'https://jobs.example.com/apply/123456789?ref=jane.doe@example.com');
  const d = w.document;
  d.getElementById('fn').value = 'Jane';
  d.getElementById('em').value = 'jane.doe@example.com';
  d.getElementById('ph').value = '+63 950 618 6342';
  d.getElementById('cl').value = 'I am Jane and I love building things for the web.';
  d.getElementById('ct').value = 'Philippines';
  d.querySelector('input[value=f]').checked = true;
  const snap = w.eval('(' + fn('snapshotForm') + ')')(['Jane Doe', 'Jane', 'Doe', 'jane.doe@example.com', 'Jane_Doe_Resume.pdf', 'Jane_Doe_Resume']);
  const out = snap.html;
  const before = await scanHtml(html, 'https://jobs.example.com/apply');
  const after = await scanHtml(out, 'https://jobs.example.com/apply');
  w.close();

  ok(!/Jane|jane\.doe|Doe/.test(out), 'name and email removed (text, attributes, file name)');
  ok(!/950|6342/.test(out), 'typed phone number removed');
  ok(!/SECRET-TOKEN/.test(out), 'hidden input values (tokens) removed');
  ok(!/<script|<style|<!--|onclick|steal\(/.test(out), 'scripts, styles, comments and inline handlers removed');
  ok(/value="\[redacted\]"/.test(out) && !/love building/.test(out), 'typed values and textarea text replaced with [redacted]');
  ok(/id="web" value="https:\/\/"/.test(out), 'site default value kept (unchanged by user)');
  ok(!/<option[^>]*selected/.test(out) && !/checked/.test(out), 'user selections and checked radios removed');
  ok(/Annual Mars Base/.test(out), 'whole-word redaction only ("Annual" kept)');
  ok(/placeholder="\[number\]"/.test(out), 'phone-like numbers in attributes replaced');
  ok(/data-ap-hidden/.test(out) && /<path/.test(out) === false, 'hidden elements marked; SVG contents dropped');
  ok(/123456789/.test(snap.url) && !/jane/.test(snap.url), 'URL keeps job id, drops email');
  ok(!/data-applypilot/.test(out), 'ApplyPilot scan markers not copied');
  const q = r => r.fields.map(f => f.question + '|' + f.type).join('\n');
  console.log(after.fields.map(f => [f.question, f.type, f.existing]));
  ok(q(before) === q(after), 'scan of the report copy finds the same questions and types as the live page (' + after.fields.length + ')');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(2); });
