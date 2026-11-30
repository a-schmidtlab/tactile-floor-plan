# braille-transcription Specification

## Purpose

How labels are written in braille: selectable braille tables with standard and review status, representability checks, dimension presets with sources, abbreviations per language and the visual braille check in the interface. Details in docs/braille.md.

## Requirements

### Requirement: Selectable braille tables
The system SHALL transcribe labels using the braille table of the active profile. At least German Basisschrift (`de-basic`) and English UEB uncontracted (`en-ueb-g1`) SHALL be available.

#### Scenario: German table
- **WHEN** the table is `de-basic` and the label is "küche"
- **THEN** the cells are those for k, ü, ch, e

#### Scenario: English table
- **WHEN** the table is `en-ueb-g1` and the label is "kitchen 2"
- **THEN** the cells spell k-i-t-c-h-e-n uncontracted, followed by a space, the numeric indicator and the cell for 2

### Requirement: Representability
The system SHALL check every label against the active table before modelling it. Characters the table cannot represent SHALL be reported with the character and label; such labels SHALL NOT be printed.

#### Scenario: Unsupported character
- **WHEN** the table is `en-ueb-g1` and a label contains "ß"
- **THEN** the label is flagged as not representable, naming "ß"

### Requirement: Review status
Each table SHALL declare its standard reference, language and review status. When the active table is not reviewed, the app SHALL show a visible notice at the braille title, in the room step and in the exported legend.

#### Scenario: Pending review
- **WHEN** the active table has review status "pending review"
- **THEN** the legend contains a notice that braille must be proof-read by a braille reader before use

### Requirement: Dimension presets
The system SHALL offer braille dimension presets (dot diameter, dot spacing, cell spacing) independent of the table, each with its source; DIN 32976 SHALL be available. Users SHALL be able to override each value.

#### Scenario: Change preset
- **WHEN** the dimension preset changes to one with a larger cell spacing
- **THEN** labels become wider and the abbreviation fallback is re-evaluated

### Requirement: Abbreviations per language
Abbreviation lists (full word → shorter forms in order of preference) SHALL belong to the table's language data and be editable by the user; edits SHALL be stored in the project or profile.

#### Scenario: Custom abbreviation
- **WHEN** the user adds the abbreviation "lob" for "lobby"
- **THEN** a lobby tile too small for "lobby" is labelled "lob"

### Requirement: Visual braille check
Wherever a braille label is entered or shown in the interface, the system SHALL display it as Unicode braille so that sighted users can compare it with a reference.

#### Scenario: Title entry
- **WHEN** the user types a title
- **THEN** the Unicode braille rendering updates as they type
