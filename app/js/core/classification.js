// Element categories: space | wall | window | door | stair | other | null (ignored).
// The IFC class decides first; elements the class does not decide are classified by rule sets
// (app/profiles/classification/*.json, schema classification-rules.schema.json) of three kinds:
//   classification  IfcClassificationReference (system name + code), e.g. NL-SfB, Uniclass
//   layer           codes or words in presentation layer names, e.g. DIN 276 cost groups
//   keyword         words anywhere in the layer name (only for parts and proxies, last resort)
// Order (docs/methods.md, "Element categories"):
//   1. IfcSpace, window and door classes
//   2. stair class, then a stair rule (classification references before layer rules)
//   3. ignored classes (slabs, roofs, furniture, …), then an ignore rule
//   4. wall classes
//   5. the first wall, window or door rule
//   6. parts and proxies: the category of the aggregating element, then keywords (wall before stair
//      before window)
//   7. otherwise "other" (not used for the model)

import din276 from "../../profiles/classification/din-276.json" with { type: "json" };
import nlSfb from "../../profiles/classification/nl-sfb.json" with { type: "json" };
import nlSfbClassification from "../../profiles/classification/nl-sfb-classification.json" with { type: "json" };
import keywordsDe from "../../profiles/classification/keywords-de.json" with { type: "json" };
import keywordsEn from "../../profiles/classification/keywords-en.json" with { type: "json" };
import keywordsNl from "../../profiles/classification/keywords-nl.json" with { type: "json" };
import keywordsNo from "../../profiles/classification/keywords-no.json" with { type: "json" };
import keywordsSv from "../../profiles/classification/keywords-sv.json" with { type: "json" };

export const CLASSIFICATION_SETS = Object.fromEntries(
  [din276, nlSfb, nlSfbClassification, keywordsDe, keywordsEn, keywordsNl, keywordsNo, keywordsSv].map((s) => [s.id, s]));

/** Rule sets of the "Germany" profile: the behaviour of the predecessor. */
export const DEFAULT_CLASSIFICATION_SETS = ["din-276", "keywords-de", "keywords-en"];

// Classes -> category. Parts (IfcBuildingElementPart, IfcMember, IfcPlate, …) inherit the category
// of their aggregating element (IfcRelAggregates), e.g. wall layers or curtain wall members.
export const WALL = ["IFCWALL", "IFCWALLSTANDARDCASE", "IFCWALLELEMENTEDCASE", "IFCCOLUMN", "IFCCOLUMNSTANDARDCASE", "IFCCHIMNEY"];
export const WINDOW = ["IFCWINDOW", "IFCWINDOWSTANDARDCASE", "IFCCURTAINWALL"];
export const DOOR = ["IFCDOOR", "IFCDOORSTANDARDCASE"];
export const STAIR = ["IFCSTAIR", "IFCSTAIRFLIGHT"];
export const IGNORED = ["IFCBEAM", "IFCBEAMSTANDARDCASE", "IFCCOVERING", "IFCOPENINGELEMENT", "IFCOPENINGSTANDARDCASE", "IFCROOF", "IFCRAILING",
  "IFCSITE", "IFCSLAB", "IFCSLABSTANDARDCASE", "IFCSLABELEMENTEDCASE", "IFCFOOTING", "IFCPILE", "IFCRAMP", "IFCRAMPFLIGHT",
  "IFCFURNISHINGELEMENT", "IFCFURNITURE", "IFCSYSTEMFURNITUREELEMENT", "IFCFLOWTERMINAL", "IFCFLOWSEGMENT", "IFCFLOWFITTING",
  "IFCDISTRIBUTIONELEMENT", "IFCENERGYCONVERSIONDEVICE", "IFCFLOWCONTROLLER", "IFCSANITARYTERMINAL", "IFCLIGHTFIXTURE",
  "IFCANNOTATION", "IFCGRID", "IFCVIRTUALELEMENT", "IFCTRANSPORTELEMENT", "IFCGEOGRAPHICELEMENT", "IFCREINFORCINGBAR"];
export const PARTS = ["IFCBUILDINGELEMENTPART", "IFCMEMBER", "IFCPLATE", "IFCBUILDINGELEMENTPROXY", "IFCELEMENTASSEMBLY"];

/**
 * Prepares rule sets for classify(). sets: ids of built-in sets or rule set objects, in order.
 * Unknown ids throw (code classification.unknown_set).
 */
export function compileClassification(sets = DEFAULT_CLASSIFICATION_SETS) {
  const out = { layer: [], classification: [], keyword: [], ids: [] };
  for (const s0 of sets) {
    const s = typeof s0 === "string" ? CLASSIFICATION_SETS[s0] : s0;
    if (!s) throw Object.assign(new Error(`Unknown classification rule set "${s0}"`), { code: "classification.unknown_set", params: { id: s0 } });
    const lower = (a) => (a || []).map((x) => x.toLowerCase());
    out[s.source].push({
      id: s.id,
      system: s.system ? new RegExp(s.system, "i") : null,
      codes: (s.codes || []).map((c) => new RegExp(c, "i")),
      rules: s.rules.map((r) => ({
        category: r.category, code: lower(r.code), prefix: lower(r.prefix), contains: lower(r.contains),
        pattern: r.pattern ? new RegExp(r.pattern, "i") : null,
      })),
    });
    out.ids.push(s.id);
  }
  return out;
}

const DEFAULT_COMPILED = compileClassification();

// code of a text: the capture groups of the first matching expression, joined; no expressions = the text
function codeOf(text, codes) {
  if (!codes.length) return text;
  for (const re of codes) {
    const m = re.exec(text);
    if (m) return m.slice(1).filter((x) => x != null).join("");
  }
  return "";
}

function ruleMatches(r, text, code) {
  const t = text.toLowerCase(), c = code.toLowerCase();
  if (r.code.length && !(c && r.code.includes(c))) return false;
  if (r.prefix.length && !(c && r.prefix.some((p) => c.startsWith(p)))) return false;
  if (r.contains.length && !r.contains.some((w) => t.includes(w))) return false;
  if (r.pattern && !r.pattern.test(text)) return false;
  return true;
}

/** Matching rules (in order) for an element's classification references and layer. */
function ruleHits(layer, refs, compiled) {
  const hits = [];
  for (const set of compiled.classification) {
    for (const ref of refs) {
      if (set.system && !set.system.test(ref.system || "")) continue;
      const code = codeOf(ref.code || "", set.codes);
      for (const r of set.rules) if (ruleMatches(r, ref.code || "", code)) hits.push({ category: r.category, source: "classification", set: set.id });
    }
  }
  if (layer) {
    for (const set of compiled.layer) {
      const code = codeOf(layer, set.codes);
      for (const r of set.rules) if (ruleMatches(r, layer, code)) hits.push({ category: r.category, source: "layer", set: set.id });
    }
  }
  return hits;
}

/**
 * Category of an element with the reason: {category, source, set?}.
 * source: class | classification | layer | inheritance | keyword | none
 * @param refs  classification references [{system, code}]
 */
export function classify(type, layer, parentCategory = null, refs = [], compiled = DEFAULT_COMPILED) {
  if (type === "IFCSPACE") return { category: "space", source: "class" };
  if (WINDOW.includes(type)) return { category: "window", source: "class" };
  if (DOOR.includes(type)) return { category: "door", source: "class" };
  const hits = ruleHits(layer || "", refs, compiled);
  const hit = (pred) => hits.find(pred);
  if (STAIR.includes(type)) return { category: "stair", source: "class" };
  let h = hit((x) => x.category === "stair");
  if (h) return h;
  if (IGNORED.includes(type)) return { category: null, source: "class" };
  h = hit((x) => x.category === "ignore");
  if (h) return { ...h, category: null };
  if (WALL.includes(type)) return { category: "wall", source: "class" };
  h = hit((x) => x.category === "wall" || x.category === "window" || x.category === "door");
  if (h) return h;
  if (PARTS.includes(type)) {
    if (parentCategory) return { category: parentCategory, source: "inheritance" };
    const l = (layer || "").toLowerCase();
    for (const cat of ["wall", "stair", "window"]) {
      for (const set of compiled.keyword) {
        if (set.rules.some((r) => r.category === cat && ruleMatches(r, l, codeOf(l, set.codes)))) return { category: cat, source: "keyword", set: set.id };
      }
    }
  }
  return { category: "other", source: "none" };
}

/** Category only (see classify). */
export function classifyElement(type, layer, parentCategory = null, refs = [], compiled = DEFAULT_COMPILED) {
  return classify(type, layer, parentCategory, refs, compiled).category;
}

/**
 * Report of a classification: counts per category and source, layers of parts and proxies that no
 * rule matched (category "other"), layers whose elements were ignored by a rule.
 * @param elements  iterable of {type, layer, category, classifiedBy: {source, set}}
 */
export function classificationReport(elements) {
  const counts = {}, unmatched = new Map(), ignored = new Map();
  for (const e of elements) {
    const cat = e.category ?? "ignored";
    const src = e.classifiedBy?.source || "none";
    (counts[cat] ||= {})[src] = (counts[cat][src] || 0) + 1;
    if (e.category === "other" && PARTS.includes(e.type)) unmatched.set(e.layer || "", (unmatched.get(e.layer || "") || 0) + 1);
    if (e.category == null && src !== "class") {
      const k = `${e.layer || ""}\u0000${e.classifiedBy?.set || ""}`;
      ignored.set(k, (ignored.get(k) || 0) + 1);
    }
  }
  const list = (m) => [...m].map(([k, count]) => ({ layer: k, count })).sort((a, b) => b.count - a.count || a.layer.localeCompare(b.layer));
  return {
    counts,
    unmatchedLayers: list(unmatched),
    ignoredLayers: list(ignored).map(({ layer, count }) => { const [l, set] = layer.split("\u0000"); return { layer: l, set, count }; }),
  };
}
