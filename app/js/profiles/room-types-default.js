// Room-type rules and braille abbreviations of the default profile (German, English, Dutch,
// Norwegian, Swedish). Patterns match at word starts, case-insensitive; the first matching rule
// wins, so order matters ("Wohnküche" before "Küche"). The last rule (no patterns) is the fallback.
//
// type:    wet | kitchen | circulation | living | service | none (none = no tile)
// texture: dots | diagonal | longitudinal | smooth

export const ROOM_TYPES = [
  { type: "wet", patterns: ["Bad", "WC", "Dusche", "Sanitär", "Toilette", "Bath", "Bathroom", "Toilet", "Restroom", "Shower", "Lavatory",
    "Washroom", "Badkamer", "Douche", "Bad/WC", "Baderom", "Badrum", "Dusj"], texture: "dots" },
  { type: "living", patterns: ["Wohnküche", "Living Kitchen"], texture: "smooth" },
  { type: "kitchen", patterns: ["Küche", "Teeküche", "Kochnische", "Kitchen", "Kitchenette", "Pantry", "Keuken", "Kjøkken", "Kök"], texture: "diagonal" },
  { type: "none", patterns: ["Treppe", "Treppenhaus", "Aufzug", "Schacht", "Luftraum", "Stair", "Stairs", "Stairwell", "Staircase", "Lift",
    "Elevator", "Shaft", "Void", "Trap", "Trappenhuis", "Trapp", "Trappe", "Heis"], texture: "smooth" },
  { type: "circulation", patterns: ["Flur", "Laubengang", "Gang", "Diele", "Leitweg", "Erschließung", "Brücke", "Korridor", "Foyer",
    "Corridor", "Hall", "Hallway", "Lobby", "Circulation", "Passage", "Entrance Hall", "Hal", "Overloop", "Gang", "Korridor"], texture: "longitudinal" },
  { type: "service", patterns: ["Lager", "Abstell", "Technik", "Balkon", "Vorplatz", "Keller", "Mieterkeller", "Heizung", "Terrasse", "Loggia",
    "Garage", "Storage", "Store", "Closet", "Technical", "Mechanical", "Plant", "Utility", "Balcony", "Terrace", "Berging", "Bergruimte",
    "Kast", "Techniek", "Bod", "Lager", "Teknisk"], texture: "smooth" },
  { type: "living", patterns: [], texture: "smooth" },
];

// Braille abbreviations: the first text that fits into the tile is used.
// Keys are room names (case-insensitive), values the braille texts from long to short.
export const ABBREVIATIONS = {
  Bad: ["bad", "b"], WC: ["wc", "w"], "Küche": ["küche", "kü"], "Teeküche": ["teeküche", "tkü"],
  "Wohnküche": ["wohnküche", "wokü"], Wohnen: ["wohnen", "wo"], Schlafen: ["schlafen", "schl"],
  Eingang: ["eingang", "ein", "e"], Abstell: ["abstell", "ab"], Lager: ["lager", "la"],
  Gemeinschaftsraum: ["gemeinschaft", "gem"], Gemeinschaft: ["gemeinschaft", "gem"], Balkon: ["balkon", "bal"],
  "Büro": ["büro", "bü"], Besprechung: ["besprechung", "bespr"], Technik: ["technik", "tech"],
  Vorplatz: ["vorplatz", "vpl"], Flur: ["flur", "fl"], Laubengang: ["laubengang", "lg"],
  Mieterkeller: ["keller", "kel"], Heizungsraum: ["heizung", "hz"],
  Schlafzimmer: ["schlafzimmer", "schlafen", "schl"], Zimmer: ["zimmer", "zi"], Kinderzimmer: ["kinderzimmer", "kinder", "ki"],
  Arbeitszimmer: ["arbeitszimmer", "arbeiten", "arb"], Badezimmer: ["bad", "b"], Wohnzimmer: ["wohnzimmer", "wohnen", "wo"],
  Esszimmer: ["essen", "es"], Buero: ["büro", "bü"], Kueche: ["küche", "kü"], Gaeste: ["gäste", "gä"], Hauswirtschaft: ["hauswirtschaft", "hwr"],
  // English (uncontracted, words as written)
  Bathroom: ["bath", "b"], Bath: ["bath", "b"], Kitchen: ["kitchen", "ki"], Living: ["living", "liv"], Bedroom: ["bed", "be"],
  Corridor: ["corridor", "cor"], Hall: ["hall", "ha"], Storage: ["storage", "st"], Office: ["office", "off"],
};
