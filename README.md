# ApplyPilot tests

Development tests for the ApplyPilot AI extension (`../ApplyPilot`, or set `APPLYPILOT_DIR`). Not part of the extension upload.

```
npm test              # offline: syntax, manifest, unit/DOM tests, fixture corpus (jsdom)
npm run test:live     # real sites in headless Chrome (needs network); never submits
npm run test:matrix   # 12 job platforms: scan + fill with test values; never submits
```

`npm install` is needed once (jsdom, puppeteer-core, the widget libraries). Chrome must be installed (or set `CHROME_PATH`).

`npm test` runs one file after another. `node run.js --lanes=3` runs the files that start neither a server nor a browser three at a time, the others still one after another; `--out=<folder>` keeps the results, so an interrupted run can go on. A file whose cases mostly wait can run them at the same time inside its one process: `lib/cases.js` (`together([async (ok) => { … }, …])`) prints their checks in order.

## Live matrix

`node live-matrix.js [lever,ashby] [--keep]` opens one public job per platform (Greenhouse, Lever, Ashby, Workable, Recruitee, SmartRecruiters, Breezy, Personio, Jobvite, Comeet, Teamtailor, Rippling), scans the form and fills non-sensitive fields with fake test values (`+63 912 345 6789`, `Manila, Philippines`, example.com links). Results go to `reports/matrix-<date>.md/.json`. Notes such as "dropdowns without options at scan" are information, not failures. A bot-protection page is reported as ERR: test that platform by hand. Workday, iCIMS, Taleo, SuccessFactors and UKG need an account and are not covered. Job links expire: replace a dead one in `PLATFORMS`.

`node live-panel.js greenhouse` (or `--url <address> --click <pattern>`) runs the real panel beside one live form: scan, a second scan that must give the same names, test answers without AI, fill, scan. Submitting is blocked. Run it before a release on a few platforms, one after another; `APPLYPILOT_DIR=<folder>` compares with an older copy.

`node live-ashby-state.js` fills a public Ashby form with the real panel and compares what the page sent with what Ashby's server has afterwards: a page can show a box as ticked that the server has lost. It never submits. One run a minute, or Ashby refuses the requests.

## Widget lab

`widgets/pages/*.html` hold Select2, Chosen, Tom Select, Choices.js, flatpickr, MUI, Ant Design and react-datepicker forms. `widgets.test.js` (part of `npm test`) builds them with esbuild, serves them locally and fills them in headless Chrome. Each case checks the library's own state (`window.labState()`), not only the visible text.

The name of a question must not change with the answers around it: `label-value.test.js` scans small forms before and after something is chosen beside a box, in jsdom and in Chrome, and `fixtures/zoho-outforce` is the live form where this went wrong.

The review of v0.5.48 has four files: `submit-confirm.test.js` (what counts as a confirmation, a second click, the next job), `question-pairs.test.js` (which question belongs to which card), `captcha-years.test.js` and `report-words.test.js` (what a report leaves out, models that are gone or resting). `lib/panel.js` runs the real panel beside a small page and hands page scripts copies of their arguments, as Chrome does. `submit-chrome.test.js` does the same in one real Chrome (`lib/chrome-panel.js`): messages that fade in, dialogs, another page, an emptied form, marks that go away. jsdom puts no line break between blocks: a test that depends on one writes it into its page.

`menus.html` holds dropdowns made of a button and a plain list (Comeet with AngularJS and ui-bootstrap, Bootstrap 3 to 5, React-Bootstrap, and the menus of Radix, Headless UI and MUI): `plain-menu.test.js` scans, fills, changes and closes them with the real panel. `menu-rules.test.js` holds small pages for the rule itself: which list belongs to which button, and what is no question.

`late-question.test.js` runs the real panel beside a form that adds a question some time after a choice, as Ashby does. `/reply/<ms>` on the server of `lib/chrome-panel.js` answers after that many milliseconds. `tick-order.test.js` ticks several boxes of one question on pages whose server replies in another order than it was asked. `/track/<ms>` stands for statistics that a website sends beside the answers. `pay-row.test.js` fills a salary whose currency and period are lists beside it, on the saved form of careers-page.com.

`search-list.test.js` runs the real panel beside dropdowns that show a part of their list and search a server for the rest. `upload-button-name.test.js` checks which text names an upload box. `multi-box.test.js` fills lists for several choices drawn by the real libraries (Choices.js 10 and 11, Tom Select, Select2, Chosen) and reads the visible box.

`popups.html` holds dropdowns that open a popup (Radix, cmdk as in shadcn/ui, Headless UI, react-select, MUI) in five kinds of form: on the page, in a Radix or MUI dialog, and in hand-made popups (`popup-dropdowns.test.js`). `chips.html` holds dropdowns for several answers (`chips.test.js`). To see that a new check really catches the old bug, run it on an older copy of the extension: `APPLYPILOT_DIR=<folder> node chips.test.js`. `site-language.html` holds a page with an application form and the language menu of the site, built with seven libraries, in the header or the footer, and groups of round buttons of Radix (`site-language-lab.test.js`; many small pages without a library are in `site-language.test.js` and `radio-label.test.js`). `language-matrix.test.js` and `radio-matrix.test.js` make their pages themselves, every mixture of the parts such a page can have, and check a sample; all of them, one ninth: `node radio-matrix.test.js all 0/9`. `lib/panel.js` puts the real panel beside a small page; `zoho-ashby-reports.test.js` (three problem reports) and `submit-message.test.js` (what a site says after Submit) use it.

## Fixture corpus (regression tests from real sites)

Each folder in `fixtures/` is one real application form:

- `form.html`: copy of the form, with typed values, tokens, scripts and personal details removed
- `meta.json`: where it came from
- `expected.json`: the accepted scan result (question, type, required, existing, manual, option count)

`fixtures.test.js` scans every `form.html` with the current `panel.js` and fails on any difference, so a fix for one site cannot silently break another.

**Add a site from a user report** (the Report problem button in the panel saves `applypilot-report-*.json`):

```
npm run fixture -- <name> --report path/to/applypilot-report-....json --note "what went wrong"
```

**Add a site directly** (headless Chrome; `--click` opens forms behind an Apply button):

```
npm run fixture -- <name> --url "https://..." --click "apply for this job"
```

`--wait <ms>` waits before the form is copied, for sites that load their questions late.

Then review the printed field list. If it is wrong (the bug being reported), edit `expected.json` to the correct result and add `"knownIssue": "..."` to `meta.json`. The test then reports TODO instead of FAIL until the fix lands. After an intended change, re-accept with:

```
npm run fixture -- <name> --accept
```

Limits: jsdom does not run the site's own JavaScript or apply its CSS, so fixtures check detection (questions, types, required/existing/manual, options already in the HTML). Opening custom dropdowns and filling are covered by the live tests. Shadow DOM content is not copied (`meta.shadowHosts` counts the hosts).
