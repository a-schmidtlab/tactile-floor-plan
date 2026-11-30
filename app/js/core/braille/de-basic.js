// German braille, "Basisschrift" (uncontracted, 6 dots), as data for the braille engine.
// Dot numbers per cell:  1 4
//                        2 5
//                        3 6
// REVIEW STATUS: pending review. Labels must be proof-read by a braille reader before use.

export default {
  meta: {
    id: "de-basic",
    name: "German Basisschrift (uncontracted)",
    language: "de",
    standard: "Das System der deutschen Brailleschrift, Basisschrift",
    reviewStatus: "pending review",
    reviewer: null,
    reviewDate: null,
    notes: "Letters a–j directly after a number are written without the letter sign (dots 6); see docs/braille.md.",
  },
  // Single characters and multi-character groups; the engine matches the longest group first.
  signs: {
    a: "1", b: "12", c: "14", d: "145", e: "15", f: "124", g: "1245", h: "125",
    i: "24", j: "245", k: "13", l: "123", m: "134", n: "1345", o: "135", p: "1234",
    q: "12345", r: "1235", s: "234", t: "2345", u: "136", v: "1236", w: "2456",
    x: "1346", y: "13456", z: "1356",
    "ä": "345", "ö": "246", "ü": "1256", "ß": "2346",
    // letter groups of the Basisschrift
    sch: "156", ch: "1456", au: "16", eu: "126", ei: "146", ie: "346", "äu": "34", st: "23456",
    " ": "",
  },
  numbers: {
    indicator: "3456",
    // digits are written as the letters a–j after the number indicator
    digits: { 1: "1", 2: "12", 3: "14", 4: "145", 5: "15", 6: "124", 7: "1245", 8: "125", 9: "24", 0: "245" },
  },
  // capital letters are written in lower case (labels)
  capitals: "ignore",
};
