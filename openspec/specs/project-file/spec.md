# project-file Specification

## Purpose

Defines project files that store settings, corrections, guide paths and cuts per storey without the IFC file, including compatibility with newer versions and legacy files of the predecessor.

## Requirements

### Requirement: Save and load project
The system SHALL save the settings, corrections (rotation, crop, added areas, floor levels, room edits, derived rooms), guide paths and plate cuts of a storey as a JSON project file (`.tfp.json`) with a format version, the IFC file name, size and a hash of its header. The IFC file itself SHALL NOT be modified or embedded.

#### Scenario: Reopen
- **WHEN** a saved project is loaded together with the same IFC file
- **THEN** the preview and all exports are identical to the state at saving

#### Scenario: Different IFC
- **WHEN** a project is loaded with an IFC whose header hash differs
- **THEN** the system warns and asks whether to apply the project anyway

### Requirement: Legacy project files
The system SHALL load project files of the private predecessor (`.tastmodell.json`) and convert German setting keys and room-type values to the current format.

#### Scenario: Legacy file
- **WHEN** a `.tastmodell.json` file with German keys is loaded
- **THEN** all settings are applied and saving writes a `.tfp.json` in the current format

### Requirement: Forward compatibility
Project files with a newer major format version SHALL be rejected with a message naming both versions; unknown keys in the same major version SHALL be ignored with a warning.

#### Scenario: Newer file
- **WHEN** a project file with format version 2.0 is opened by an app supporting 1.x
- **THEN** loading stops with a message naming both versions
