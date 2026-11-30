# Design: Port the guided interface

## Context

The private UI is framework-free HTML/CSS/JS: `index.html` holds all seven step sections, `main.js` wires the worker and the steps, `ui/` holds state, stepper, messages, preview (SVG with zoom/pan and drawing tools), room table and plate list. About 1,700 lines, roughly 200 lines contain German text. Warnings arrive from the core as German strings and are assigned to steps by regular expressions (`schrittFuer`).

## Goals / Non-Goals

**Goals:**
- Same workflow and look, fully in English or German.
- Strings in data files so that a translator never touches code.
- Warnings that can be rendered in any language and assigned to steps reliably.

**Non-Goals:**
- A UI framework, a build step for development, or an i18n library.
- Right-to-left layout (not needed for en/de; noted for future languages).

## Decisions

### D1 Own minimal i18n instead of a library
A 60-line module: `t(key, params)` with `{name}` placeholders, plural forms via `Intl.PluralRules`, numbers via `Intl.NumberFormat`, and static HTML translated through `data-i18n`, `data-i18n-attr` attributes on load and on language switch. **Alternatives:** i18next or FormatJS — rejected: extra vendored dependency for a few hundred strings, and the project avoids a build step.

### D2 Language files as JSON, flat dotted keys
`app/i18n/en.json` is the source of truth; keys like `step.load.title`, `warning.wall.thickened`. The single-file build inlines all language files. A test checks that every key used in code and HTML exists in `en.json`, and reports keys missing in other languages (German must be complete for a release; other languages may be partial and fall back to English).

### D3 Language selection
Order: saved choice (`localStorage` key `tfp:lang`) → first supported `navigator.languages` entry → English. Switching re-renders the current step without losing state or focus.

### D4 Structured warnings
Core functions return `{code, severity: "info"|"warning"|"error", step, params}`; `step` is assigned in the core where the cause is known (e.g. `tiling.*` → 6, `braille.*` → 4). The UI looks up `warning.<code>` in the language file. Codes are the ones introduced for golden files (`port-core-pipeline` task 1.2). Scale hints carry the suggested scale as a parameter, so the "apply scale 1:N" button no longer parses text.

### D5 Localized outputs
Human-readable output names (3MF part names, IFC object names and descriptions, legend) use the UI language at export time. DXF layer names, IFC property-set names and project-file keys remain English (see `cad-export`, `project-file`). Braille content is never translated automatically: labels come from room names and the active braille profile.

### D6 Keyboard drawing
Drawing tools get a keyboard mode in the focused preview: a crosshair moved with arrow keys (Shift = 10×), `Enter`/`Space` sets a point, `Backspace` removes the last point, `Enter` twice or the "Done" button finishes, `Esc` cancels. Coordinates of the crosshair are announced through the live region. Points can also be typed as numbers in a small form in the tool hint.

### D7 State and storage keys
Local storage keys move from `tastmodell:*` to `tfp:*`. On first start the app copies existing `tastmodell:*` entries if present (same browser profile, e.g. users of the old tool opening the new file from the same origin), without deleting them.

## Risks / Trade-offs

- [German translation drifts from English after release] → CI fails a release build when `de.json` lacks keys; contributors are asked to add both.
- [Long German strings break layout] → E2E test screenshots each step in both languages at three widths; visual check before release.
- [Keyboard drawing is slow for complex paths] → Number entry form as alternative; PDF import remains the fast path.

## Migration Plan

Port step by step behind the existing worker protocol (renamed in `port-core-pipeline`). The private UI stays untouched; once the public UI passes the E2E test in both languages, the private repository can be archived or kept for client work.
