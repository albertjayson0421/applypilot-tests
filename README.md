# ApplyPilot tests

Development tests for the ApplyPilot AI extension (`../ApplyPilot`, or set `APPLYPILOT_DIR`). Not part of the extension upload.

```
npm test              # offline: syntax, manifest, unit/DOM tests, fixture corpus (jsdom)
npm run test:live     # real sites in headless Chrome (needs network); never submits
```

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

Then review the printed field list. If it is wrong (the bug being reported), edit `expected.json` to the correct result and add `"knownIssue": "..."` to `meta.json`. The test then reports TODO instead of FAIL until the fix lands. After an intended change, re-accept with:

```
npm run fixture -- <name> --accept
```

Limits: jsdom does not run the site's own JavaScript or apply its CSS, so fixtures check detection (questions, types, required/existing/manual, options already in the HTML). Opening custom dropdowns and filling are covered by the live tests. Shadow DOM content is not copied (`meta.shadowHosts` counts the hosts).
