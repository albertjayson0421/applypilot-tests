// v0.5.41: a job search page (careers.joinhgs.com, SAP SuccessFactors) showed one card, "Sort by", for the results sorter.
// Controls of a list of results (sort, results per page, anything inside a search region) are never application questions.
const { scanHtml } = require('./lib/page');

const listing = `<div role="region"><span>Sort by</span>
<div role="combobox" tabindex="0" aria-haspopup="listbox" aria-label="Sort by" aria-expanded="false" aria-controls="lb1">Most Relevant</div>
<ul id="lb1" role="listbox"><li role="option" aria-selected="true">Most Relevant</li><li role="option">Most Recent</li></ul>
<label for="pp">Results per page</label><select id="pp"><option>10</option><option>25</option></select></div>
<div role="search"><label for="loc">Location</label><select id="loc"><option></option><option>Manila</option></select></div>`;

const form = `<form><label for="fn">First name</label><input id="fn" name="fn">
<label for="pref">How would you sort your priorities?</label><select id="pref"><option></option><option>Pay</option><option>Growth</option></select>
<label for="ct">Country</label><select id="ct"><option></option><option>Philippines</option></select></form>`;

(async () => {
  let bad = 0; const check = (ok, name) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) bad++; };
  const l = (await scanHtml(listing)).fields.map((f) => f.question);
  check(!l.some((q) => /^sort by/i.test(q)), 'listing: "Sort by" sorter gets no card (got ' + l.join(' | ') + ')');
  check(!l.some((q) => /per page/i.test(q)), 'listing: "Results per page" gets no card');
  check(!l.includes('Location'), 'listing: a filter inside a search region gets no card');
  const f = (await scanHtml(form)).fields.map((x) => x.question);
  check(f.includes('First name') && f.includes('Country'), 'form: ordinary questions kept (got ' + f.join(' | ') + ')');
  check(f.includes('How would you sort your priorities?'), 'form: a question that mentions sorting is kept');
  process.exit(bad ? 1 : 0);
})();
