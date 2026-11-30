# Tasks: Port the guided interface

## 1. Localization foundation

- [ ] 1.1 Implement `app/js/i18n.js` (`t`, plurals, number formatting, `data-i18n` rendering, language detection and switch, `tfp:lang`) with unit tests for detection order, fallback and placeholders; verify `node --test tests/i18n.test.mjs` passes
- [ ] 1.2 Add `tools/i18n-check.mjs` (`npm run i18n:check`): keys used in code/HTML vs. `en.json`, missing keys per language; verify it fails on an injected unknown key

## 2. Structured warnings

- [ ] 2.1 Change core modules to return warning objects `{code, severity, step, params}` using the codes from the golden files; verify golden warning-code comparison still passes
- [ ] 2.2 Write `warning.*` entries in `en.json` and `de.json` for every code; verify a test enumerates all codes emitted on fixtures and finds a string for each

## 3. Port the wizard

- [ ] 3.1 Port `index.html` and `css/app.css` with English class names, ids and `data-i18n` keys; verify the page loads without console errors
- [ ] 3.2 Port `ui/state.js`, `ui/steps.js`, `ui/messages.js` (structured warnings, scale button from params); verify stepper status unit tests
- [ ] 3.3 Port `ui/preview.js` (zoom/pan, drawing tools, draggable cuts) and add keyboard drawing mode per design D6; verify the keyboard drawing E2E scenario
- [ ] 3.4 Port `ui/rooms.js`, `ui/plates.js`, `main.js`; localize legend, 3MF part names, IFC object names; verify exported legend in both languages in E2E
- [ ] 3.5 Add header language switch, "About / Licenses" dialog reading `LICENSE` and `THIRD_PARTY_NOTICES.md` inlined at build time; verify both work offline in the E2E test
- [ ] 3.6 Migrate local storage keys `tastmodell:*` → `tfp:*` (copy, do not delete); verify with a seeded storage in E2E
- [ ] 3.7 Write complete `de.json` (port of existing German texts) and `en.json`; verify `npm run i18n:check` reports zero missing keys for both

## 4. End-to-end test

- [ ] 4.1 Port `browser-pruefung.mjs` to `tests/e2e/workflow.mjs` using synthetic fixtures (IFC + layered PDF): all steps, all downloads, cut add/move/remove, project save/load; run for `en` and `de`, over HTTP and from `file://`; verify zero console errors
- [ ] 4.2 Add axe-core (vendored for tests only, MPL-2.0, listed as dev dependency) audit per step and a contrast check for both themes; verify no serious/critical findings
- [ ] 4.3 Capture screenshots per step, language and width (1400/1000/800 px) as CI artifacts; verify they are uploaded
- [ ] 4.4 Add the E2E job to `ci.yml` with cached headless Chrome; verify green on GitHub

## 5. User documentation

- [ ] 5.1 Write `docs/user-guide.md` (each of the seven steps with screenshots, what to check, typical problems) and `docs/accessibility.md` (app accessibility features and known limits); verify screenshots come from the CI run and all links resolve
- [ ] 5.2 Write `docs/translating.md` (adding a language, key conventions, checking completeness); verify by adding a dummy language in a test branch following only the document
