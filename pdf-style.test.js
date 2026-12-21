// v0.5.33: the tailored resume and cover letter PDFs have a designed look: DM Serif Display name, DM Sans text (both embedded in the
// file), a violet-to-rose strip, tinted header, small violet section headings with a hairline, coloured bullet dots, skills in two
// columns, and a tinted box for the bullets of the cover letter. The text stays plain text that a resume reader can take out whole.
const fs = require('fs'); const path = require('path');
const dir = require('./ext');
const T = require(path.join(dir, 'tailor.js'));
const F = require(path.join(dir, 'pdf-fonts.js'));
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const data = {
  title: 'Senior Platform Engineer', summary: 'Engineer with **10+ years** of experience building platforms.',
  skills: [{ category: 'Cloud', items: ['AWS', 'Kubernetes', 'Terraform'] }, { category: 'Languages:', items: ['Python', 'TypeScript'] }, { category: 'Data', items: ['PostgreSQL', 'Redis'] }],
  experience: [{ title: 'Staff Engineer', company: 'Acme Corp', dates: '01/2023 – 08/2026', location: 'Remote', overview: '', bullets: ['Cut costs by **33%** using Terraform', '- Led a team of **12** engineers'] },
    { title: 'Developer', company: 'Globex', dates: '2018 – 2022', location: 'Singapore', overview: 'Inventory platform.', bullets: ['Built REST APIs'] }],
  education: [{ degree: 'BSc Computer Science', school: 'State University', dates: '2011 – 2015', location: 'Singapore' }],
  certifications: ['AWS Architect'], languages: ['English'], company: 'Initrode', gaps: [],
  coverLetter: 'Dear Hiring Team,\n\nI am applying for the role.\n\n**Selected achievements**\n\n- Ran a platform at **99.99%** availability\n- Mentored 12 engineers\n\nThank you for your time.\n\nBest regards,\nJane Doe',
};
const id = { name: 'Jane Doe', title: '', email: 'jane@example.com', phone: '+1 555 0100', address: 'Austin, TX', linkedin: 'linkedin.com/in/janedoe' };
const pdf = T.resumePdf(data, id);
// The page content streams (the embedded font files are streams too, and are left out here).
const streams = (p) => [...p.matchAll(/<< \/Length (\d+) >>\nstream\n/g)].map((m) => p.substr(m.index + m[0].length, Number(m[1])));
const text = streams(pdf).join('\n');
{ const start = Number(pdf.match(/startxref\n(\d+)/)[1]); const offs = [...pdf.slice(start).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]));
  ok(pdf.startsWith('%PDF-1.4') && pdf.slice(start, start + 4) === 'xref' && offs.length > 10 && offs.every((o, i) => pdf.slice(o).startsWith(i + 1 + ' 0 obj')), 'with the font files inside, the cross-reference table still points at every object'); }
ok([...pdf].every((c) => c.charCodeAt(0) < 256) && Buffer.from(btoa(pdf), 'base64').length === pdf.length, 'the file is plain bytes and survives base64');
ok(['DMSans-Regular', 'DMSans-Bold', 'DMSerifDisplay-Regular'].every((n) => pdf.includes('/Subtype /TrueType /BaseFont /' + n + ' ')) && (pdf.match(/\/FontFile2 \d+ 0 R/g) || []).length === 3 && !/Helvetica/.test(pdf), 'DM Sans Regular and Bold and DM Serif Display are embedded; no Helvetica');
for (const k of ['R', 'B', 'S']) { const bin = atob(F[k].data); ok(pdf.includes('<< /Length ' + bin.length + ' /Length1 ' + bin.length + ' >>\nstream\n' + bin + '\nendstream') && bin.charCodeAt(1) === 1 && F[k].w.length === 224 && F[k].w[65 - 32] > 500, 'font ' + F[k].name + ': the whole file is inside, with 224 widths'); }
ok(/\/Encoding \/WinAnsiEncoding/.test(pdf) && /\/FirstChar 32 \/LastChar 255 \/Widths \[\d+( \d+){223}\]/.test(pdf), 'each font carries its widths for the codes 32 to 255');
ok(/\/MediaBox \[0 0 595\.28 841\.89\]/.test(pdf), 'the page is A4');
ok(/\/ShadingType 2/.test(pdf) && /\/GH \d+ 0 R \/GV \d+ 0 R/.test(pdf) && /0 834\.89 cm 0 0 1 1 re W n \/GH sh/.test(text) && /\/GV sh/.test(text), 'page 1 has the gradient strip at the top and the tinted header');
ok(/\/S 31 Tf 0 Tc [\d. ]+ rg [\d.]+ [\d.]+ Td \(Jane Doe\) Tj/.test(text), 'the name is set in the serif face at 31pt, as written in the profile');
ok(/\(STAFF\) Tj/.test(text) && /\(ENGINEER\) Tj/.test(text) && !/SENIOR PLATFORM/.test(text), 'the title line is the person\'s own latest job title, not the target position');
{ const colours = [...text.matchAll(/\/B 10 Tf 0\.85 Tc ([\d. ]+) rg/g)].map((m) => m[1]); ok(colours.length >= 2 && colours[0] !== colours[colours.length - 1], 'the title runs from violet to rose, one whole word at a time'); }
ok(/Senior Platform Engineer/.test(pdf.slice(pdf.lastIndexOf('/Title'))), 'the document title still names the target position');
{ const t2 = streams(T.resumePdf(data, { ...id, title: 'Principal Engineer' })).join('\n'); ok(/\(PRINCIPAL\) Tj/.test(t2) && !/\(STAFF\) Tj/.test(t2), 'a "Title:" line in the profile is used for the title line'); }
ok(T.tailorIdentity('Full name: Jane Doe\nHeadline: Principal Engineer\nEmail: j@x.io').title === 'Principal Engineer' && T.tailorIdentity('Full name: Jane Doe').title === '', 'the profile line Title / Headline is read');
// Contact row: a dot only between two items on one line.
{ const dots = (p) => (streams(p).join('\n').match(/\/R 9 Tf 0 Tc 0\.839 0\.200 0\.541 rg [\d.]+ [\d.]+ Td \(\x95\) Tj/g) || []).length;
  ok(dots(pdf) === 3, 'four contact details on one line: three dots');
  const long = { ...id, address: 'Porac, Pampanga, Philippines', email: 'a.very.long.address.for.this@example-company-mail.com', linkedin: 'linkedin.com/in/jane-doe-with-a-very-long-profile-name-8b26ba44a' };
  ok(dots(T.resumePdf(data, long)) < 3 && /\(linkedin\.com\/in\/jane-doe-with-a-very-long-profile-name-8b26ba44a\) Tj/.test(streams(T.resumePdf(data, long)).join('\n')), 'a detail that does not fit starts a new line without a dot before it or after the line above'); }
// Sections.
{ const at = (s) => text.indexOf('(' + s + ') Tj'); const order = ['SUMMARY', 'PROFESSIONAL EXPERIENCE', 'EDUCATION', 'SKILLS', 'ADDITIONAL INFORMATION'].map(at);
  ok(order.every((x) => x > 0) && order.every((x, i) => !i || x > order[i - 1]), 'sections in order: Summary, Professional Experience, Education, Skills, Additional Information; each heading is one piece of text');
  ok([...text.matchAll(/\/B 9 Tf ([\d.]+) Tc 0\.427 0\.247 0\.878 rg/g)].length === 5 && [...text.matchAll(/ ([\d.]+) Tc /g)].every((m) => Number(m[1]) <= 0.9), 'headings are violet with light letter spacing (0.9pt at most, so a reader does not split the letters)'); }
ok(/\/B 10\.8 Tf 0 Tc [\d. ]+ rg [\d.]+ [\d.]+ Td \(Staff Engineer, \) Tj/.test(text) && /0\.839 0\.200 0\.541 rg [\d.]+ [\d.]+ Td \(Acme Corp\) Tj/.test(text), 'job title in bold, the company in rose');
ok(/\(01\/2023 \x96 08\/2026 \| REMOTE\) Tj/.test(text), 'dates and place on one small grey line');
ok(/\/B 9\.6 Tf 0 Tc [\d. ]+ rg [\d.]+ [\d.]+ Td \(33%\) Tj/.test(text) && /\(Cut costs by \) Tj/.test(text) && !/\*\*/.test(text), '**bold** marks become bold text');
ok((text.match(/\/R 12 Tf 0 Tc 0\.427 0\.247 0\.878 rg [\d.]+ [\d.]+ Td \(\x95\) Tj/g) || []).length === 3 && !/\(- Led/.test(text), 'each bullet has a violet dot, and a "- " written by the model is dropped');
ok(/\(Project Overview: \) Tj/.test(text) && /\(BSc Computer Science, \) Tj/.test(text) && /\(Certifications: \) Tj/.test(text) && /\(Languages: \) Tj/.test(text), 'overview, education, certifications and languages are all there');
{ const xs = ['Cloud', 'Languages', 'Data'].map((c) => Number((text.match(new RegExp('rg ([\\d.]+) [\\d.]+ Td \\(' + c + '\\) Tj')) || [])[1])); ok(xs[0] === 59 && xs.some((x) => x > 300) && xs.every((x) => x === 59 || Math.abs(x - 319.64) < 0.01), 'skills are in two columns: ' + xs.join(', ')); }
// Long resume: several pages, nothing lost, no bullet split over two pages.
{ const big = { ...data, experience: Array.from({ length: 6 }, (_, k) => ({ ...data.experience[0], company: 'Company' + k, bullets: Array.from({ length: 12 }, (_, j) => 'Bullet ' + k + '-' + j + ' ' + 'delivered measurable results across several teams and systems '.repeat(3)) })) };
  const p = T.resumePdf(big, id), s = streams(p); const pages = (p.match(/\/Type \/Page /g) || []).length;
  ok(pages >= 4 && s.length === pages && Array.from({ length: 6 }, (_, k) => k).every((k) => Array.from({ length: 12 }, (_, j) => j).every((j) => s.join('\n').includes('(Bullet ' + k + '-' + j + ' '))), 'a long resume runs over ' + pages + ' pages and keeps every bullet');
  ok(s.slice(1).every((x) => /^BT \/(R 12|B 10\.8|B 9|R 8\.4)/.test(x)), 'every later page starts with a bullet dot or a heading, never in the middle of a bullet');
  const ys = s.flatMap((x) => [...x.matchAll(/rg [\d.]+ ([\d.]+) Td/g)].map((m) => Number(m[1]))); ok(Math.min(...ys) >= 42 && Math.max(...ys) < 842, 'no text below the bottom margin'); }
// Letters the fonts do not hold.
{ const t3 = streams(T.resumePdf(data, { ...id, name: 'Željko Šarić Łukasz' })).join('\n'); ok(/\(Zeljko Saric Lukasz\) Tj/.test(t3), 'a letter with a mark that the fonts do not hold is written as its plain letter'); }
// Cover letter.
const cover = T.coverPdf(data, id, 'December 22, 2026'), ct = streams(cover).join('\n');
ok(/\/S 15 Tf 0 Tc [\d. ]+ rg [\d.]+ [\d.]+ Td \(Dear Hiring Team,\) Tj/.test(ct) && /\(DECEMBER 22, 2026\) Tj/.test(ct), 'cover letter: date and a serif greeting');
ok(/\/B 9 Tf 0\.8 Tc 0\.427 0\.247 0\.878 rg [\d.]+ [\d.]+ Td \(SELECTED ACHIEVEMENTS\) Tj/.test(ct), 'cover letter: the bold line before the bullets is a small heading');
ok(/0\.973 0\.961 0\.992 rg 54\.00 [\d.]+ 487\.28 [\d.]+ re f/.test(ct) && /0\.427 0\.247 0\.878 rg 54\.00 [\d.]+ 2\.40 [\d.]+ re f/.test(ct) && (ct.match(/\/R 12 Tf 0 Tc 0\.839 0\.200 0\.541 rg [\d.]+ [\d.]+ Td \(\x95\) Tj/g) || []).length === 2, 'cover letter: the bullets sit in a tinted box with a violet rule and rose dots');
ok(ct.indexOf('re f') < ct.indexOf('(Ran a platform at ) Tj') && /\/B 10\.4 Tf 0 Tc [\d. ]+ rg [\d.]+ [\d.]+ Td \(99\.99%\) Tj/.test(ct), 'cover letter: the box is drawn under its text');
ok(/\/S 19 Tf 0 Tc [\d. ]+ rg [\d.]+ [\d.]+ Td \(Jane Doe\) Tj/.test(ct) && /\(Best regards,\) Tj/.test(ct), 'cover letter: the name under the sign-off is a serif signature');
ok((ct.match(/\/GH sh/g) || []).length === 2 && /595\.28 0 0 7\.00 0\.00 0\.00 cm/.test(ct) && (cover.match(/\/Type \/Page /g) || []).length === 1, 'cover letter: one page with the strip at the top and at the bottom');
ok(/\(I am applying for the role\.\) Tj/.test(ct) && /\(Thank you for your time\.\) Tj/.test(ct), 'cover letter: every paragraph is there as whole text');
{ const plain = streams(T.coverPdf({ ...data, coverLetter: 'Hello,\n\nOne paragraph only.\n\nRegards,\nJ. Doe' }, id, 'May 1, 2027')).join('\n'); ok(/\(One paragraph only\.\) Tj/.test(plain) && !/re f/.test(plain) && /\(J\. Doe\) Tj/.test(plain), 'a letter without bullets has no box'); }
// Reference example: the banner on every page, in the new layout.
{ const ref = T.resumePdf(data, id, { banner: 'REFERENCE EXAMPLE - NOT FOR SUBMISSION', missing: ['skill: Rust'] }); const rt = streams(ref).join('\n');
  ok((rt.match(/\(REFERENCE EXAMPLE - NOT FOR SUBMISSION\) Tj/g) || []).length === 2 * (ref.match(/\/Type \/Page /g) || []).length && /\(NOT IN YOUR PROFILE\) Tj/.test(rt) && /skill: Rust/.test(rt), 'the reference example keeps its red banner and the list of what is not in the profile'); }
// Without the font file the same layout is written with the standard fonts.
{ const src = fs.readFileSync(path.join(dir, 'tailor.js'), 'utf8').replace("require('./pdf-fonts.js')", 'null'); const m = { exports: {} }; new Function('module', 'require', src)(m, require);
  const p = m.exports.resumePdf(data, id), pt = streams(p).join('\n');
  ok(/BaseFont \/Helvetica /.test(p) && /BaseFont \/Helvetica-Bold /.test(p) && !/FontFile2/.test(p) && /\(Jane Doe\) Tj/.test(pt) && /\(SUMMARY\) Tj/.test(pt) && p.length < 30000, 'if the font file is missing, the PDF is still written, with the standard fonts'); }
// The request to the model, the page and the licence.
{ const sys = T.tailorMessages('rules', { info: '', resume: '' }, [], 'jd')[0].content;
  ok(/KEEP: every job \(title, company, dates, location\) and every education entry exactly as the profile gives them/.test(sys) && /Never add an employer/.test(sys), 'the model is told to keep jobs and education as they are and to rewrite the summary, the bullets and the skills');
  ok(!/KEEP: every job/.test(T.tailorMessages('rules', { info: '', resume: '' }, [], 'jd', true)[0].content), 'the reference example is not bound by that rule'); }
{ const html = fs.readFileSync(path.join(dir, 'panel.html'), 'utf8'); ok(html.indexOf('<script src="pdf-fonts.js">') > 0 && html.indexOf('<script src="pdf-fonts.js">') < html.indexOf('<script src="tailor.js">'), 'the panel loads the font file before the PDF writer'); }
{ const lic = fs.readFileSync(path.join(dir, 'fonts-license.txt'), 'utf8'); ok(/SIL OPEN FONT LICENSE Version 1\.1/.test(lic) && /DM Sans/.test(lic) && /DM Serif Display/.test(lic), 'the licence of the fonts is shipped with the extension'); }
console.log(bad ? bad + ' FAILED' : 'pdf-style: all passed'); process.exitCode = bad ? 1 : 0;
