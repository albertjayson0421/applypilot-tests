// v0.4.84 (Zoho Recruit "Autofill Application" box): a link such as "Upload your resume" that only opens the file picker of the same hidden input
// is not an upload-mode switch. The picker is cancelled and the file is attached to the input; a real mode link still has to reveal the input.
const { fn, page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const pdf = { name: 'Resume.pdf', type: 'application/pdf', size: 4, base64: Buffer.from('%PDF').toString('base64'), lastModified: 1 };
// jsdom has no DataTransfer, so the attach step itself cannot run here (it is checked in real Chrome); reaching it proves the upload-mode gate was passed.
const reached = r => /DataTransfer is not defined|^Filled/.test(r);
const run = async (html, wire) => {
  const w = page(html, 'https://jobs.example.com/apply'); const d = w.document; const st = wire(d);
  const s = (await w.eval('(' + fn('scanPage') + ')')()).fields; const f = s.find(x => x.type === 'file');
  const res = await w.eval('(' + fn('fillPage') + ')')([{ id: f.id, value: pdf.name, type: 'file', i: s.indexOf(f), question: f.question, options: [], manual: true, attachment: pdf, recoverable: true }], w.location.href);
  return { res: res[0], d, st };
};
(async () => {
  const zone = `<form><div class="box"><p>Upload resumes/CVs in seconds with the autofill option.</p><div class="up"><input type="file" id="f" name="easy_file" accept="application/pdf,pdf" style="display:none">
   <div id="zone" tabindex="0"><span><a>Upload your resume</a> or drag and drop it here</span></div></div></div><label for="n">Name</label><input id="n"></form>`;
  const a = await run(zone, d => { const st = { pickers: 0, changes: 0 }; const f = d.getElementById('f');
    d.getElementById('zone').addEventListener('click', () => f.click());
    f.addEventListener('click', e => { if (!e.defaultPrevented) st.pickers++; }); f.addEventListener('change', () => st.changes++); return st; });
  ok(reached(a.res), 'picker link over a hidden input: fill goes on to attach the file (' + a.res + ')');
  ok(a.st.pickers === 0, 'the native file picker was cancelled, not left open');
  const mode = `<form><div class="box"><p>Resume</p><div class="up"><input type="file" id="f" name="resume" accept=".pdf" style="display:none"><a href="#" id="m">Attach resume</a> <a href="#">Paste resume</a></div></div><label for="n">Name</label><input id="n"></form>`;
  const b = await run(mode, d => { d.getElementById('m').addEventListener('click', e => { e.preventDefault(); d.getElementById('f').style.display = ''; }); return {}; });
  ok(reached(b.res), 'a real mode link still reveals the input and the fill goes on to attach the file (' + b.res + ')');
  const dead = await run(mode, () => ({}));
  ok(/not activated/.test(dead.res) && dead.d.getElementById('f').files.length === 0, 'a mode link that reveals nothing still reports the problem (' + dead.res + ')');
  console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
