// Braille engine: text -> cells -> dot positions in model millimetres.
// The transcription rules come from a table (data only, see de-basic.js and en-ueb-g1.js; schema in
// docs/schemas/braille-table.schema.json); the dimensions come from the settings (see presets.js).

import deBasic from "./de-basic.js";
import enUebG1 from "./en-ueb-g1.js";

export const TABLES = { [deBasic.meta.id]: deBasic, [enUebG1.meta.id]: enUebG1 };
export const DEFAULT_TABLE = deBasic;

/** Table by id (or the table object itself); unknown ids throw. */
export function table(id = DEFAULT_TABLE) {
  if (id && typeof id === "object") return id;
  const t = TABLES[id];
  if (!t) throw Object.assign(new Error(`Unknown braille table "${id}"`), { code: "braille.unknown_table", params: { id } });
  return t;
}

// Dot offsets inside a cell in units of the dot spacing (x right, y up).
const DOT = { 1: [0, 0], 2: [0, -1], 3: [0, -2], 4: [1, 0], 5: [1, -1], 6: [1, -2] };

export class UnrepresentableError extends Error {
  constructor(character, text) {
    super(`No braille cell for "${character}" in "${text}"`);
    this.character = character;
    this.text = text;
  }
}

const isDigit = (ch) => ch >= "0" && ch <= "9";
const pushSign = (out, sign) => (Array.isArray(sign) ? out.push(...sign) : out.push(sign));

/**
 * Text -> list of cells (each a string of dot numbers such as "1245"; "" is a blank cell).
 * Longest match over the table's signs. Numbers: the number indicator starts number mode and the
 * digits follow as cells; signs listed in numbers.inside (decimal point, comma) keep number mode
 * when a digit follows. numbers.letterIndicator is written before the listed letters when they
 * follow a digit or an inside sign while the mode set by the number indicator lasts; the signs in
 * numbers.modeEnds (space, hyphen) end that mode.
 */
export function cells(text, tableId = DEFAULT_TABLE) {
  const tb = table(tableId);
  const t = tb.capitals === "ignore" ? text.toLowerCase() : text;
  const maxGroup = Math.max(...Object.keys(tb.signs).map((k) => k.length));
  const N = tb.numbers || {};
  const inside = N.inside || {};
  const ends = N.modeEnds || [];
  const li = N.letterIndicator;
  const out = [];
  let i = 0, numberMode = false, numberSet = false;
  while (i < t.length) {
    const ch = t[i];
    if (isDigit(ch) && N.indicator) {
      if (!numberMode) { out.push(N.indicator); numberMode = true; numberSet = true; }
      out.push(N.digits[ch]);
      i++;
      continue;
    }
    const next = t[i + 1] ?? "";
    if (numberMode && ch in inside && (isDigit(next) || next in inside)) {
      pushSign(out, inside[ch]);
      i++;
      continue;
    }
    const prev = t[i - 1] ?? "";
    if (li && numberSet && li.letters.includes(ch) && (isDigit(prev) || prev in inside)) pushSign(out, li.cell);
    if (ends.includes(ch)) numberSet = false;
    numberMode = false;
    let found = false;
    for (let n = maxGroup; n >= 1; n--) {
      const s = t.slice(i, i + n);
      if (s.length === n && s in tb.signs) { pushSign(out, tb.signs[s]); i += n; found = true; break; }
    }
    if (!found) throw new UnrepresentableError(ch, text);
  }
  return out;
}

/** True when the text can be written with the table. */
export function representable(text, tableId = DEFAULT_TABLE) {
  try { cells(text, tableId); return true; } catch (e) { return false; }
}

/** The first character of the text that the table cannot write, or null. */
export function unrepresentable(text, tableId = DEFAULT_TABLE) {
  try { cells(text, tableId); return null; } catch (e) { if (e instanceof UnrepresentableError) return e.character; throw e; }
}

/** Letters of the table (single characters with a sign of their own), e.g. for shortening words. */
export function letters(tableId = DEFAULT_TABLE) {
  return Object.keys(table(tableId).signs).filter((k) => k.length === 1 && /\p{L}/u.test(k));
}

/** Width and height of the dot field (outer edge of the dots) in mm. */
export function size(text, { dot = 2.5, cell = 6.0, d = 1.5 } = {}, tableId = DEFAULT_TABLE) {
  const n = cells(text, tableId).length;
  return [(n - 1) * cell + dot + d, 2 * dot + d];
}

/** Dot centres of a text block centred on [x, y], y up. */
export function dots(text, centre, { dot = 2.5, cell = 6.0, d = 1.5 } = {}, tableId = DEFAULT_TABLE) {
  const [w, h] = size(text, { dot, cell, d }, tableId);
  const x0 = centre[0] - w / 2 + d / 2;
  const y0 = centre[1] + h / 2 - d / 2;
  const pts = [];
  cells(text, tableId).forEach((c, j) => {
    for (const p of c) {
      const [dx, dy] = DOT[p];
      pts.push([+(x0 + j * cell + dx * dot).toFixed(3), +(y0 + dy * dot).toFixed(3)]);
    }
  });
  return pts;
}

/** Unicode braille rendering of a list of cells. */
export function cellsToUnicode(list) {
  const bit = { 1: 0x01, 2: 0x02, 3: 0x04, 4: 0x08, 5: 0x10, 6: 0x20 };
  return list.map((c) => String.fromCodePoint(0x2800 + [...c].reduce((s, p) => s + bit[p], 0))).join("");
}

/** Unicode braille rendering of a text (for visual checks in the interface). */
export function unicode(text, tableId = DEFAULT_TABLE) {
  return cellsToUnicode(cells(text, tableId));
}
