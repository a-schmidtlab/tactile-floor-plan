# ui-accessibility Specification

## Purpose

Defines how the app itself is usable without a mouse and with assistive technology: keyboard operation including drawing, screen reader support, perceivable status and contrast, comfort settings and the automated accessibility audit.

## Requirements

### Requirement: Keyboard operation
Every function of the app SHALL be operable by keyboard, including drawing tools (crop, added areas, floor-level areas, guide paths) and moving cuts. The preview SHALL support `+`/`-` zoom, `0` fit, arrow keys pan (Shift for larger steps); `Esc` cancels a tool, `Ctrl+S` saves the project.

#### Scenario: Draw a guide path by keyboard
- **WHEN** the preview is focused, the guide-path tool is active and the user moves the crosshair with arrow keys and presses Enter at three points and Enter again
- **THEN** a guide path with three points is created and announced

### Requirement: Screen reader support
The app SHALL provide skip links, landmarks, a heading per step, a stepper with `aria-current` and status in its accessible name, labelled form fields, `aria-invalid` on braille fields that cannot be represented, and a live region announcing loading, preview updates (size, tiles, plates), tool state, cut changes and downloads. Focus SHALL move to the step heading on step change.

#### Scenario: Step change
- **WHEN** the user activates "Next"
- **THEN** focus moves to the new step's heading and the step name is announced

### Requirement: Perceivable status
Status and severity SHALL never be conveyed by colour alone (text and symbols ✓ ! ✗). Text and status colours SHALL reach a contrast of at least 4.5:1 in light and dark theme.

#### Scenario: Dark theme
- **WHEN** the dark theme is active
- **THEN** an automated contrast check over all text and status colours reports no value below 4.5:1

### Requirement: Comfort settings
The app SHALL respect `prefers-color-scheme` and `prefers-reduced-motion`, offer a manual theme switch, show a visible 3 px focus ring and use targets of at least 40 px (stepper 44 px).

#### Scenario: Reduced motion
- **WHEN** the system requests reduced motion
- **THEN** no transitions or animations run

### Requirement: Automated accessibility check
The end-to-end test SHALL run an automated accessibility audit on every step in both languages and fail on serious or critical violations.

#### Scenario: CI audit
- **WHEN** CI runs the end-to-end test
- **THEN** each step in English and German has no serious or critical violations
