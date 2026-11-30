// English braille, Unified English Braille (UEB), uncontracted (grade 1), 6 dots, as data for the
// braille engine. Source: The Rules of Unified English Braille, Third Edition 2024, International
// Council on English Braille (ICEB): letters 1.1.2, numeric mode section 6, punctuation section 7,
// grade 1 indicators in uncontracted text 5.11.1.
// Dot numbers per cell:  1 4
//                        2 5
//                        3 6
// Capital letters are written in lower case (labels); this is a choice of this app, not of UEB.
// REVIEW STATUS: pending review. Labels must be proof-read by a braille reader before use.

export default {
  meta: {
    id: "en-ueb-g1",
    name: "English UEB uncontracted (grade 1)",
    language: "en",
    standard: "The Rules of Unified English Braille, Third Edition 2024 (ICEB), sections 1.1.2, 5.11, 6, 7",
    reviewStatus: "pending review",
    reviewer: null,
    reviewDate: null,
    notes: "No contractions; capitals ignored; no capital indicator.",
  },
  signs: {
    a: "1", b: "12", c: "14", d: "145", e: "15", f: "124", g: "1245", h: "125", i: "24", j: "245",
    k: "13", l: "123", m: "134", n: "1345", o: "135", p: "1234", q: "12345", r: "1235", s: "234", t: "2345",
    u: "136", v: "1236", w: "2456", x: "1346", y: "13456", z: "1356",
    // punctuation (section 7)
    ",": "2", ";": "23", ":": "25", ".": "256", "!": "235", "?": "236", "'": "3", "’": "3",
    "-": "36", "/": ["456", "34"], "(": ["5", "126"], ")": ["5", "345"], "&": ["4", "12346"],
    " ": "",
  },
  numbers: {
    indicator: "3456",
    // digits are the letters a–j in numeric mode (6.1)
    digits: { 1: "1", 2: "12", 3: "14", 4: "145", 5: "15", 6: "124", 7: "1245", 8: "125", 9: "24", 0: "245" },
    // full stop and comma between digits stay in numeric mode (6.2.1)
    inside: { ".": "256", ",": "2" },
    // grade 1 indicator before a–j after a digit, full stop or comma (6.5.2, 5.11.1)
    letterIndicator: { cell: "56", letters: "abcdefghij" },
    // grade 1 mode set by the numeric indicator ends at a space or hyphen (6.5.1)
    modeEnds: [" ", "-"],
  },
  capitals: "ignore",
};
