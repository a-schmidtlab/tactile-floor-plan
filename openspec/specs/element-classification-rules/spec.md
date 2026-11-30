# element-classification-rules Specification

## Purpose

How building elements whose IFC class does not decide their category are classified: classification-reference and layer rule sets, the shipped sets, preservation of the default behaviour and the classification report in the load step. Details in docs/profiles.md.

## Requirements

### Requirement: Rule set sources
Element categories (wall, window, door, stair, ignored) for elements not decided by their IFC class SHALL be derived from active rule sets of two kinds: classification-reference rules (matching system name and code from `IfcRelAssociatesClassification`) and layer rules (matching patterns or codes in presentation layer names). Classification-reference rules SHALL be evaluated before layer rules.

#### Scenario: Uniclass reference
- **WHEN** an `IfcBuildingElementProxy` carries a classification reference whose system and code match a wall rule of an active set
- **THEN** it is classified as wall

#### Scenario: DIN 276 layer
- **WHEN** the `din-276` set is active and a proxy's layer is "2 | 331 | Load-bearing exterior walls"
- **THEN** it is classified as wall

### Requirement: Shipped rule sets
The system SHALL ship the layer rule sets `din-276` (Germany), `nl-sfb` (Netherlands) and keyword sets for German, English, Dutch, Norwegian and Swedish. Further sets SHALL only be shipped after a test against a public model that uses them.

#### Scenario: NL-SfB layer
- **WHEN** the `nl-sfb` set is active and a proxy's layer begins with "24"
- **THEN** it is classified as stair

### Requirement: Default behavior preserved
The "Germany" settings profile SHALL classify every element of the public test models exactly as before this change.

#### Scenario: Golden comparison
- **WHEN** the golden test runs with the Germany profile
- **THEN** there are no differences

### Requirement: Transparency
The load step SHALL report per category how many elements were classified by class, by classification reference, by layer rule, by inheritance and by keyword, and list layers whose elements were ignored, so users can pick better rule sets.

#### Scenario: Unknown office layers
- **WHEN** a model's walls are proxies on layers matching no rule
- **THEN** the load step lists those layers with element counts and suggests enabling or creating a rule set
