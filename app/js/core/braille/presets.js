// Braille dimension presets: dot diameter, dot spacing inside a cell, cell spacing (all centre to
// centre except the diameter), each with its source. Where a standard gives a range, the range is
// recorded and the value used is stated; the dot height of the printed model is a model setting
// (braille_height_mm), the standard's height is recorded for reference only.
// Schema: docs/schemas/braille-dimensions.schema.json. Sources and choices: docs/braille.md.

export const DIMENSION_PRESETS = [
  {
    id: "din-32976",
    name: "DIN 32976 (Germany)",
    source: {
      title: "DIN 32976:2007-08 Blindenschrift – Anforderungen und Maße", // lang-ok: title of the standard
      edition: "2007-08",
      clause: "3.2 dimension scheme",
      url: "https://www.dinmedia.de/de/norm/din-32976/98366852",
      verified: false,
      note: "Values as used by the predecessor of this app; the standard text is not freely available and has not been checked for this repository.",
    },
    dot_diameter_mm: 1.5,
    dot_spacing_mm: 2.5,
    cell_spacing_mm: 6.0,
  },
  {
    id: "ada-2010",
    name: "ADA 2010 Standards, signage (USA)",
    source: {
      title: "2010 ADA Standards for Accessible Design",
      edition: "2010",
      clause: "703.3.1, Table 703.3.1 Braille Dimensions",
      url: "https://www.access-board.gov/ada/chapter/ch07",
      verified: true,
      note: "Ranges: dot base diameter 1.5–1.6 mm, dots in a cell 2.3–2.5 mm, corresponding dots in adjacent cells 6.1–7.6 mm, dot height 0.6–0.9 mm. Values used: the dot spacing at the top of its range and the cell spacing at the bottom of its range, closest to DIN 32976.",
    },
    ranges: { dot_diameter_mm: [1.5, 1.6], dot_spacing_mm: [2.3, 2.5], cell_spacing_mm: [6.1, 7.6], dot_height_mm: [0.6, 0.9] },
    dot_diameter_mm: 1.5,
    dot_spacing_mm: 2.5,
    cell_spacing_mm: 6.1,
  },
  {
    id: "nls-800",
    name: "NLS Specification 800, embossed paper (USA)",
    source: {
      title: "Library of Congress, NLS Specification 800 Braille Books and Pamphlets, section 3.2, as published by BANA in “Size and Spacing of Braille Characters”",
      edition: "February 2008",
      clause: "3.2.2, 3.2.3.1, 3.2.3.2",
      url: "https://www.brailleauthority.org/node/63",
      verified: true,
      note: "Nominal values for embossed paper: base diameter 1.44 mm, dots in a cell 2.340 mm, adjacent cells 6.2 mm, dot height 0.48 mm. Meant for paper; for printed models the dot height stays the model setting.",
    },
    dot_diameter_mm: 1.44,
    dot_spacing_mm: 2.34,
    cell_spacing_mm: 6.2,
  },
];

export const DEFAULT_PRESET = "din-32976";

/** Preset by id; unknown ids throw. */
export function dimensionPreset(id) {
  const p = DIMENSION_PRESETS.find((x) => x.id === id);
  if (!p) throw Object.assign(new Error(`Unknown braille dimension preset "${id}"`), { code: "braille.unknown_preset", params: { id } });
  return p;
}
