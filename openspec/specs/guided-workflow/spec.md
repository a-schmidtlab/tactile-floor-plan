# guided-workflow Specification

## Purpose

Defines the seven-step wizard of the app: steps and their content, status and navigation, the always-visible preview, messages per step, non-blocking computation, local autosave and the about dialog.

## Requirements

### Requirement: Seven-step wizard
The app SHALL guide the user through seven steps: (1) Load model, (2) Choose storey, (3) Align and crop, (4) Check rooms, (5) Guide paths (optional), (6) Print plates, (7) Export. A stepper SHALL show every step with its status (done, warning, open, locked). Steps 2–7 SHALL be locked until a model is loaded; afterwards the user SHALL be able to jump freely between steps.

#### Scenario: Before loading
- **WHEN** the app starts
- **THEN** step 1 is active and steps 2–7 are shown as locked

#### Scenario: Free navigation
- **WHEN** a model is loaded and the user selects step 6 in the stepper
- **THEN** step 6 opens without requiring steps 3–5

#### Scenario: Auto-advance
- **WHEN** a model loads without file warnings
- **THEN** the app moves to step 2

### Requirement: Load and storey steps
Step 1 SHALL accept a file by picker or drag-and-drop anywhere in the window, show model information and file warnings, and offer opening a project file. Step 2 SHALL list storeys with space count and elevation, flag storeys without spaces, and take a braille title with a visual braille check.

#### Scenario: Drop anywhere
- **WHEN** the user drops an IFC file onto the preview area
- **THEN** it is loaded as if chosen in step 1

### Requirement: Align and rooms steps
Step 3 SHALL offer rotation (0/90/180/270°), scale, section height, variants, crop, added areas, floor-level areas and the dimension settings with reset to defaults. Step 4 SHALL list tiles with on/off, name, type, texture and braille text (empty = automatic) with a visual braille check, "cannot be represented"/"too small" flags, a filter, a texture summary and the "rooms from walls" tool.

#### Scenario: Reset dimensions
- **WHEN** the user changes the wall height and then selects "Reset to defaults"
- **THEN** all dimensions return to the active profile's values

### Requirement: Guide path, plates and export steps
Step 5 SHALL offer PDF import (scale, file, layers, page) and drawing with width, and list guide paths. Step 6 SHALL offer printer presets, custom bed size, scale, automatic split, adding horizontal/vertical cuts and no split, list cuts grouped by axis and plates with fit status (fits / fits with notes / too large) and per-plate 3MF download. Step 7 SHALL summarise the result, offer all exports, project saving and printing notes, and log downloads.

#### Scenario: Plate status
- **WHEN** a plate exceeds the bed
- **THEN** it is marked "too large" with a symbol and text, not by colour alone

### Requirement: Always-visible preview
A preview of the current result (SVG top view) SHALL stay visible in every step after loading, with zoom, pan, fit-to-view and layer toggles (textures, braille, numbers, areas). Cuts SHALL be draggable in step 6.

#### Scenario: Drag a cut
- **WHEN** the user drags a cut line in step 6
- **THEN** the cut list, plate list and preview update after release

### Requirement: Messages per step
Warnings SHALL be shown in the step they belong to and in a global message list grouped by step, each with severity in text. Messages that suggest a scale SHALL offer a button to apply it.

#### Scenario: Scale suggestion
- **WHEN** tiling suggests scale 1:125
- **THEN** step 6 shows the hint with a button "Apply scale 1:125" that changes the scale and recomputes

### Requirement: Non-blocking computation
All computation SHALL run off the main thread; the interface SHALL stay responsive and show progress. A new request SHALL supersede a running one.

#### Scenario: Changing scale during computation
- **WHEN** the user changes the scale twice quickly
- **THEN** only the result for the last value is displayed

### Requirement: Local autosave
The app SHALL keep the settings per IFC file and storey in browser storage and restore them when the same file is opened again.

#### Scenario: Reopen same file
- **WHEN** the user closes the tab and later opens the same IFC file
- **THEN** rotation, room edits, guide paths and cuts are restored

### Requirement: About and licenses
The app SHALL provide an "About" dialog with version, repository link, MIT license and all third-party notices, available offline.

#### Scenario: Open About
- **WHEN** the user opens "About" from the header
- **THEN** version, license text and notices are shown without network access
