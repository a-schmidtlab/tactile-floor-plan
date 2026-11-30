// Settings profile in the interface: choice of the profile (step 2), its options (braille table and
// dimensions), the project's overrides, user profiles in this browser, profile files, room-type rule
// sets and abbreviations (step 4), element classification rule sets and report (step 1), and the
// braille review notices. See docs/profiles.md.
import { $, esc, download, announce, brailleUnicode } from "./helpers.js";
import { state, activeProfile, current, ROOM_TYPES } from "./state.js";
import { PROFILES, ROOM_TYPE_SETS, profileById, profileFile, readProfileFile, ProfileError } from "../core/profiles.js";
import { CLASSIFICATION_SETS } from "../core/classification.js";
import { TABLES } from "../core/braille/index.js";
import { DIMENSION_PRESETS } from "../core/braille/presets.js";
import { t, num, language, has } from "../i18n.js";

const KEY_DEFAULT = "tfp:profile";
const KEY_USER = "tfp:profiles";
const OWN_SET = "own-rules";

let hooks = { changed: () => {}, reload: () => {}, error: () => {} };

const store = {
  get(key, fallback) { try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode or full */ } },
};

/** Name of a profile in the interface language. */
export function profileName(p) {
  if (typeof p.name === "string") return p.name;
  return p.name[language()] || p.name.en || Object.values(p.name)[0] || p.id;
}

/** Profile for a new project: the last one chosen, on first start by interface language. */
export function defaultProfileId() {
  const saved = store.get(KEY_DEFAULT, null);
  if (saved && (PROFILES[saved] || state.userProfiles[saved])) return saved;
  return language() === "de" ? "germany" : "international-en";
}

/** Reads the user's profiles; called once at start. */
export function initProfiles() {
  state.userProfiles = store.get(KEY_USER, {}) || {};
  state.profile = { id: defaultProfileId(), overrides: {} };
}

/** Profile of a project ({id, overrides, definition?}); unknown user profiles come with their definition. */
export function useProjectProfile(p) {
  if (p.definition && !PROFILES[p.id] && !state.userProfiles[p.id]) {
    state.userProfiles[p.id] = p.definition;
    store.set(KEY_USER, state.userProfiles);
  }
  let id = p.id;
  try { profileById(id, state.userProfiles); } catch (e) { hooks.error(t("profile.unknown", { id })); id = defaultProfileId(); }
  state.profile = { id, overrides: structuredClone(p.overrides || {}) };
}

/** Profile information for project files. */
export function projectProfile() {
  const out = { id: state.profile.id, overrides: state.profile.overrides };
  if (state.userProfiles[state.profile.id]) out.definition = state.userProfiles[state.profile.id];
  return out;
}

const classificationKey = (p) => JSON.stringify(p.classification_sets);

/** Changes the project's overrides (partial profile); reloads the model when the element rules change. */
function override(changes) {
  const before = classificationKey(activeProfile());
  for (const [k, v] of Object.entries(changes)) {
    if (v === undefined) delete state.profile.overrides[k];
    else state.profile.overrides[k] = v;
  }
  afterChange(before);
}

function afterChange(before) {
  drawAll();
  // other element rules: read the model again (it computes afterwards), otherwise compute
  if (classificationKey(activeProfile()) !== before) hooks.reload();
  else hooks.changed();
}

function setProfile(id) {
  const before = classificationKey(activeProfile());
  state.profile = { id, overrides: {} };
  store.set(KEY_DEFAULT, id);
  afterChange(before);
  announce(t("profile.switched", { name: profileName(activeProfile()) }));
}

// ------------------------------------------------------------------------------------- drawing

export function drawAll() {
  drawProfile();
  drawReview();
  drawRules();
  drawAbbreviations();
  drawClassificationSets();
}

function drawProfile() {
  const p = activeProfile();
  const users = Object.values(state.userProfiles);
  $("#profile").innerHTML = Object.values(PROFILES).map((x) => `<option value="${esc(x.id)}">${esc(profileName(x))}</option>`).join("") +
    (users.length ? `<optgroup label="${esc(t("profile.mine"))}">${users.map((x) => `<option value="${esc(x.id)}">${esc(profileName(x))}</option>`).join("")}</optgroup>` : "");
  $("#profile").value = state.profile.id;
  const table = TABLES[p.braille_table];
  const preset = DIMENSION_PRESETS.find((x) => x.id === p.braille_dimensions);
  $("#profileSummary").textContent = t("profile.summary", {
    table: table?.meta.name ?? p.braille_table, dimensions: preset?.name ?? p.braille_dimensions,
    rooms: p.room_type_sets.map((x) => (typeof x === "string" ? x : x.name)).join(", "),
  });
  $("#brailleTable").innerHTML = Object.values(TABLES).map((x) => `<option value="${esc(x.meta.id)}">${esc(x.meta.name)}</option>`).join("");
  $("#brailleTable").value = p.braille_table;
  $("#brailleDimensions").innerHTML = DIMENSION_PRESETS.map((x) => `<option value="${esc(x.id)}">${esc(x.name)} – ${num(x.dot_diameter_mm, 2)} / ${num(x.dot_spacing_mm, 2)} / ${num(x.cell_spacing_mm, 2)} mm</option>`).join("");
  $("#brailleDimensions").value = p.braille_dimensions;
  if (preset) {
    $("#brailleDimensionsSource").innerHTML = `${esc(t("profile.source"))} ${esc(preset.source.title)}, ${esc(preset.source.clause)}. ` +
      `<a href="${esc(preset.source.url)}" target="_blank" rel="noopener">${esc(t("profile.sourceLink"))}</a>` +
      (preset.source.verified ? "" : ` <span class="warn-text">${esc(t("profile.sourceUnverified"))}</span>`);
  }
  const changed = Object.keys(state.profile.overrides).length;
  $("#profileChanged").hidden = !changed;
  $("#profileChanged").textContent = t("profile.changed", { count: changed });
  $("#profileReset").disabled = !changed;
  $("#profileDelete").hidden = !state.userProfiles[state.profile.id];
}

/** Review notice of the braille table at the title (step 2) and in the room step (step 4). */
function drawReview() {
  const table = TABLES[activeProfile().braille_table];
  const pending = table && table.meta.reviewStatus !== "reviewed";
  const text = pending ? t("profile.review", { table: table.meta.name }) : "";
  for (const id of ["#profileReview", "#roomsReview"]) {
    $(id).hidden = !pending;
    $(id).textContent = text;
  }
}

function setName(s) {
  return typeof s === "string" ? ROOM_TYPE_SETS[s]?.name ?? s : s.name;
}
const setId = (s) => (typeof s === "string" ? s : s.id);

function drawRules() {
  const active = activeProfile().room_type_sets;
  const inactive = Object.keys(ROOM_TYPE_SETS).filter((id) => !active.some((s) => setId(s) === id));
  const item = (s, i, on) => {
    const id = setId(s), name = setName(s);
    const count = (typeof s === "string" ? ROOM_TYPE_SETS[s] : s).rules.reduce((n, r) => n + r.patterns.length, 0);
    return `<li data-key="${esc(id)}" data-set="${esc(id)}">
      <label class="check"><input type="checkbox" data-field="active" ${on ? "checked" : ""}> <span>${esc(name)}</span></label>
      <span class="small quiet">${esc(t("rules.patterns", { count }))}</span>
      ${on ? `<button type="button" class="icon-button" data-field="up" ${i === 0 ? "disabled" : ""} aria-label="${esc(t("rules.up", { name }))}" title="${esc(t("rules.upTitle"))}">↑</button>
      <button type="button" class="icon-button" data-field="down" ${i === active.length - 1 ? "disabled" : ""} aria-label="${esc(t("rules.down", { name }))}" title="${esc(t("rules.downTitle"))}">↓</button>` : ""}
      <button type="button" class="small-button" data-field="export" aria-label="${esc(t("rules.exportNamed", { name }))}">${esc(t("rules.export"))}</button>
    </li>`;
  };
  $("#ruleSetList").innerHTML = active.map((s, i) => item(s, i, true)).join("") + inactive.map((id, i) => item(id, i, false)).join("");
  const sel = $("#patternType").value;
  $("#patternType").innerHTML = ROOM_TYPES.map((x) => `<option value="${x}">${esc(t(`type.${x}`))}</option>`).join("");
  $("#patternType").value = sel || "service";
}

function drawAbbreviations() {
  const own = activeProfile().abbreviation_overrides || {};
  const table = current().braille_table;
  $("#abbrList").innerHTML = Object.entries(own).map(([name, texts]) => {
    const label = t("abbr.entry", { name, texts: texts.join(", ") });
    return `<li data-key="abbr:${esc(name)}"><span>${esc(label)} <span class="braille-text">${esc(texts.map((x) => brailleUnicode(x, table) ?? t("braille.unrepresentable")).join(" · "))}</span></span>
      <button type="button" class="icon-button" data-abbr-remove="${esc(name)}" aria-label="${esc(t("common.removeNamed", { name: label }))}" title="${esc(t("common.remove"))}">✕</button></li>`;
  }).join("");
  $("#abbrList").hidden = !Object.keys(own).length;
}

function drawClassificationSets() {
  const active = activeProfile().classification_sets;
  const inactive = Object.keys(CLASSIFICATION_SETS).filter((id) => !active.some((s) => setId(s) === id));
  const box = (s, on) => {
    const def = typeof s === "string" ? CLASSIFICATION_SETS[s] : s;
    return `<label class="check"><input type="checkbox" data-class-set="${esc(def.id)}" ${on ? "checked" : ""}> <span>${esc(def.name)}</span> <span class="small quiet">${esc(t(`classification.source.${def.source}`))}</span></label>`;
  };
  $("#classificationSets").innerHTML = active.map((s) => box(s, true)).join("") + inactive.map((id) => box(id, false)).join("");
}

/** Report of the element classification (step 1): counts per category and source, unmatched layers. */
export function drawClassification(report) {
  const box = $("#classificationBox");
  if (!report) { box.hidden = true; return; }
  const cats = ["wall", "window", "door", "stair"];
  const sources = ["class", "classification", "layer", "inheritance", "keyword"];
  const cell = (c, s) => report.counts[c]?.[s] || 0;
  const rows = cats.filter((c) => report.counts[c]).map((c) => `<tr><th scope="row">${esc(t(`classification.cat.${c}`))}</th>${sources.map((s) => `<td>${num(cell(c, s), 0)}</td>`).join("")}</tr>`).join("");
  const unmatched = report.unmatchedLayers;
  $("#classificationReport").innerHTML = `
    <div class="table-wrap" tabindex="0" role="region" aria-label="${esc(t("classification.caption"))}"><table class="small-table">
      <caption class="small">${esc(t("classification.caption"))}</caption>
      <thead><tr><th scope="col">${esc(t("classification.colCategory"))}</th>${sources.map((s) => `<th scope="col">${esc(t(`classification.by.${s}`))}</th>`).join("")}</tr></thead>
      <tbody>${rows}</tbody></table></div>
    ${unmatched.length ? `<p class="small warn-text">${esc(t("classification.unmatched", { count: unmatched.reduce((n, x) => n + x.count, 0) }))}</p>
      <ul class="small">${unmatched.slice(0, 12).map((x) => `<li>${esc(x.layer || t("classification.noLayer"))}: ${num(x.count, 0)}</li>`).join("")}</ul>` : ""}
    ${report.ignoredLayers.length ? `<details><summary class="small">${esc(t("classification.ignored", { count: report.ignoredLayers.reduce((n, x) => n + x.count, 0) }))}</summary>
      <ul class="small">${report.ignoredLayers.slice(0, 20).map((x) => `<li>${esc(x.layer || t("classification.noLayer"))} (${esc(x.set || "")}): ${num(x.count, 0)}</li>`).join("")}</ul></details>` : ""}`;
  box.hidden = false;
}

// ------------------------------------------------------------------------------------- actions

const slug = (s) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "profile";

async function readFile(input, kind) {
  const f = input.files[0];
  input.value = "";
  if (!f) return null;
  try {
    return readProfileFile(await f.text(), kind).value;
  } catch (e) {
    if (!(e instanceof ProfileError)) return hooks.error(String(e.message || e)), null;
    const p = { ...e.params };
    if (e.code === "profile.invalid" && has(`schema.${p.keyword}`)) p.message = t(`schema.${p.keyword}`, p.detail);
    hooks.error(t(`error.${e.code}`, p));
    return null;
  }
}

function moveSet(id, delta) {
  const list = [...activeProfile().room_type_sets];
  const i = list.findIndex((s) => setId(s) === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  override({ room_type_sets: list });
  $(`#ruleSetList [data-set="${CSS.escape(id)}"] [data-field="${delta < 0 ? "up" : "down"}"]`)?.focus();
  announce(t("rules.moved", { name: setName(list[j]), position: j + 1 }));
}

export function setup(h) {
  hooks = { ...hooks, ...h };
  $("#profile").addEventListener("change", (ev) => setProfile(ev.target.value));
  $("#brailleTable").addEventListener("change", (ev) => override({ braille_table: ev.target.value }));
  $("#brailleDimensions").addEventListener("change", (ev) => override({ braille_dimensions: ev.target.value }));
  $("#profileReset").onclick = () => { const before = classificationKey(activeProfile()); state.profile.overrides = {}; afterChange(before); announce(t("profile.resetDone")); };
  $("#profileSave").onclick = () => {
    const name = $("#profileName").value.trim();
    if (!name) { $("#profileName").focus(); return hooks.error(t("profile.nameMissing")); }
    let id = `my-${slug(name)}`;
    while (PROFILES[id]) id += "-1";
    const def = { ...activeProfile(), id, name, based_on: state.profile.id };
    delete def.$schema;
    state.userProfiles[id] = def;
    store.set(KEY_USER, state.userProfiles);
    state.profile = { id, overrides: {} };
    store.set(KEY_DEFAULT, id);
    $("#profileName").value = "";
    drawAll();
    hooks.changed();
    announce(t("profile.saved", { name }));
  };
  $("#profileExport").onclick = () => {
    const p = activeProfile();
    download(`${slug(profileName(p))}.tfp-profile.json`, profileFile(p), "application/json");
    announce(t("profile.exported", { name: profileName(p) }));
  };
  $("#profileImport").onclick = () => $("#profileFile").click();
  $("#profileFile").addEventListener("change", async (ev) => {
    const p = await readFile(ev.target, "profile");
    if (!p) return;
    const def = { ...p };
    delete def.format; delete def.version; delete def.$schema;
    if (PROFILES[def.id]) def.id = `my-${def.id}`;
    state.userProfiles[def.id] = def;
    store.set(KEY_USER, state.userProfiles);
    setProfile(def.id);
    announce(t("profile.imported", { name: profileName(def) }));
  });
  $("#profileDelete").onclick = () => {
    const name = profileName(activeProfile());
    delete state.userProfiles[state.profile.id];
    store.set(KEY_USER, state.userProfiles);
    store.set(KEY_DEFAULT, null);
    setProfile(defaultProfileId());
    announce(t("profile.deleted", { name }));
  };

  // room-type rule sets
  $("#ruleSetList").addEventListener("change", (ev) => {
    if (ev.target.dataset.field !== "active") return;
    const id = ev.target.closest("li").dataset.set;
    const list = [...activeProfile().room_type_sets];
    if (ev.target.checked) list.push(id);
    else list.splice(list.findIndex((s) => setId(s) === id), 1);
    override({ room_type_sets: list });
    $(`#ruleSetList [data-set="${CSS.escape(id)}"] [data-field="active"]`)?.focus();
  });
  $("#ruleSetList").addEventListener("click", (ev) => {
    const f = ev.target.closest("button")?.dataset.field;
    if (!f) return;
    const id = ev.target.closest("li").dataset.set;
    if (f === "up") moveSet(id, -1);
    else if (f === "down") moveSet(id, 1);
    else if (f === "export") {
      const s = activeProfile().room_type_sets.find((x) => setId(x) === id) ?? id;
      const def = typeof s === "string" ? ROOM_TYPE_SETS[s] : s;
      download(`${def.id}.room-types.json`, JSON.stringify(def, null, 2), "application/json");
    }
  });
  $("#patternAdd").onclick = () => {
    const pattern = $("#patternText").value.trim();
    if (!pattern) { $("#patternText").focus(); return; }
    const type = $("#patternType").value;
    const list = [...activeProfile().room_type_sets];
    let own = list.find((s) => typeof s === "object" && s.id === OWN_SET);
    if (!own) { own = { id: OWN_SET, name: t("rules.ownName"), language: language(), rules: [] }; list.unshift(own); }
    else { own = structuredClone(own); list[list.findIndex((s) => setId(s) === OWN_SET)] = own; }
    let rule = own.rules.find((r) => r.type === type);
    if (!rule) own.rules.push(rule = { type, patterns: [] });
    if (!rule.patterns.includes(pattern)) rule.patterns.push(pattern);
    $("#patternText").value = "";
    override({ room_type_sets: list });
    announce(t("rules.added", { pattern, type: t(`type.${type}`) }));
  };
  $("#ruleSetImport").onclick = () => $("#ruleSetFile").click();
  $("#ruleSetFile").addEventListener("change", async (ev) => {
    const s = await readFile(ev.target, "roomTypes");
    if (!s) return;
    const list = activeProfile().room_type_sets.filter((x) => setId(x) !== s.id);
    override({ room_type_sets: [s, ...list] });
    announce(t("rules.imported", { name: s.name }));
  });

  // abbreviations
  const abbrTexts = () => $("#abbrTexts").value.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  $("#abbrTexts").addEventListener("input", () => {
    const table = current().braille_table;
    const list = abbrTexts();
    $("#abbrBraille").textContent = list.length ? list.map((x) => brailleUnicode(x, table) ?? t("braille.unrepresentable")).join(" · ") : "–";
  });
  $("#abbrAdd").onclick = () => {
    const name = $("#abbrName").value.trim(), texts = abbrTexts();
    if (!name) return $("#abbrName").focus();
    if (!texts.length) return $("#abbrTexts").focus();
    override({ abbreviation_overrides: { ...(activeProfile().abbreviation_overrides || {}), [name]: texts } });
    $("#abbrName").value = $("#abbrTexts").value = "";
    $("#abbrBraille").textContent = "–";
    announce(t("abbr.added", { name, texts: texts.join(", ") }));
  };
  $("#abbrList").addEventListener("click", (ev) => {
    const name = ev.target.closest("[data-abbr-remove]")?.dataset.abbrRemove;
    if (name == null) return;
    const own = { ...(activeProfile().abbreviation_overrides || {}) };
    delete own[name];
    override({ abbreviation_overrides: Object.keys(own).length ? own : undefined });
    announce(t("common.removed"));
  });

  // classification rule sets (step 1)
  $("#classificationSets").addEventListener("change", (ev) => {
    const id = ev.target.dataset.classSet;
    if (!id) return;
    const list = [...activeProfile().classification_sets];
    if (ev.target.checked) list.push(id);
    else list.splice(list.findIndex((s) => setId(s) === id), 1);
    override({ classification_sets: list });
  });
  $("#classificationImport").onclick = () => $("#classificationFile").click();
  $("#classificationFile").addEventListener("change", async (ev) => {
    const s = await readFile(ev.target, "classification");
    if (!s) return;
    const list = activeProfile().classification_sets.filter((x) => setId(x) !== s.id);
    override({ classification_sets: [s, ...list] });
    announce(t("classification.imported", { name: s.name }));
  });
}
