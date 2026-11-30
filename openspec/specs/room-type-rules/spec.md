# room-type-rules Specification

## Purpose

How room names become room types with textures and colours: the fixed type set, language rule sets matched at word starts, manual overrides, and editing and exchange of rule sets. Details in docs/profiles.md.

## Requirements

### Requirement: Room types
Each tile SHALL have exactly one room type from the fixed set `wet`, `kitchen`, `circulation`, `living`, `service`, `none` (no tile). The active settings profile SHALL map each type to a texture and a colour.

#### Scenario: Type to texture
- **WHEN** the profile maps `wet` to dots and blue
- **THEN** every wet-room tile has dots and is blue in preview and 3MF

### Requirement: Language rule sets
Room names SHALL be matched against the patterns of the active rule sets at word starts, case-insensitive; the first matching rule wins, in the order of the rule sets and of rules inside each set. Names matching no rule SHALL be `living`. Rule sets for German, English, Dutch, Norwegian and Swedish SHALL be shipped.

#### Scenario: Word start
- **WHEN** the active sets contain the pattern "hall" and a room is named "Entrance hall"
- **THEN** the room is `circulation`, while in a room named "Townhall office" "hall" is not at a word start and does not match

#### Scenario: Order matters
- **WHEN** a German set lists "Wohnküche" (`living`) before "Küche" (`kitchen`)
- **THEN** "Wohnküche 1" is `living`

### Requirement: Manual override
The user SHALL be able to set the type of any room in the room step; overrides SHALL take precedence over rules and be saved in the project.

#### Scenario: Override
- **WHEN** the user sets "Studio" to `service`
- **THEN** its tile becomes smooth grey and stays so after reloading the project

### Requirement: Editing and exchange
The user SHALL be able to choose, order and edit rule sets, add patterns, and import/export rule sets as JSON validated against a published schema.

#### Scenario: Invalid import
- **WHEN** a rule set file uses an unknown room type
- **THEN** the import is rejected with the line and the unknown value
