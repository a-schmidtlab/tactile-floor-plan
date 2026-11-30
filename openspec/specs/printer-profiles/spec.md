# printer-profiles Specification

## Purpose

Printer presets with sourced bed sizes and multi-material capability, custom printers, and printing notes for single-material printers. Details in docs/profiles.md.

## Requirements

### Requirement: Printer presets
The system SHALL offer printer presets with vendor, model, bed size, usable margin and multi-material capability, each sourced from a manufacturer data sheet, and use the selected preset's usable area for tiling.

#### Scenario: Select preset
- **WHEN** the user selects a printer preset with a 256 × 256 mm bed and 5 mm margin
- **THEN** the automatic split uses 246 × 246 mm as maximum plate size

### Requirement: Custom printer
The user SHALL be able to enter a custom bed size and margin; it SHALL be remembered in the browser and stored in the project.

#### Scenario: Custom bed
- **WHEN** the user enters 400 × 400 mm
- **THEN** tiling uses it and the value is available after reopening the app

### Requirement: Multi-material note
When the selected printer has no multi-material capability, the export step SHALL explain how to print tiles in colour by filament change or separately, instead of assuming an automatic material system.

#### Scenario: Single-extruder printer
- **WHEN** a printer without multi-material capability is selected
- **THEN** the export step shows printing notes for single-material printers
