// Interface as a wizard in 7 steps: load, storey, align and crop, rooms, guide paths, print plates,
// export. The preview stays visible. All computation runs in the Web Worker (worker.js ->
// core/session.js); this module wires the interface to it. See docs/architecture.md.
import { serializeProject, parseProject, matchesIfc, ifcHeaderHash, convertLegacyStorey, LEGACY_PROFILE } from "./core/project-file.js";
import { LANGUAGES, detectLanguage, setLanguage, onLanguageChange, language, t, raw, num, has } from "./i18n.js";
import { APP_VERSION } from "./version.js";
import { $, $$, esc, fileSize, download, replaceHtml, brailleUnicode, announce } from "./ui/helpers.js";
import { state, actions, S, newSettings, DIMENSIONS, fitsWhole, activeProfile, current } from "./ui/state.js";
import * as M from "./ui/messages.js";
import { drawStepper, showStep, drawHeading } from "./ui/steps.js";
import * as V from "./ui/preview.js";
import * as R from "./ui/rooms.js";
import * as P from "./ui/plates.js";
import * as Pr from "./ui/profile.js";

// Single-file build: worker code as blob URL from the bundle (classic worker; WASM bytes come with "load")
const worker = globalThis.TFP_WORKER_URL
  ? new Worker(globalThis.TFP_WORKER_URL)
  : new Worker(new URL("./worker.js", import.meta.url), { type: "module" });

// ---------------------------------------------------------------- language
$("#language").innerHTML = Object.entries(LANGUAGES).map(([code, l]) => `<option value="${code}" lang="${code}">${esc(l.name)}</option>`).join("");
$("#language").addEventListener("change", (ev) => { setLanguage(ev.target.value); announce(t("language.changed")); });

/** Name templates for the worker (part names, plate names, legend) in the current language. */
function sendLabels() {
  send({
    type: "labels",
    labels: {
      room: raw("label.room"), guidePath: raw("label.guidePath"), plateAndWalls: raw("label.plateAndWalls"), tile: raw("label.tile"),
      plate: raw("label.plate"), plateTitle: raw("label.plateTitle"), fileModel: raw("label.fileModel"), fileOriginal: raw("label.fileOriginal"),
      fileStl: raw("label.fileStl"), fileLegend: raw("label.fileLegend"), description: raw("label.description"),
      legend: {
        heading: raw("legend.heading"), title: raw("legend.title"),
        columns: [raw("legend.colBraille"), raw("legend.colRoom"), raw("legend.colArea")],
        textures: raw("legend.textures"), structures: raw("legend.structures"), review: raw("legend.review"), locale: LANGUAGES[language()].locale,
        textureNames: Object.fromEntries(["dots", "diagonal", "longitudinal", "smooth"].map((k) => [k, raw(`texture.${k}`)])),
        typeNames: Object.fromEntries(["wet", "kitchen", "circulation", "living", "service"].map((k) => [k, raw(`type.${k}`)])),
        table: raw("legend.table"), pending: raw("legend.pending"),
      },
    },
  });
}

function drawDimensionFields() {
  replaceHtml($("#dimensionFields"), DIMENSIONS.map((k) => `<label for="dim_${k}">${esc(t(`dim.${k}`))}</label><span class="unit-field"><input id="dim_${k}" data-dim="${k}" type="number" step="0.1" min="0" value="${S()?.settings[k] ?? current()[k]}" inputmode="decimal"><span>mm</span></span>`).join(""));
}

onLanguageChange((code) => {
  $("#language").value = code;
  drawDimensionFields();
  P.fillBedPresets();
  if (S()) P.showBed();
  drawHeading();
  drawTheme();
  V.drawToolText();
  Pr.drawAll();
  if (state.modelInfo) { showModelInfo(); showStoreys(); showAdditions(); showTitleBraille(); showVariants(); Pr.drawClassification(state.modelInfo.classification); }
  if (state.result) {
    R.showRooms();
    P.showPlates(state.result.plates);
    showStatus(state.result);
    showExportInfo();
    V.labelSvg();
  } else if (!state.modelInfo) $("#status").textContent = t("status.noModel");
  sendLabels();
  if (state.result) compute(); // part and plate names in the preview follow the language
  refresh();
});

// ---------------------------------------------------------------- worker
let waitingFor = null;
worker.onmessage = (e) => {
  const m = e.data;
  if (globalThis.TFP_LOG) console.info(`worker: ${m.type} ${m.key || m.code || ""}`);
  if (m.type === "progress") return progress(t(m.key, m.params), m.fraction);
  progress(null);
  if (pending.size && (pending.has(m.type) || m.type === "error")) {
    const [type, p] = pending.has(m.type) ? [m.type, pending.get(m.type)] : [...pending.entries()][0];
    pending.delete(type);
    return m.type === "error" ? p.reject(m) : p.resolve(m);
  }
  if (m.type === "error") {
    showError(errorText(m));
    if (m.stack) console.error(m.stack);
    countAnswer();
  } else if (m.type === "loaded") loaded(m);
  else if (m.type === "result") { if (S()) showResult(m); countAnswer(); } // no storey: answer from before a reload
  else if (m.type === "proposal") {
    S().cuts = m.cuts;
    M.clear("proposal");
    if (!m.cuts.length) M.add("plates.fitsWithoutSplit", {}, "info", 6, "proposal");
    announce(m.cuts.length ? t("plates.proposed", { count: m.cuts.length }) : t("plates.noSplitNeeded"));
    P.showCuts();
    compute();
  } else if (m.type === "joints") {
    const c = S().cuts[m.index];
    if (c) c.joints = m.joints;
    compute();
  } else if (m.type === "export") {
    for (const f of m.files) download(f.name, f.data);
    exported(m.files.map((f) => f.name));
  }
  if (waitingFor) { const w = waitingFor; waitingFor = null; w(m); }
};
const send = (m, transfer) => worker.postMessage(m, transfer || []);
// request with answer (promise), e.g. for PDF guide paths
const pending = new Map();
function ask(m, transfer) {
  return new Promise((resolve, reject) => { pending.set(m.type, { resolve, reject }); send(m, transfer); });
}
function countAnswer() {
  state.answers++;
  document.body.dataset.answers = String(state.answers);
}
const errorText = (e) => (e.code && has(`error.${e.code}`) ? t(`error.${e.code}`, e.params) : e.message || String(e));

function progress(text, fraction) {
  $("#progress").hidden = text == null;
  document.body.classList.toggle("computing", text != null);
  $("#canvas").setAttribute("aria-busy", text != null ? "true" : "false");
  if (text != null) {
    $("#progressText").textContent = text;
    $("#progressBar").value = fraction ?? 0;
  }
}

function showError(text) {
  M.add("message.error", { text }, "error", state.step);
  const b = $("#errorBanner");
  b.querySelector(".banner-text").textContent = text;
  b.hidden = false;
  refresh();
}
$("#errorClose").onclick = () => { $("#errorBanner").hidden = true; };

/** Bring stepper, messages and header up to date. */
function refresh() {
  drawStepper();
  M.draw(state.step);
  const g = state.storeys.find((x) => x.id === state.storeyId);
  $("#fileChip").hidden = !state.modelInfo;
  if (state.file) $("#fileChipText").textContent = `${state.file.name}${g ? ` · ${g.name.split("|")[0].trim()}` : ""}`;
}
Object.assign(actions, { compute: () => compute(), send, refresh });

// ---------------------------------------------------------------- local storage
const storageKey = () => state.file && `tfp:${state.file.name}:${state.file.size}`;
function saveLocal() {
  try {
    localStorage.setItem(storageKey(), JSON.stringify(state.project));
    localStorage.setItem(`${storageKey()}:profile`, JSON.stringify(Pr.projectProfile()));
  } catch (e) { /* private mode or full */ }
}
/**
 * Profile remembered for this IFC file. Settings saved without profile information (also those of
 * the predecessor) are read as "Germany"; a new file gets the default profile.
 */
function loadLocalProfile() {
  let p = null, older = false;
  try {
    p = JSON.parse(localStorage.getItem(`${storageKey()}:profile`));
    older = !p && !!(localStorage.getItem(storageKey()) || localStorage.getItem(`tastmodell:${state.file.name}:${state.file.size}`));
  } catch (e) { /* none */ }
  Pr.useProjectProfile(p && p.id ? p : older ? LEGACY_PROFILE : { id: Pr.defaultProfileId(), overrides: {} });
  Pr.drawAll();
}
/** Saved settings of this IFC file; settings of the private predecessor are converted (and kept). */
function loadLocal() {
  try {
    const own = localStorage.getItem(storageKey());
    if (own) return JSON.parse(own);
    const legacy = localStorage.getItem(`tastmodell:${state.file.name}:${state.file.size}`);
    if (!legacy) return null;
    const converted = Object.fromEntries(Object.entries(JSON.parse(legacy)).map(([id, s]) => [id, convertLegacyStorey(s).storey]));
    localStorage.setItem(storageKey(), JSON.stringify(converted));
    return converted;
  } catch (e) {
    return null;
  }
}

// ---------------------------------------------------------------- step 1: load file
async function loadFile(file, { keep = false } = {}) {
  // keep: read the same file again (element rules changed), stay at storey and step
  state.reload = keep ? { step: state.step, storeyId: state.storeyId } : null;
  if (keep) saveLocal();
  state.ifcFile = file;
  state.file = { name: file.name, size: file.size };
  state.modelInfo = null;
  state.result = null;
  state.storeyId = null;
  M.clear();
  $("#errorBanner").hidden = true;
  if (!keep) { showStep(1); loadLocalProfile(); }
  refresh();
  progress(t("progress.readFile"), 0.02);
  const data = await file.arrayBuffer();
  state.file.header_sha256 = await ifcHeaderHash(new Uint8Array(data));
  const wasm = globalThis.TFP_WASM_BYTES ? globalThis.TFP_WASM_BYTES.slice(0) : null;
  send({ type: "load", data, wasm, classification: activeProfile().classification_sets }, [data, ...(wasm ? [wasm] : [])]);
}
/** The element rules of the profile changed: read the model again. */
function reloadModel() {
  if (state.ifcFile) loadFile(state.ifcFile, { keep: true });
}
$("#ifcFile").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) loadFile(f); e.target.value = ""; });
for (const b of $$("[data-choose-ifc]")) b.addEventListener("click", () => $("#ifcFile").click());
for (const b of $$("[data-choose-project]")) b.addEventListener("click", () => $("#projectFile").click());

// drag and drop anywhere in the window (IFC, project file or – from step 5 on – PDF)
let dragDepth = 0;
document.addEventListener("dragenter", (e) => { if ([...(e.dataTransfer?.types || [])].includes("Files")) { dragDepth++; document.body.classList.add("drag-over"); } });
document.addEventListener("dragleave", () => { if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove("drag-over"); } });
document.addEventListener("dragover", (e) => e.preventDefault());
document.addEventListener("drop", (e) => {
  e.preventDefault();
  dragDepth = 0;
  document.body.classList.remove("drag-over");
  const f = e.dataTransfer.files[0];
  if (f && /\.ifc$/i.test(f.name)) loadFile(f);
  else if (f && /\.json$/i.test(f.name)) loadProject(f);
  else if (f && /\.pdf$/i.test(f.name) && state.result) { goTo(5, false); choosePdf(f); }
  else if (f) showError(t("error.dropType", { name: f.name }));
});

function loaded(m) {
  state.storeys = m.storeys;
  state.variants = m.variants;
  state.loadWarnings = m.warnings || [];
  const saved = loadLocal();
  state.project = saved || {};
  for (const g of m.storeys) if (!state.project[g.id]) state.project[g.id] = newSettings(g);
  M.setSource("load", state.loadWarnings.map((w) => M.fromWarning(w, { step: 1 })));
  if (!m.storeys.length) {
    showError(t("error.noStoreys"));
    return;
  }
  state.modelInfo = { ...m, saved: !!saved };
  showModelInfo();
  showStoreys();
  Pr.drawClassification(m.classification);
  $("#saveProject").disabled = false;
  const again = state.reload;
  state.reload = null;
  if (again) {
    announce(t("classification.reloaded"));
    chooseStorey(m.storeys.some((g) => g.id === again.storeyId) ? again.storeyId : m.storeys[0].id);
    if (state.step !== again.step) showStep(again.step);
    return refresh();
  }
  announce(t("load.announce", { name: state.file.name, count: m.storeys.length }));
  chooseStorey(m.storeys[Math.min(1, m.storeys.length - 1)]?.id ?? m.storeys[0].id);
  // without notes about the file go straight to the storey step
  if (!state.loadWarnings.length && state.step === 1) showStep(2);
  refresh();
}

function showModelInfo() {
  const m = state.modelInfo;
  if (!m) return;
  const unit = { 1: "unit.m", 0.001: "unit.mm", 0.01: "unit.cm", 0.1: "unit.dm" }[m.unit];
  const spaces = m.storeys.reduce((s, g) => s + g.spaces, 0);
  $("#modelInfo").innerHTML = `
    <h3>${esc(t("load.info.title"))}</h3>
    <dl class="info-list">
      <div><dt>${esc(t("load.info.file"))}</dt><dd>${esc(state.file.name)}</dd></div>
      <div><dt>${esc(t("load.info.size"))}</dt><dd>${fileSize(state.file.size)}</dd></div>
      <div><dt>${esc(t("load.info.schema"))}</dt><dd>${esc(m.schema)}</dd></div>
      <div><dt>${esc(t("load.info.unit"))}</dt><dd>${esc(unit ? t(unit) : `${m.unit} m`)}</dd></div>
      <div><dt>${esc(t("load.info.elements"))}</dt><dd>${num(m.elements, 0)}</dd></div>
      <div><dt>${esc(t("load.info.storeys"))}</dt><dd>${esc(t("load.info.storeysValue", { count: m.storeys.length, spaces }))}</dd></div>
    </dl>${m.saved ? `<p class="small ok-text">✓ ${esc(t("load.info.restored"))}</p>` : ""}`;
  $("#modelInfo").hidden = false;
  $("#dropzone").classList.add("compact");
}

// ---------------------------------------------------------------- step 2: storey
function showStoreys() {
  replaceHtml($("#storeyList"), state.storeys.map((g) => `
    <label class="storey-card" data-key="${g.id}">
      <input type="radio" name="storey" value="${g.id}" data-field="storey" ${g.id === state.storeyId ? "checked" : ""}>
      <span class="storey-text"><span class="storey-name">${esc(g.name)}</span>
        <span class="storey-info">${g.spaces ? esc(t("storey.spaces", { count: g.spaces })) : `<span class="warn-text">${esc(t("storey.noSpaces", { walls: g.walls }))}</span>`} · ${esc(t("storey.elevation", { m: num(g.elevation, 2) }))}</span></span>
    </label>`).join(""));
}
$("#storeyList").addEventListener("change", (e) => { if (e.target.name === "storey") chooseStorey(e.target.value); });

function chooseStorey(id) {
  V.setTool(null);
  state.storeyId = +id;
  const r = $(`#storeyList input[value="${id}"]`);
  if (r) r.checked = true;
  state.view = null;
  M.clear("result"); M.clear("proposal"); M.clear("action");
  showSettings();
  compute();
  refresh();
}

// ---------------------------------------------------------------- settings <-> form
function showSettings() {
  const s = S();
  $("#title").value = s.settings.title || "";
  showTitleBraille();
  for (const f of $$(".scale-field")) f.value = current().scale;
  for (const r of $$('input[name="rotation"]')) r.checked = +r.value === (s.section.extra_rotation || 0);
  $("#sectionHeight").value = s.section.section_height_m ?? 1.1;
  drawDimensionFields();
  P.showBed();
  showVariants();
  for (const [k, id] of [["textures", "#layerTextures"], ["braille", "#layerBraille"], ["numbers", "#layerNumbers"]]) $(id).checked = s.layers[k];
  showAdditions();
  P.showCuts();
}

function showVariants() {
  const s = S();
  $("#variantBox").innerHTML = state.variants.length
    ? `<fieldset class="group"><legend>${esc(t("align.variants"))}</legend><p class="small">${esc(t("align.variantsHelp"))}</p>` + state.variants.map((v) =>
      `<label class="check"><input type="checkbox" data-variant="${esc(v)}" ${s.section.variants_off.includes(v) ? "" : "checked"}> <span>${esc(v)}</span></label>`).join("") + `</fieldset>`
    : "";
}

function showTitleBraille() {
  const u = brailleUnicode($("#title").value.trim().toLowerCase(), current().braille_table);
  $("#titleBraille").textContent = u === null ? t("braille.unrepresentable") : u || "–";
  $("#title").toggleAttribute("aria-invalid", u === null);
}

let timer = null;
const later = () => { clearTimeout(timer); timer = setTimeout(compute, 400); };
$("#title").addEventListener("input", (ev) => { S().settings.title = ev.target.value.trim().toLowerCase(); showTitleBraille(); later(); });
for (const f of $$(".scale-field")) f.addEventListener("change", (ev) => setScale(+ev.target.value));
function setScale(v) {
  if (!(v > 0)) return;
  S().settings.scale = v;
  S().cuts = [];
  for (const f of $$(".scale-field")) f.value = v;
  M.clear("proposal");
  P.showCuts();
  compute();
  announce(t("align.scaleSet", { scale: v }));
}
$("#rotationGroup").addEventListener("change", (ev) => {
  if (ev.target.name !== "rotation") return;
  const s = S(), deg = +ev.target.value;
  rotateAdditions(s, deg - (s.section.extra_rotation || 0));
  s.section.extra_rotation = deg;
  s.cuts = [];
  state.view = null;
  P.showCuts();
  compute();
});

/** Drawn additions are in plan coordinates: rotate them about the origin when the rotation changes. */
function rotateAdditions(s, deg) {
  if (!deg) return;
  const w = (deg * Math.PI) / 180, c = Math.cos(w), sn = Math.sin(w);
  const p = ([x, y]) => [+(x * c - y * sn).toFixed(3), +(x * sn + y * c).toFixed(3)];
  const poly = (list) => list && list.map((d) => ({ a: d.a.map(p), l: (d.l || []).map((r) => r.map(p)) }));
  for (const l of s.extras.guidePaths) { if (l.line) l.line = l.line.map(p); if (l.area) l.area = poly(l.area); }
  for (const a of s.extras.derived) a.area = poly(a.area);
  if (s.extras.crop) s.extras.crop = poly(s.extras.crop);
  s.section.added_areas = s.section.added_areas.map(poly);
  for (const k of s.section.floor_levels) k.area = poly(k.area);
}
$("#sectionHeight").addEventListener("change", (ev) => { S().section.section_height_m = +ev.target.value; compute(); });
$("#dimensionFields").addEventListener("change", (ev) => { const k = ev.target.dataset.dim; if (k) { S().settings[k] = +ev.target.value; compute(); } });
$("#dimensionsReset").onclick = () => {
  for (const k of DIMENSIONS) delete S().settings[k];
  drawDimensionFields();
  compute();
  announce(t("align.dimensionsReset"));
};
$("#variantBox").addEventListener("change", (ev) => {
  const v = ev.target.dataset.variant;
  if (v == null) return;
  const off = new Set(S().section.variants_off);
  ev.target.checked ? off.delete(v) : off.add(v);
  S().section.variants_off = [...off];
  compute();
});
for (const [k, id] of [["textures", "#layerTextures"], ["braille", "#layerBraille"], ["numbers", "#layerNumbers"]]) {
  $(id).addEventListener("change", (ev) => { if (S()) { S().layers[k] = ev.target.checked; compute(); } });
}
$("#layerAids").addEventListener("change", () => V.drawOverlay());

// ---------------------------------------------------------------- compute and show
function compute() {
  if (state.storeyId == null) return;
  saveLocal();
  send({ type: "compute", storeyId: state.storeyId, storey: S(), profile: activeProfile() });
}

function showStatus(m) {
  const parts = [t("status.size", { w: num(m.plate[0], 0), h: num(m.plate[1], 0) }), t("status.tiles", { count: m.tiles })];
  if (m.plates.length) parts.push(t("status.plates", { count: m.plates.length }));
  parts.push(t("status.duration", { s: num(m.duration / 1000, 1) }));
  $("#status").textContent = parts.join(", ");
  return parts.join(", ");
}

function showResult(m) {
  state.result = m;
  V.showSvg(m);
  R.showRooms(m.rooms);
  P.showPlates(m.plates);
  const status = showStatus(m);
  // messages of the result, grouped per step
  const out = [];
  if (m.floorLevels.length > 1) out.push({ key: "result.raisedZone", params: { m: m.floorLevels[1] }, step: 3 });
  if (m.withoutSpaces) {
    out.push({ key: "result.derivedRooms", kind: "warn", step: 4 });
    out.push({ key: "result.derivedRoomsShort", kind: "warn", step: 2 });
  }
  for (const w of m.warnings) {
    out.push(M.fromWarning(w));
    // the scale hint (very many plates) also appears next to the scale in step 3
    if (w.code === "scale.many_plates") out.push(M.fromWarning(w, { step: 3, kind: "info" }));
  }
  for (const [i, p] of m.plates.entries()) for (const w of p.warnings) {
    const inner = M.fromWarning(w);
    out.push({ key: "message.plateWarning", params: { nr: i + 1, inner }, kind: inner.kind, step: 6, group: "plate" });
  }
  if (!S().cuts.length && !fitsWhole()) out.push({ key: "result.splitNeeded", params: { w: m.plate[0], h: m.plate[1] }, kind: "warn", step: 6 });
  if (m.plates.some((p) => !p.fits)) out.push({ key: "result.plateTooLarge", kind: "warn", step: 6 });
  M.setSource("result", out);
  if (state.note) { M.add(state.note.key, state.note.params, "info", 5); state.note = null; }
  showExportInfo();
  refresh();
  announce(t("result.announce", { status }));
}

// ---------------------------------------------------------------- tools and additions
for (const b of $$("[data-tool]")) b.addEventListener("click", () => V.setTool(state.tool === b.dataset.tool ? null : b.dataset.tool));
const rectJSON = ([[x0, y0], [x1, y1]]) => [{ a: [[Math.min(x0, x1), Math.min(y0, y1)], [Math.max(x0, x1), Math.min(y0, y1)], [Math.max(x0, x1), Math.max(y0, y1)], [Math.min(x0, x1), Math.max(y0, y1)]], l: [] }];
function toolDone(tool, pts) {
  const s = S();
  if (tool === "guide" && pts.length >= 2) s.extras.guidePaths.push({ line: pts, width_m: +$("#guideWidth").value || 1.2 });
  else if (tool === "room" && pts.length === 2) s.extras.derived.push({ name: $("#roomName").value.trim() || t("label.roomDefault"), area: rectJSON(pts), door_m: 0.9 });
  else if (tool === "crop" && pts.length === 2) { s.extras.crop = rectJSON(pts); s.cuts = []; P.showCuts(); }
  else if (tool === "area" && pts.length === 2) s.section.added_areas.push(rectJSON(pts));
  else if (tool === "floor" && pts.length === 2) s.section.floor_levels.push({ area: rectJSON(pts), floor_rel_m: +$("#floorLevel").value || 0 });
  else return;
  showAdditions();
  V.drawOverlay();
  compute();
  announce(t("tool.added", { tool: t(`tool.${tool}`) }));
}

const removeButton = (key, text) => `<button type="button" class="icon-button" data-remove="${key}" aria-label="${esc(t("common.removeNamed", { name: text }))}" title="${esc(t("common.remove"))}">✕</button>`;
function showAdditions() {
  const s = S();
  if (!s) return;
  const z = [];
  if (s.extras.crop) z.push(`<li data-key="crop"><span>${esc(t("tool.crop"))}</span>${removeButton("crop", t("tool.crop"))}</li>`);
  s.section.added_areas.forEach((b, i) => { const n = t("additions.area", { n: i + 1 }); z.push(`<li data-key="area:${i}"><span>${esc(n)}</span>${removeButton(`area:${i}`, n)}</li>`); });
  s.section.floor_levels.forEach((b, i) => { const n = t("additions.floor", { m: num(b.floor_rel_m, 2) }); z.push(`<li data-key="floor:${i}"><span>${esc(n)}</span>${removeButton(`floor:${i}`, n)}</li>`); });
  replaceHtml($("#cropList"), z.join(""));
  $("#cropBox").hidden = !z.length;
  replaceHtml($("#derivedList"), s.extras.derived.map((a, i) => { const n = t("additions.derived", { name: a.name }); return `<li data-key="derived:${i}"><span>${esc(n)}</span>${removeButton(`derived:${i}`, n)}</li>`; }).join(""));
  $("#derivedList").hidden = !s.extras.derived.length;
  replaceHtml($("#guideList"), s.extras.guidePaths.map((l, i) => {
    const n = l.line ? t("additions.guideDrawn", { n: i + 1, count: l.line.length - 1, m: num(l.width_m, 2) }) : t("additions.guidePdf", { n: i + 1 });
    return `<li data-key="guidePaths:${i}"><span>${esc(n)}</span>${removeButton(`guidePaths:${i}`, t("additions.guide", { n: i + 1 }))}</li>`;
  }).join(""));
  $("#guideEmpty").hidden = !!s.extras.guidePaths.length;
}
document.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-remove]");
  if (!b || !S()) return;
  const [kind, i] = b.dataset.remove.split(":");
  const s = S();
  if (kind === "crop") { s.extras.crop = null; s.cuts = []; P.showCuts(); }
  else if (kind === "area") s.section.added_areas.splice(+i, 1);
  else if (kind === "floor") s.section.floor_levels.splice(+i, 1);
  else s.extras[kind].splice(+i, 1);
  showAdditions();
  V.drawOverlay();
  compute();
  announce(t("common.removed"));
});

// ---------------------------------------------------------------- step 6: print plates
$("#tilingPropose").onclick = () => { computeThen(() => send({ type: "propose" })); };
$("#tilingNone").onclick = () => { S().cuts = []; M.clear("proposal"); P.showCuts(); V.drawOverlay(); compute(); announce(t("plates.splitRemoved")); };
$("#tilingAddX").onclick = () => P.addCut("x");
$("#tilingAddY").onclick = () => P.addCut("y");
function computeThen(f) {
  // make sure the worker has the current state first
  waitingFor = () => f();
  compute();
}
// apply scale suggestions from messages
document.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-scale]");
  if (b && S()) setScale(+b.dataset.scale);
});

// ---------------------------------------------------------------- step 7: export
document.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-export]");
  if (!b || !state.result) return;
  let plate = b.dataset.plate === "" ? null : b.dataset.plate === "all" ? "all" : +b.dataset.plate;
  if (plate === "all" && !S().cuts.length) plate = null;
  send({ type: "export", format: b.dataset.export, plate, version: APP_VERSION, lang: LANGUAGES[language()].locale });
});
function exported(names) {
  state.exported[state.storeyId] = true;
  const list = $("#exportLog");
  for (const n of names) list.insertAdjacentHTML("afterbegin", `<li><span aria-hidden="true">✓</span> ${esc(n)}</li>`);
  while (list.children.length > 8) list.lastElementChild.remove();
  $("#exportLogBox").hidden = false;
  announce(t("export.downloaded", { names: names.join(", ") }));
  refresh();
}
function showExportInfo() {
  const m = state.result, s = S();
  if (!m) return;
  const plates = m.plates;
  const tooLarge = plates.filter((p) => !p.fits).length;
  const ok = s.cuts.length ? !tooLarge : fitsWhole();
  const withBraille = m.rooms.filter((r) => !r.off && r.type !== "none" && (r.ownBraille || r.braille)).length;
  const platesText = plates.length
    ? `${plates.length}${tooLarge ? `, <span class="warn-text">${esc(t("export.info.tooLarge", { count: tooLarge }))}</span>` : `, ${esc(t("export.info.allFit"))}`}`
    : fitsWhole() ? esc(t("export.info.onePlate")) : `<span class="warn-text">${esc(t("export.info.notSplit"))}</span>`;
  $("#exportInfo").innerHTML = `
    <dl class="info-list">
      <div><dt>${esc(t("export.info.storey"))}</dt><dd>${esc(t("export.info.storeyValue", { name: s.settings.name, title: s.settings.title || "–" }))}</dd></div>
      <div><dt>${esc(t("export.info.model"))}</dt><dd>${esc(t("export.info.modelValue", { w: num(m.plate[0], 0), h: num(m.plate[1], 0), scale: current().scale }))}</dd></div>
      <div><dt>${esc(t("export.info.tiles"))}</dt><dd>${esc(t("export.info.tilesValue", { count: m.tiles, braille: withBraille }))}</dd></div>
      <div><dt>${esc(t("export.info.plates"))}</dt><dd>${platesText}</dd></div>
    </dl>
    ${ok ? "" : `<p class="warn-text">! ${esc(t("export.info.doesNotFit"))} <button type="button" class="link" data-goto="6">${esc(t("export.info.toPlates"))}</button></p>`}`;
}

// ---------------------------------------------------------------- save / load project
function saveProject() {
  if (!state.file || !state.modelInfo) return;
  const name = `${state.file.name.replace(/\.ifc$/i, "")}.tfp.json`;
  download(name, serializeProject(state.project, state.file, APP_VERSION, Pr.projectProfile()), "application/json");
  announce(t("project.saved", { name }));
}
for (const b of $$("[data-save-project]")) b.addEventListener("click", saveProject);
async function loadProject(file) {
  let p;
  try {
    p = parseProject(await file.text());
  } catch (e) {
    return showError(errorText(e.code ? e : { message: e.message }));
  }
  if (!state.storeys.length) {
    M.add("project.openIfcFirst", { name: p.ifc?.name || "" }, "warn", 1);
    showStep(1);
    return refresh();
  }
  const rules = JSON.stringify(activeProfile().classification_sets);
  Pr.useProjectProfile(p.profile);
  Pr.drawAll();
  for (const g of state.storeys) state.project[g.id] = p.storeys[g.id] || state.project[g.id];
  for (const w of p.warnings) M.add("project.unknownKey", w.params, "warn", 1);
  if (!matchesIfc(p, state.file)) M.add("project.otherIfc", { project: p.ifc?.name || "?", file: state.file.name }, "warn", 1);
  else M.add(p.legacy ? "project.loadedLegacy" : "project.loaded", { name: file.name }, "info", 1);
  showSettings();
  if (JSON.stringify(activeProfile().classification_sets) !== rules) reloadModel();
  else compute();
  refresh();
}
$("#projectFile").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) loadProject(f); e.target.value = ""; });

// ---------------------------------------------------------------- step 5: guide paths from PDF
// choose PDF -> show layers (suggestions ticked) -> import: position by wall correlation in the worker
let pdfData = null;
$("#pdfChoose").onclick = () => $("#pdfFile").click();
$("#pdfFile").addEventListener("change", (e) => {
  const f = e.target.files[0];
  if (f) choosePdf(f);
  e.target.value = "";
});
async function choosePdf(f) {
  pdfData = await f.arrayBuffer();
  const { pdfLayers } = await import("./core/guide-paths-pdf.js");
  try {
    const { pages, layers } = await pdfLayers(pdfData);
    if (!layers.length) { M.add("pdf.noLayers", {}, "warn", 5); return refresh(); }
    $("#pdfName").textContent = f.name;
    $("#pdfLayerList").innerHTML = layers.map((l) => `<label class="check${l.suggested ? " suggested" : ""}"><input type="checkbox" value="${esc(l.name)}" ${l.suggested ? "checked" : ""}> <span>${esc(l.name)}</span>${l.suggested ? ` <span class="badge">${esc(t("pdf.suggested"))}</span>` : ""}</label>`).join("");
    $("#pdfPage").max = pages;
    $("#pdfPage").value = Math.min(+$("#pdfPage").value || 1, pages);
    $("#pdfPageInfo").textContent = t("pdf.ofPages", { count: pages });
    $("#pdfSelection").hidden = false;
    $("#pdfLayerList input")?.focus();
    announce(t("pdf.opened", { count: layers.length, suggested: layers.filter((x) => x.suggested).length }));
  } catch (err) {
    M.add("message.pdfError", { text: errorText(err) }, "error", 5);
    refresh();
  }
}
$("#pdfCancel").onclick = () => { $("#pdfSelection").hidden = true; pdfData = null; $("#pdfChoose").focus(); };
$("#pdfApply").onclick = async () => {
  const selection = $$("#pdfLayerList input:checked").map((i) => i.value);
  if (!selection.length) { M.add("pdf.selectLayer", {}, "warn", 5); return refresh(); }
  const button = $("#pdfApply");
  button.disabled = true;
  const { guidePathsFromPdf } = await import("./core/guide-paths-pdf.js");
  try {
    progress(t("progress.readPdf"), 0.1);
    const r = await guidePathsFromPdf(pdfData, +$("#pdfScale").value || 100, ask, selection, +$("#pdfPage").value || 1);
    progress(null);
    $("#pdfSelection").hidden = true;
    if (!r.guidePaths.length) { M.add("pdf.noGuidePaths", {}, "warn", 5); return refresh(); }
    S().extras.guidePaths = S().extras.guidePaths.filter((l) => !l.area).concat(r.guidePaths);
    state.note = { key: "pdf.imported", params: { count: r.guidePaths.length, layers: r.layers.join(", "), rotation: r.rotation, overlap: Math.round(100 * r.overlap) } };
    showAdditions();
    compute();
  } catch (err) {
    progress(null);
    M.add("message.pdfError", { text: errorText(err) }, "error", 5);
    refresh();
  } finally {
    button.disabled = false;
  }
};

// ---------------------------------------------------------------- navigation, help, about, theme, keyboard
function goTo(n, focus = true) {
  showStep(n, {
    focus,
    before: (next) => {
      // drawing tools belong to their step
      const stepOf = { crop: 3, area: 3, floor: 3, room: 4, guide: 5 };
      if (state.tool && stepOf[state.tool] !== next) V.setTool(null);
    },
  });
  V.drawOverlay();
  refresh();
}
document.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-goto]");
  if (!b || b.getAttribute("aria-disabled") === "true") return;
  if ($("#messages").contains(b)) showMessages(false);
  goTo(+b.dataset.goto);
});
$("#next").onclick = () => goTo(state.step + 1);
$("#back").onclick = () => goTo(state.step - 1);

function showMessages(on) {
  $("#messages").hidden = !on;
  $("#messagesButton").setAttribute("aria-expanded", String(on));
}
$("#messagesButton").onclick = () => showMessages($("#messages").hidden);
$("#messagesClose").onclick = () => { showMessages(false); $("#messagesButton").focus(); };

$("#toolDone").onclick = () => V.finish();
$("#toolCancel").onclick = () => { V.setTool(null); announce(t("tool.ended")); };
$("#zoomIn").onclick = () => V.zoom(0.7);
$("#zoomOut").onclick = () => V.zoom(1 / 0.7);
$("#zoomFit").onclick = () => V.fit();
V.setup({ done: toolDone, cutMoved: P.cutMoved, cutDragging: P.cutDragging });
R.setup();
P.setup();
Pr.setup({
  changed: () => { if (S()) { showSettings(); compute(); } else { showTitleBraille(); P.showBed(); } },
  reload: reloadModel,
  error: (text) => showError(text),
});

$("#helpButton").onclick = () => $("#help").showModal();
$("#aboutButton").onclick = async () => {
  $("#appVersion").textContent = APP_VERSION;
  const texts = globalThis.TFP_LICENSES || await loadLicenses();
  $("#licenseText").textContent = texts.license;
  $("#noticesText").textContent = texts.notices;
  $("#about").showModal();
};
/** License texts: embedded in the single-file build, otherwise read from the repository (development server). */
async function loadLicenses() {
  const read = async (path) => { try { const r = await fetch(path); if (r.ok) return await r.text(); } catch (e) { /* offline */ } return null; };
  const license = await read(new URL("../../LICENSE", import.meta.url));
  const notices = await read(new URL("../../THIRD_PARTY_NOTICES.md", import.meta.url));
  const missing = t("about.unavailable");
  return { license: license || missing, notices: notices || missing };
}

// light / dark / automatic (prefers-color-scheme); the choice is remembered in the browser
const THEMES = ["auto", "light", "dark"];
function readTheme() {
  try {
    const own = localStorage.getItem("tfp:theme");
    if (own) return own;
    const legacy = { hell: "light", dunkel: "dark", auto: "auto" }[localStorage.getItem("tastmodell-ui-thema")]; // lang-ok: legacy values
    if (legacy) localStorage.setItem("tfp:theme", legacy);
    return legacy || "auto";
  } catch (e) { return "auto"; }
}
let theme = readTheme();
function setTheme(value) {
  theme = THEMES.includes(value) ? value : "auto";
  if (theme === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  try { localStorage.setItem("tfp:theme", theme); } catch (e) { /* private mode */ }
  drawTheme();
}
function drawTheme() {
  const b = $("#themeButton");
  b.dataset.value = theme;
  // the accessible name starts with the visible text (WCAG 2.5.3)
  b.setAttribute("aria-label", t("theme.label", { short: t(`theme.${theme}.short`), theme: t(`theme.${theme}`) }));
  b.title = t("theme.title", { theme: t(`theme.${theme}`) });
  $("#themeText").textContent = t(`theme.${theme}.short`);
}
$("#themeButton").onclick = () => setTheme(THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]);

document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && state.tool) { V.setTool(null); announce(t("tool.ended")); }
  else if (ev.key === "Escape" && !$("#messages").hidden) showMessages(false);
  const inControl = ev.target.closest?.("input, select, button, textarea, summary");
  if (ev.key === "Enter" && !inControl && state.tool === "guide" && state.drawing.length >= 2) { ev.preventDefault(); V.finish(); }
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "s") { ev.preventDefault(); saveProject(); }
});

// ---------------------------------------------------------------- start
setTheme(theme);
setLanguage(detectLanguage(), { save: false });
Pr.initProfiles();
Pr.drawAll();
showStep(1);
refresh();
document.body.dataset.ready = "1"; // interface ready (the single-file build starts with a delay)
