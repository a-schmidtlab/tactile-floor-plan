# ui-localization Specification

## Purpose

Defines the interface languages: supported languages and fallback, language detection and switching, which content is localized and which identifiers are not, and how a language is added.

## Requirements

### Requirement: Supported languages
The app SHALL ship complete English and German interfaces. English SHALL be the default and the fallback for any missing string.

#### Scenario: English browser
- **WHEN** the browser's preferred languages are `en-US, fr`
- **THEN** the interface is English

#### Scenario: German browser
- **WHEN** the browser's preferred languages are `de-AT, en`
- **THEN** the interface is German

#### Scenario: Unsupported language
- **WHEN** the browser's preferred language is `fr` only
- **THEN** the interface is English

### Requirement: Language switch
The header SHALL offer a language switch. Switching SHALL take effect immediately, keep all state, keep focus on the switch, and be remembered for future visits.

#### Scenario: Switch while working
- **WHEN** the user switches from English to German in step 4
- **THEN** step 4 stays open with the same room table, now labelled in German

### Requirement: Localized content
All user-visible text SHALL come from language files: labels, help, warnings, announcements for screen readers, number formatting, file-dialog hints, the legend, 3MF part names and IFC object names. Technical identifiers (DXF layers, IFC property-set names, project-file keys) SHALL NOT be localized.

#### Scenario: Legend in German
- **WHEN** the interface is German and the legend is exported
- **THEN** the legend text is German and numbers use a decimal comma

#### Scenario: DXF in German interface
- **WHEN** the interface is German and DXF is exported
- **THEN** layer names are the English identifiers

### Requirement: Translatable without code changes
Adding a language SHALL require only a new language file and one registry entry. Missing keys in a new language SHALL fall back to English and be listed by a developer command.

#### Scenario: Partial translation
- **WHEN** a language file contains 80 % of the keys
- **THEN** the app works with English for the missing 20 % and `npm run i18n:check` lists them

### Requirement: Catalogue integrity
Every string key used in code or HTML SHALL exist in the English file; the German file SHALL be complete for every release.

#### Scenario: Unknown key
- **WHEN** code references a key missing in `en.json`
- **THEN** the test suite fails naming the key
