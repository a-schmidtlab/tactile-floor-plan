# guide-paths Specification

## Purpose

Defines guide paths – tactile walking routes – drawn by the user or imported from PDF layers, and how they take precedence over the rooms they cross.

## Requirements

### Requirement: Drawn guide paths
Users SHALL be able to draw guide paths as polylines with a width (in building metres). Each segment SHALL become a strip, extended by half the width at bends.

#### Scenario: L-shaped path
- **WHEN** a user draws a two-segment path of width 1.2 m
- **THEN** two strips are created that overlap fully at the bend

### Requirement: Guide paths take precedence
Guide-path tiles SHALL take precedence over rooms they cross: the room loses the path area plus gap unless the path covers most of it. A corridor with a guide path SHALL keep only the remaining area as a smooth tile; remainders narrower than 1 m SHALL be dropped. Guide-path tiles SHALL have longitudinal grooves along each strip's direction.

#### Scenario: Path through a lobby
- **WHEN** a guide path crosses a lobby
- **THEN** the lobby tile has a cut-out for the path and the path tile has grooves along its length

### Requirement: PDF layer selection
The system SHALL read the optional content groups (layers) and pages of a vector PDF, pre-select layers whose names match a configurable guide-path pattern, and let the user choose layers, page and drawing scale.

#### Scenario: PDF without layers
- **WHEN** the PDF has no optional content groups
- **THEN** the system says so and offers drawing guide paths by hand instead

### Requirement: PDF registration
The system SHALL align the PDF to the storey's IFC walls by 2D cross-correlation in four rotations (coarse 10 cm, fine 5 cm). If less than 30 % of the walls overlap after alignment, the import SHALL stop with the overlap value and a hint to check storey and scale.

#### Scenario: Wrong storey
- **WHEN** a PDF of a different storey is imported
- **THEN** the import stops with the overlap value and a hint to check storey and scale

### Requirement: Strips from the PDF
The selected layers SHALL be decomposed into horizontal and vertical strips (opening 15 cm, remainders under 1 m² dropped) that are treated like drawn guide paths, with grooves along each strip.

#### Scenario: Matching PDF
- **WHEN** a PDF floor plan of the same storey with a guide-path layer is imported at the correct scale
- **THEN** the guide paths appear in the correct position in the preview
