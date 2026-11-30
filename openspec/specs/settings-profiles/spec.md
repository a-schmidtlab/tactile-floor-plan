# settings-profiles Specification

## Purpose

Named bundles of all regional settings: built-in and user profiles, the first-start choice, overrides stored in projects, profile files and scale presets. Details in docs/profiles.md.

## Requirements

### Requirement: Settings profile
A settings profile SHALL bundle braille table, braille dimension preset, room-type rule sets, classification rule sets, printer, scale, model dimensions and per-type texture and colour. Built-in profiles "Germany" and "International – English UEB" SHALL be shipped.

#### Scenario: Switch profile
- **WHEN** the user switches from "Germany" to "International – English UEB"
- **THEN** braille table, room rules and classification sets change accordingly and the model is recomputed

### Requirement: First-start choice
On first start the profile SHALL be chosen from the interface language (German → "Germany", otherwise "International – English UEB") and shown in the storey step next to the braille title with a way to change it.

#### Scenario: English first start
- **WHEN** the app starts for the first time with English interface
- **THEN** the active profile is "International – English UEB" and step 2 shows it

### Requirement: Overrides and projects
Changes the user makes on top of a profile SHALL be stored as overrides; project files SHALL store the profile id and the overrides only. Project files without profile information SHALL be read as "Germany" without overrides.

#### Scenario: Improved built-in profile
- **WHEN** a newer app version changes a default in the "Germany" profile that a project did not override
- **THEN** the project uses the new default

### Requirement: User profiles
The user SHALL be able to save the current settings as a named profile in the browser and export/import profiles as JSON files validated against a published schema.

#### Scenario: Share with a colleague
- **WHEN** a user exports a profile and a colleague imports it
- **THEN** the colleague's model uses identical settings

### Requirement: Scale presets
The scale selector SHALL offer at least 1:50, 1:96, 1:100, 1:125, 1:192 and 1:200 and accept any integer scale.

#### Scenario: US practice
- **WHEN** the user selects 1:96
- **THEN** the model is computed at 1:96
