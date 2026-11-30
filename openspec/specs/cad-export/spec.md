# cad-export Specification

## Purpose

Defines the outputs for CAD and BIM tools: IFC4 at model size or in the original position, and DXF, with English identifiers independent of the interface language.

## Requirements

### Requirement: IFC4 export
The system SHALL export the tactile model as IFC4: project → site → building → storey; each printable part as `IfcBuildingElementProxy` with `IfcTriangulatedFaceSet`, surface colour, object type and presentation layer (`TFP Plate and walls`, `TFP Tiles <type>`). Tiles SHALL carry the property set `TFP_TactileModel` with `Room`, `Braille`, `Texture` and `Area_m2`. Identifiers SHALL be English regardless of UI language.

#### Scenario: Validation
- **WHEN** an exported IFC4 file is validated with IfcOpenShell
- **THEN** no schema errors are reported

#### Scenario: Round trip
- **WHEN** the exported file is read again by the app's IFC reader
- **THEN** the number of proxies equals the number of printable parts

### Requirement: Model size and original position
IFC export SHALL offer two variants: model size (millimetres, as printed) and original position (scaled back to building size, rotation and origin restored, heights above storey elevation) so that it overlays the source model.

#### Scenario: Overlay check
- **WHEN** the original-position export of a storey is loaded together with the source IFC
- **THEN** wall centres of tactile and source model coincide within 5 cm

### Requirement: DXF export
The system SHALL export a DXF R12 (ASCII, unit mm) top view with closed polylines, circles for dots and braille dots, and texts for room names and braille text, on the layers `PLATE`, `WALLS`, `WINDOWS`, `STAIRS`, `TILES_WET`, `TILES_KITCHEN`, `TILES_CIRCULATION`, `TILES_LIVING`, `TILES_SERVICE`, `TEXTURE`, `BRAILLE`, `ROOM_NAMES`, `PLATES`. Non-ASCII characters in texts SHALL be transliterated.

#### Scenario: DXF audit
- **WHEN** an exported DXF is audited with ezdxf
- **THEN** no errors are reported and all listed layers exist
