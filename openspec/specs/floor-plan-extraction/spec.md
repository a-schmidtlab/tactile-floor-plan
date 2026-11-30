# floor-plan-extraction Specification

## Purpose

Defines how a floor plan is obtained from the 3D model: plan orientation, the horizontal section at local floor level, raised zones, the storey area, low walls, windows, stairs and rooms derived from walls.

## Requirements

### Requirement: Automatic plan orientation
The system SHALL determine the building's main direction from horizontal wall mesh edges longer than 5 cm (length-weighted histogram of angles modulo 90°, 0.1° bins, ±0.5° smoothing, refined by the weighted mean within ±1° of the maximum) and rotate the plan so that walls are axis-aligned and the longer side is horizontal. The user SHALL be able to add a rotation of 0°, 90°, 180° or 270°.

#### Scenario: Rotated building
- **WHEN** a rectangular building is modelled rotated by 30° in world coordinates
- **THEN** the extracted plan has axis-aligned walls (deviation below 0.1°)

#### Scenario: Single oblique walls
- **WHEN** a building has axis-aligned walls and one bay window at 45°
- **THEN** the orientation follows the axis-aligned walls

### Requirement: Horizontal section at local floor level
Walls, windows and stairs SHALL be cut by a horizontal plane at local floor level plus the section height (default 1.10 m). Each crossing mesh SHALL become polygons (segments snapped to 0.1 mm, polygonized, holes by even-odd rule, invalid polygons repaired). Spaces SHALL be cut 0.30 m above their own floor.

#### Scenario: Default section
- **WHEN** a storey at elevation 3.00 m is processed with default settings
- **THEN** elements are cut at 4.10 m

#### Scenario: Wall with door opening
- **WHEN** a wall has a door opening reaching above the section height
- **THEN** the wall polygon has a gap at the door

### Requirement: Raised zones and manual floor levels
Spaces whose floor lies more than 0.5 m above their storey elevation SHALL form a raised zone across all storeys; within it the floor level SHALL be the median floor offset of the storey. User-defined floor-level areas SHALL take precedence.

#### Scenario: Split-level wing
- **WHEN** a wing's spaces are 2.0 m above the storey elevation
- **THEN** that wing is cut at its own floor + section height and its walls appear in the plan

### Requirement: Storey area
The set of elements belonging to a storey SHALL be determined by area, not by storey assignment: convex hull of the storey's spaces plus 3 m margin, plus areas inside the space hulls of both the storey below and above, plus user-added areas. Storeys without spaces SHALL use the hull of their own walls. Every element touching this area and crossing the section plane SHALL be cut, regardless of its storey assignment.

#### Scenario: Stair tower modelled once
- **WHEN** a stair core wall spans all storeys but is assigned only to the ground floor
- **THEN** it appears in the plan of every storey it crosses

### Requirement: Low walls, windows and stairs
- Walls reaching from floor (±15 cm) to below the section plane and taller than 30 cm SHALL be cut at half their height and marked as low walls.
- Windows SHALL be represented by the opening they fill, limited to 35 cm around the window.
- Stairs SHALL be derived from upward-facing horizontal faces between floor − 3.5 m and the section plane; each tread counts only where it is not covered by a higher one.

#### Scenario: Parapet
- **WHEN** a 1.0 m high wall stands on the floor
- **THEN** it appears as a low wall

#### Scenario: Over-deep opening
- **WHEN** a window's opening element extends 20 m through the building
- **THEN** the window in the plan extends at most 35 cm around the window

### Requirement: Rooms derived from walls
For storeys without spaces, for storeys whose spaces mostly lack geometry (only outside existing spaces), and for user-selected areas, the system SHALL derive rooms from walls and windows: close door gaps by half a door width (default 0.9 m), keep free areas inside the building outline (closing radius 1.5 m, holes filled), drop areas narrower than 1 m or smaller than 1.5 m². Derived rooms SHALL be named with a running number and the floor plan SHALL be flagged as derived.

#### Scenario: Storey without IfcSpace
- **WHEN** a storey contains walls but no spaces
- **THEN** rooms are derived, named "Room 1", "Room 2", … (in the interface language), labelled with their number in braille, and the floor plan is flagged as derived so that the interface can say that rooms were derived from walls

#### Scenario: No rooms outside the facade
- **WHEN** a building has a recessed entrance
- **THEN** no derived room is created outside the building outline
