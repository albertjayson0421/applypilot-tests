// v0.5.39: a required mark the page draws with CSS or names only in the title's class. Ashby (Hire Hangar): the question title has
// class "_required_f7cvd_91" and the * comes from ::after, with no required attribute on the radios or the location combobox.
const { page, fn } = require('./lib/page');
// jsdom does not compute ::after: Chrome's answer for this page's <style> rules is given here.
async function scanHtml(html) {
  const w = page(html);
  const own = w.getComputedStyle.bind(w);
  w.getComputedStyle = (el, p) => (p ? { content: p === '::after' && el.matches('._required_f7cvd_91,.star-title') ? '"*"' : 'none' } : own(el));
  w.eval('(' + fn('shadowDom') + ')')();
  const r = await w.eval('(' + fn('scanPage') + ')')();
  w.close();
  return r;
}

const R = (q, name, opts) =>
  `<div data-field-path="${name}"><fieldset class="_container_8c4kb_28 _fieldEntry_1jxsh_28 ashby-application-form-input-radio-group"><label class="_heading_f7cvd_52 _required_f7cvd_91 _label_1jxsh_42 ashby-application-form-question-title" for="${name}">${q}</label>` +
  opts.map((o, i) => `<div class="_option_8c4kb_34"><span><input type="radio" id="${name}-${i}" name="${name}"></span><label for="${name}-${i}" class="_label_8c4kb_42 ashby-application-form-input-radio-group-option-label">${o}</label></div>`).join('') +
  `</fieldset></div>`;

const html = `<style>._required_f7cvd_91::after{content:"*"} .star-title::after{content:"*"}</style><form>
${R('What is your English proficiency?', 'eng', ['Beginner', 'Fluent', 'None'])}
<div class="_fieldEntry_1jxsh_28 ashby-application-form-field-entry"><label class="_heading_f7cvd_52 _required_f7cvd_91 _label_1jxsh_42 ashby-application-form-question-title" for="_systemfield_location">What country will you be located in?</label><div class="_description_1jxsh_48 ashby-application-form-question-description"><p>Please choose the country you will spend more than 50% of your time in.</p></div><div class="_inputContainer_6x934_28"><input class="ashby-application-form-input-autocomplete" placeholder="Start typing..." aria-autocomplete="list" aria-expanded="false" aria-haspopup="listbox" role="combobox"><button type="button"></button></div></div>
<div class="entry"><div class="star-title">Portfolio link</div><div class="box"><input type="text" name="portfolio"></div></div>
<div class="entry"><label class="_heading_f7cvd_52 ashby-application-form-question-title" for="note">Anything else?</label><textarea id="note"></textarea></div>
<div class="entry"><label class="field-label not-required" for="ref">Referral code</label><input id="ref" type="text"></div>
<div class="entry"><label class="required" for="nick">Nickname (optional)</label><input id="nick" type="text"></div>
</form>`;

(async () => {
  let bad = 0; const check = (ok, name) => { console.log(ok ? 'PASS' : 'FAIL', name); if (!ok) bad++; };
  const fs = (await scanHtml(html)).fields;
  const by = (re) => fs.find((f) => re.test(f.question));
  const show = fs.map((f) => f.type + ':' + f.question + ':' + f.required).join(' | ');
  check(by(/English proficiency/)?.required === true, 'Ashby radio group: title class "_required_…" makes it required (' + show + ')');
  check(by(/country will you be located/)?.required === true, 'Ashby location combobox: required');
  check(by(/Portfolio link/)?.required === true, 'title with a * drawn by ::after: required');
  check(by(/Anything else/)?.required === false, 'title without a mark: not required');
  check(by(/Referral code/)?.required === false, '"not-required" class is not a required mark');
  check(by(/Nickname/)?.required === false, 'a title that says optional is not required');
  process.exit(bad ? 1 : 0);
})();
