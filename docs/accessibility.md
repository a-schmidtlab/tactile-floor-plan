# Accessibility of the app

Tactile Floor Plan makes models for blind and partially sighted people. The app itself must also be usable without a mouse and with a screen reader – by blind orientation and mobility trainers, for example. This page describes what the app does for that, how it is tested, and where its limits are.

## Keyboard

Every function can be used with the keyboard.

- `Tab` / `Shift`+`Tab` move through skip links, header, stepper, panel and preview. The first two `Tab` stops are skip links to the workspace and to the preview.
- The stepper and the Back/Next buttons switch steps; focus moves to the heading of the new step.
- In the focused preview: `+`/`−` zoom, `0` shows everything, arrow keys pan (`Shift` for larger steps).
- **Drawing without a mouse:** when a drawing tool is active (crop, add area, floor level, rooms from walls, guide path), the arrow keys move a crosshair in the preview, `Enter` or `Space` sets a point, `Backspace` removes the last point, `Enter` on the last point finishes a guide path, `Esc` cancels. The crosshair position is shown in the tool hint and announced. Points can also be typed as `x, y` in metres.
- Plate cuts can be moved with the mouse in the preview or by typing their position in the cut list.
- `Ctrl`+`S` saves the project.

## Screen readers

- Landmarks: header, step navigation, main area with the step panel and the preview.
- Every step has a heading (`h1`); the stepper marks the current step with `aria-current="step"` and includes number, name and status in each button's name.
- All form fields have labels; braille fields that cannot be written in braille are marked `aria-invalid`.
- A live region announces: model loaded, preview updated (size, tiles, plates), tool started and ended, points set, cuts added, moved and removed, downloads, scale and language changes.
- Errors appear in a banner with `role="alert"`; messages state their kind in text ("Warning: …"), not only by colour.
- The preview is an image with a description (size, tiles, plates); tiles carry titles with number, name, area and braille text.
- The accessible name of every control contains its visible text (WCAG 2.5.3 "Label in Name").

## Seeing

- Light and dark colour scheme: automatic (`prefers-color-scheme`) or chosen in the header.
- Text and status colours reach at least 4.5:1 contrast in both schemes; status is also shown with symbols (✓ ! ✗).
- Visible 3 px focus ring; buttons at least 40 px high, stepper 44 px.
- `prefers-reduced-motion` switches off all transitions.
- The layout adapts to tablets in portrait and landscape.

## Testing

`npm run test:e2e` runs the whole wizard in a headless browser in every interface language and checks every step with [axe-core](https://github.com/dequelabs/axe-core) against WCAG 2.1 A and AA, in the light and the dark scheme. Serious and critical violations fail the test (and CI). The keyboard drawing, the language switch and the focus handling are part of the same test.

Automated checks find only part of the problems. Feedback from people who use screen readers or keyboard navigation every day is very welcome – please open an issue.

## Known limits

- The preview is a visual aid; its content (rooms, braille texts) is available in the room table and the legend, but the drawing itself cannot be explored with a screen reader.
- Moving a cut by keyboard is done by typing its position, not by moving the line in the preview.
- The braille check in the interface shows Unicode braille for sighted users; screen readers read the braille text as letters.
