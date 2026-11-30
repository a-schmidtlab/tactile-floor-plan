# Tactile design rules

A tactile floor plan is not a scaled-down drawing. It is read with the fingertips, so it shows less than a plan, with clear differences in height and texture. This document lists the design rules the app applies and why. All values are defaults and can be changed in the app (step 3, "Heights and dimensions"); they are defined in `app/js/core/settings.js`, and a settings profile can set its own (see [profiles.md](profiles.md)).

The rules come from the predecessor project and from touch tests with blind users. They are a starting point, not a standard: **try every model with the people it is made for before printing it in quantity**, and have braille proof-read by a braille reader.

## Elements and dimensions

| Element | Representation | Default |
|---|---|---|
| Scale | 1:100 ("1 cm = 1 m") | selectable |
| Base plate | rectangle with margin and a title strip at the bottom | 2.0 mm thick, margin 4 mm, strip 12 mm |
| Walls, columns | raised, position and thickness to scale | 4.0 mm high, **at least 1.6 mm wide** |
| Windows, curtain walls, parapets | low wall | 2.0 mm high |
| Doors | gap in the wall, no door swing | from the IFC |
| Stairs | one rib per step (steps under 45 cm deep), landings flat | 1.2 mm high, 0.35 mm inset |
| Room tiles | one separate part per room, gap to walls and neighbours | 0.6 mm high, gap 0.8 mm |
| Wet rooms (bathroom, WC, shower) | dots Ø 2.5 mm in a 4.5 mm hexagonal grid | 0.8 mm high |
| Kitchen | diagonal grooves at 45°, 1.2 mm wide, 3.5 mm pitch | 0.8 mm high |
| Corridors, guide paths | longitudinal grooves in walking direction | 0.8 mm high |
| Living, sleeping, office | smooth (green) | |
| Service rooms (storage, technical, balcony) | smooth (grey) | |
| Braille | dots Ø 1.5 mm, dot spacing 2.5 mm, cell spacing 6.0 mm (DIN 32976, profile "Germany"; other presets in [braille.md](braille.md#dimensions)); 1.5 mm texture-free margin | 0.7 mm high |
| Orientation | chamfer at the top left corner | 12 mm |

## Principles

- **At most 4–5 textures**, so that they remain clearly distinguishable.
- **No texture may feel like braille.** The texture dots are therefore much larger and further apart than braille dots.
- **Walls clearly higher than tile plus texture** (4 mm compared with 1.4 mm), so that room boundaries are unambiguous.
- **Omit small elements, do not shrink them.** Structures under about 1.5 mm are hardly tactile and hardly printable. The app reports what it omits.
- **Colour helps partially sighted users.** Tiles are separate parts with a colour per room type, printable with a multi-material system; single-colour printing works as well.

## Textures per room type

The texture of a tile follows its room type; a settings profile can change the assignment (`type_styles`), the built-in profiles use:

| Room type | Texture | Why |
|---|---|---|
| `wet` (bathroom, WC, shower) | dots | the most frequent question when exploring a flat; dots are the most distinct texture |
| `kitchen` | diagonal grooves | clearly different from dots and from the direction of walking |
| `circulation` (corridor, hall) | longitudinal grooves in walking direction | the grooves lead the finger along the way, like guide paths |
| `living` | smooth | the largest rooms; smooth keeps the model calm |
| `service` (storage, technical, balcony) | smooth, other colour | distinguished by colour for partially sighted users |
| `none` | no tile | shafts, stairwells, voids |

## Room type from the name

- The app recognises the room type from words at the start of words in the room name: "Bath" matches "Bathroom 2", but "Hall" does not match "Townhall".
- Rule sets exist for German, English, Dutch, Norwegian and Swedish (`app/profiles/room-types/`); the profile decides which are used and in which order (see [profiles.md](profiles.md#room-type-rules)).
- The order matters: a more specific pattern ("living kitchen") is checked before a general one ("kitchen").
- Unknown names count as living rooms (smooth).
- Every room's type can be changed by hand in step 4, and own rules can be added there.

## Braille text

1. The app writes out the first word of the room name.
2. If it does not fit into the tile, it uses an abbreviation from the list, e.g. "Kitchen" → "ki".
3. Without an abbreviation it uses the beginning of the word with 6 or 4 letters – never a form with a letter the braille table cannot write.
4. Rooms without a name (or without a writable form) get their tile number.

The braille table and its review status are described in [braille.md](braille.md).

In rooms with texture the app chooses the longest text that still leaves room for at least 6 texture elements, so a small bathroom stays recognisable as a bathroom.

Every braille text can be replaced by hand in step 4. The legend lists all braille texts with room names for the person who hands over the model.

## Changing the dimensions

Heights, widths and spacings are model millimetres. Change them in step 3 ("Heights and dimensions") for one storey, or in a settings profile (`dimensions`) for all projects that use it. Braille dimensions come from the profile's preset and can be overridden there (`braille`). Keep the relations of the principles above: walls clearly higher than tile plus texture, texture dots clearly larger than braille dots.

## Scale and plate size

1:100 suits flats and small houses. Larger buildings need several print plates (joined with puzzle joints) or a smaller scale; the app suggests one. Below about 1:200, doors and corridors become hard to feel – then a crop of the relevant area is usually better than the whole storey.
