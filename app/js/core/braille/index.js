// Braille engine: text -> cells -> dot positions in model millimetres.
// The transcription rules come from a table (see de-basic.js); dimensions from the settings.
// Default dimensions follow DIN 32976: dot spacing 2.5 mm, cell spacing 6.0 mm, dot diameter 1.5 mm.

import deBasic from "./de-basic.js";

export const TABLES = { [deBasic.meta.id]: deBasic };
export const DEFAULT_TABLE = deBasic;

// Dot offsets inside a cell in units of the dot spacing (x right, y up).
const DOT = { 1: [0, 0], 2: [0, -1], 3: [0, -2], 4: [1, 0], 5: [1, -1], 6: [1, -2] };

export class UnrepresentableError extends Error {
  constructor(character, text) {
    super(`No braille cell for "${character}" in "${text}"`);
    this.character = character;
    this.text = text;
  }
}

/** Text -> list of cells (each a string of dot numbers such as "1245"). */
export function cells(text, table = DEFAULT_TABLE) {
  const t = table.capitals === "ignore" ? text.toLowerCase() : text;
  const maxGroup = Math.max(...Object.keys(table.signs).map((k) => k.length));
  const out = [];
  let i = 0, numberMode = false;
  while (i < t.length) {
    const ch = t[i];
    if (/[0-9]/.test(ch)) {
      if (!numberMode) { out.push(table.numbers.indicator); numberMode = true; }
      out.push(table.numbers.digits[ch]);
      i++;
      continue;
    }
    numberMode = false;
    let found = false;
    for (let n = maxGroup; n >= 1; n--) {
      const s = t.slice(i, i + n);
      if (s.length === n && s in table.signs) { out.push(table.signs[s]); i += n; found = true; break; }
    }
    if (!found) throw new UnrepresentableError(ch, text);
  }
  return out;
}

/** True when the text can be written with the table. */
export function representable(text, table = DEFAULT_TABLE) {
  try { cells(text, table); return true; } catch (e) { return false; }
}

/** Width and height of the dot field (outer edge of the dots) in mm. */
export function size(text, { dot = 2.5, cell = 6.0, d = 1.5 } = {}, table = DEFAULT_TABLE) {
  const n = cells(text, table).length;
  return [(n - 1) * cell + dot + d, 2 * dot + d];
}

/** Dot centres of a text block centred on [x, y], y up. */
export function dots(text, centre, { dot = 2.5, cell = 6.0, d = 1.5 } = {}, table = DEFAULT_TABLE) {
  const [w, h] = size(text, { dot, cell, d }, table);
  const x0 = centre[0] - w / 2 + d / 2;
  const y0 = centre[1] + h / 2 - d / 2;
  const pts = [];
  cells(text, table).forEach((c, j) => {
    for (const p of c) {
      const [dx, dy] = DOT[p];
      pts.push([+(x0 + j * cell + dx * dot).toFixed(3), +(y0 + dy * dot).toFixed(3)]);
    }
  });
  return pts;
}

/** Unicode braille rendering of a text (for visual checks in the interface). */
export function unicode(text, table = DEFAULT_TABLE) {
  const bit = { 1: 0x01, 2: 0x02, 3: 0x04, 4: 0x08, 5: 0x10, 6: 0x20 };
  return cells(text, table).map((c) => String.fromCodePoint(0x2800 + [...c].reduce((s, p) => s + bit[p], 0))).join("");
}
