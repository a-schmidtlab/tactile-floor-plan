# Proposal: Port the guided interface

## Why

The private tool's seven-step wizard is what makes the pipeline usable for architects, orientation and mobility trainers and makers, but every label, message and help text is hard-coded in German. Public users need an English interface; existing German-speaking users should keep theirs. The port is also the moment to fix one structural weakness: warnings are mapped to wizard steps by matching German text.

## What Changes

- Port the wizard (`index.html`, `css/app.css`, `main.js`, `ui/*.js`) with English identifiers and comments.
- Introduce a small **localization layer**: all user-visible strings in `app/i18n/en.json` and `app/i18n/de.json`, English as default and fallback, language chosen from the browser and switchable in the header, choice remembered locally.
- Localize everything the user sees or downloads in human-readable form: UI, help, warnings, legend, 3MF part names, IFC object names. Technical identifiers stay English (see `cad-export`).
- Replace text matching of warnings by **structured warnings** (code, severity, step, parameters) produced by the core; the UI renders them from the language file.
- Keep and document the existing accessibility features; add keyboard alternatives for drawing tools (crop, added areas, guide paths) which today need a mouse or touch.
- Add an "About / Licenses" dialog (MIT license, third-party notices, version, link to the repository).
- Port the headless browser test to synthetic fixtures and run it in CI for both languages.
- Write the English user guide.

## Capabilities

### New Capabilities

- `guided-workflow`: the seven steps, their content, status, navigation and preview behavior.
- `ui-localization`: language selection, string catalogues, fallback, localized outputs, adding a language.
- `ui-accessibility`: keyboard, screen reader, contrast, motion and target-size requirements for the app itself.

### Modified Capabilities

None (the core capabilities are unchanged; structured warnings are an internal contract).

## Out of scope

- Languages other than English and German (the structure allows community translations later).
- Visual redesign; layout and styling are ported as they are.
- Configurable braille tables and room-type rules (see `generalize-regional-profiles`).

## Impact

- New files under `app/` (UI), `app/i18n/`, `tests/e2e/`.
- Core modules emit warning objects instead of strings (internal API change, covered by golden warning codes).
- CI needs a headless Chrome (installed by `@puppeteer/browsers`).
