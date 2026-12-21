// v0.5.26 (We Work Remotely / Code4AI, live run 2026-12-21): the page's only <article> was a card in "Related Jobs", so Job Finder
// read that card instead of the job: company "podcasthub" and salary "$10,000 - $25,000" came from another job. The job's own
// container is the one that holds the page heading; the company comes from "… at Company" in the title or from next to the heading.
const fs = require('fs'), path = require('path');
const dir = require('./ext'); const { page } = require('./lib/page');
let bad = 0; const ok = (c, n) => { console.log(c ? 'PASS' : 'FAIL', n); if (!c) bad++; };
const src = fs.readFileSync(path.join(dir, 'search.js'), 'utf8'), jl = fs.readFileSync(path.join(dir, 'joblinks.js'), 'utf8');
const html = (title, head) => '<html><head><title>' + title + '</title></head><body><div class="content"><section class="job-header">' + head + '</section>' +
  '<section class="job"><div class="description"><p>At Code4AI, you will train frontier AI models to write production-grade Python.</p><p>Pay: $55 – $125/hr. This is a full-time remote role.</p></div></section>' +
  '<section class="jobs"><h2>Related Jobs</h2><article><a href="/remote-jobs/other">Podcast Distribution &amp; Growth Manager</a><span class="company-name">podcasthub</span><span>$10,000 - $25,000 USD</span><span>Contract</span></article></section></div></body></html>';
const load = h => { const w = page(h, 'https://board.example.com/remote-jobs/code4ai-python-coding-ai-trainer'); w.eval(jl); w.eval(src); return w; };
{ const w = load(html('Remote Python Coding AI Trainer at Code4AI', '<h1>Python Coding AI Trainer</h1>'));
  const p = w.eval('scanPublicJob()'), ev = w.eval('universalEvidence()'), c = w.eval('catchJobFacts()');
  ok(/train frontier AI models/.test(p.text), 'the page text holds the job description, not only the related-jobs card');
  ok(ev.company === 'Code4AI', 'the company comes from "… at Company" in the page title, not from another job\'s card: ' + ev.company);
  ok(c.company === 'Code4AI' && /\$55/.test(c.salary) && !/10,000/.test(c.salary), 'the page reader gives this job\'s company and salary: ' + c.company + ' · ' + c.salary);
}
{ const w = load(html('Python Coding AI Trainer', '<h1>Python Coding AI Trainer</h1><span class="company-name">Code4AI</span>'));
  const ev = w.eval('universalEvidence()'), c = w.eval('catchJobFacts()');
  ok(ev.company === 'Code4AI' && c.company === 'Code4AI', 'no company in the title: the one next to the heading is read: ' + ev.company + ' / ' + c.company);
}
{ const w = load(html('Python Coding AI Trainer', '<h1>Python Coding AI Trainer</h1>'));
  ok(w.eval('universalEvidence()').company === '', 'no company near the heading: none is taken from the related-jobs card');
}
{ const w = load('<html><head><title>Jobs</title></head><body><nav>menu</nav><main><h1>Backend Engineer</h1><p>We build APIs for our customers every day.</p></main><article><span class="company-name">Other Co</span></article></body></html>');
  const p = w.eval('scanPublicJob()');
  ok(/We build APIs/.test(p.text) && !/Other Co|menu/.test(p.text), 'a page with <main> around the heading is read as before');
}
if (bad) { console.log(bad + ' FAILED'); process.exit(1); } console.log('All finder-container checks passed');
