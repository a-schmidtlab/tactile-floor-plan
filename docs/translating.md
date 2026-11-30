# Translating the interface

The interface texts live in language files, one per language, in `app/i18n/`. English (`en.json`) is the source of truth and the fallback: a text missing in another language is shown in English. Translating needs no programming – only a JSON file and one line of code.

Braille is a separate matter: translating the interface does not change the braille tables; braille tables for further languages are planned as configurable profiles.

## Adding a language

1. Copy `app/i18n/en.json` to `app/i18n/<code>.json`, where `<code>` is the two-letter language code (`fr`, `nl`, `es`, …).
2. Translate the values, not the keys.
3. Register the language in `app/js/i18n.js`:

   ```js
   import fr from "../i18n/fr.json" with { type: "json" };

   export const LANGUAGES = {
     en: { name: "English", catalogue: en, locale: "en-GB" },
     de: { name: "Deutsch", catalogue: de, locale: "de-DE" },
     fr: { name: "Français", catalogue: fr, locale: "fr-FR" },
   };
   ```

   `name` is the name of the language in that language; `locale` controls number formats.
4. Check: `npm run i18n:check` lists missing keys and wrong placeholders for every language. `npm run test:e2e -- --lang fr` runs the whole wizard in the new language, including the accessibility audit, and writes screenshots to `test-output/e2e/fr/` – look at them for texts that are too long.
5. Open a pull request. Partial translations are fine; missing texts fall back to English.

## Rules for the texts

- **Placeholders** in braces (`{count}`, `{name}`, `{scale}`) must stay exactly as they are; their order may change.
- **Plural forms:** keys ending in `.one` and `.other` are chosen by the number `{count}` according to the language's plural rules (`Intl.PluralRules`). Languages with more forms (e.g. `.few`, `.many`) can add those keys.
- **HTML:** a few texts contain `<b>`, `<code>` or `<kbd>` (for example `help.key1`). Keep the tags.
- **Visible text first:** button labels for screen readers (`*.label` keys and `theme.label`) must start with the visible text of the button, so that voice control and screen readers match (WCAG 2.5.3).
- Keep texts short in the stepper (`step.*.short`) and on buttons; the panel is about 350 px wide on tablets.
- The labels sent to the calculation (`label.*`) are used in file names and in exported part names – avoid characters that are not allowed in file names (`\ / : * ? " < > |`).

## Key families

| Keys | Where |
|---|---|
| `step.*` | steps of the wizard, their texts and tips |
| `status.*`, `stepper.*` | status of the steps, stepper |
| `warning.*` | warnings of the calculation (one per warning code, see [architecture.md](architecture.md#warnings)) |
| `error.*` | errors |
| `progress.*` | progress messages |
| `label.*`, `legend.*` | names in exported files and the legend |
| `type.*`, `texture.*`, `dim.*`, `dir.*`, `tool.*` | room types, textures, dimensions, joint directions, drawing tools |
| `help.*`, `about.*` | help and about dialogs |
