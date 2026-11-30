// Step 6: print plates – print bed, proposal, editing cuts (x vertical / y horizontal), puzzle joints,
// plate list with status (fits / notes / too large).
import { $, esc, replaceHtml, announce } from "./helpers.js";
import { state, S, actions, fitsWhole, current, activeProfile } from "./state.js";
import { drawOverlay } from "./preview.js";
import { PRINTERS, printer } from "../core/profiles.js";
import * as M from "./messages.js";
import { t, num } from "../i18n.js";

const DIRS = { x: ["right", "left"], y: ["up", "down"] };
const CUSTOM_KEY = "tfp:customPrinter";

/** Printer presets from app/profiles/printers.json, grouped by vendor, plus "custom". */
export function fillBedPresets() {
  const value = $("#bedPreset").value;
  const vendors = [...new Set(PRINTERS.map((p) => p.vendor))];
  $("#bedPreset").innerHTML = vendors.map((v) => `<optgroup label="${esc(v)}">${PRINTERS.filter((p) => p.vendor === v)
    .map((p) => `<option value="${esc(p.id)}">${esc(`${p.vendor} ${p.model}`)} (${p.bed_mm[0]} × ${p.bed_mm[1]})</option>`).join("")}</optgroup>`).join("") +
    `<option value="custom">${esc(t("plates.customBed"))}</option>`;
  $("#bedPreset").value = value;
}

/** Printer of the storey: its own choice, otherwise the profile's printer. */
export function printerOf() {
  const id = S()?.settings.printer ?? activeProfile().printer;
  if (!id || typeof id === "object" || id === "custom") return null;
  try { return printer(id); } catch (e) { return null; }
}

export function showBed() {
  const { bed_mm: [w, h], bed_margin_mm: margin } = current().tiling;
  $("#bedW").value = w;
  $("#bedH").value = h;
  $("#bedMargin").value = margin;
  const p = printerOf();
  $("#bedPreset").value = p && p.bed_mm[0] === w && p.bed_mm[1] === h ? p.id : "custom";
  const mm = p ? p.multi_material : "unknown";
  $("#printerNote").textContent = p ? t(`plates.multi.${mm}`) : "";
  $("#singleMaterialNote").hidden = mm === "built-in";
}

function readCustom() {
  try { return JSON.parse(localStorage.getItem(CUSTOM_KEY)) || null; } catch (e) { return null; }
}

/** Cut list: grouped by axis (columns / rows), sorted by position, one row per cut. */
export function showCuts() {
  const s = S();
  $("#cutsEmpty").hidden = !!s.cuts.length;
  const group = (axis) => {
    const list = s.cuts.map((c, i) => ({ c, i })).filter(({ c }) => (c.axis === "y") === (axis === "y")).sort((a, b) => a.c.pos - b.c.pos);
    if (!list.length) return "";
    const title = t(axis === "y" ? "plates.groupY" : "plates.groupX", { count: list.length, parts: list.length + 1 });
    return `<div class="cut-group"><h3 class="small-title"><span class="cut-icon ${axis === "y" ? "horizontal" : "vertical"}" aria-hidden="true"></span>${esc(title)}</h3>
      <div class="cut-columns" aria-hidden="true"><span></span><span>${esc(t("plates.colPosition"))}</span><span>${esc(t("plates.colJoints"))}</span><span>${esc(t("plates.colAxis"))}</span><span></span></div>
      <ul class="cut-list">${list.map(({ c, i }) => cutRow(c, i)).join("")}</ul></div>`;
  };
  replaceHtml($("#cutList"), group("x") + group("y"));
}

function cutRow(c, i) {
  const dirs = DIRS[c.axis] || DIRS.x;
  const dir = c.joints[0]?.dir;
  const name = t("plates.cutName", { n: i + 1 });
  const joints = c.joints.length ? t("plates.joints", { count: c.joints.length, dir: t(`dir.${dir}`) }) : t("plates.noJoints");
  return `<li class="cut-row${c.joints.length ? "" : " no-joints"}" data-key="${i}" data-i="${i}">
    <strong class="cut-nr" title="${esc(name)}">S${i + 1}</strong>
    <span class="unit-field"><input type="number" data-field="pos" step="0.5" min="1" value="${c.pos}" inputmode="decimal" aria-label="${esc(t("plates.posLabel", { name }))}"><span>mm</span></span>
    <select data-field="dir" aria-label="${esc(t("plates.dirLabel", { name }))}" title="${esc(joints)}">${dirs.map((x) => `<option value="${x}" ${dir === x ? "selected" : ""}>${esc(t(`dir.${x}`))}</option>`).join("")}</select>
    <select data-field="axis" aria-label="${esc(t("plates.axisLabel", { name }))}"><option value="x" ${c.axis === "x" ? "selected" : ""}>${esc(t("plates.vertical"))}</option><option value="y" ${c.axis === "y" ? "selected" : ""}>${esc(t("plates.horizontal"))}</option></select>
    <button type="button" class="icon-button" data-field="remove" aria-label="${esc(t("plates.removeLabel", { name }))}" title="${esc(t("plates.remove"))}">✕</button>
    <span class="small joint-info${c.joints.length ? " sr-only" : " warn-text"}">${esc(joints)}</span>
  </li>`;
}

export function showPlates(plates) {
  showCuts();
  const s = S(), m = state.result;
  const nx = s.cuts.filter((c) => c.axis !== "y").length + 1, ny = s.cuts.filter((c) => c.axis === "y").length + 1;
  const { bed_mm: [bw, bh], bed_margin_mm: bm } = current().tiling;
  let info = "";
  if (m) {
    info = `<p><b>${esc(t("plates.model", { w: num(m.plate[0], 0), h: num(m.plate[1], 0) }))}</b> · ${esc(t("plates.usableBed", { w: num(bw - 2 * bm, 0), h: num(bh - 2 * bm, 0) }))}</p>` +
      (s.cuts.length ? `<p>${esc(t("plates.grid", { cols: nx, rows: ny, count: plates.length }))}</p>`
        : fitsWhole() ? `<p class="ok-text">✓ ${esc(t("plates.fitsWhole"))}</p>` : `<p class="warn-text">! ${esc(t("plates.tooLargeSplit"))}</p>`);
  }
  $("#plateInfo").innerHTML = info;
  const clean = plates.filter((p) => p.fits && !p.warnings.length).length;
  $("#plateSummary").textContent = plates.length ? t("plates.summary", { n: clean, total: plates.length }) : "";
  replaceHtml($("#plateList"), plates.map((p, i) => {
    const kind = !p.fits ? "bad" : p.warnings.length ? "warn" : "good";
    const text = !p.fits ? t("plates.stateTooLarge") : p.warnings.length ? t("plates.stateNotes", { count: p.warnings.length }) : t("plates.stateFits");
    const details = [`${num(p.size[0], 1)} × ${num(p.size[1], 1)} mm`, t("plates.tiles", { count: p.tiles })];
    if (p.chamfer) details.push(t("plates.withChamfer"));
    return `<li class="plate ${kind}" data-key="p${i}">
      <span class="status-light" aria-hidden="true">${{ good: "✓", warn: "!", bad: "✗" }[kind]}</span>
      <div class="plate-text"><div><strong>${esc(t("plates.plateName", { nr: i + 1 }))}</strong> <span class="plate-state">${esc(text)}</span></div>
        <div class="small">${esc(details.join(" · "))}</div>
        ${p.warnings.length ? `<details><summary>${esc(t("plates.showNotes"))}</summary><ul>${p.warnings.map((w) => `<li>${esc(M.render(M.fromWarning(w)))}</li>`).join("")}</ul></details>` : ""}</div>
      <button type="button" class="small-button" data-export="3mf" data-plate="${i}" aria-label="${esc(t("plates.download3mf", { nr: i + 1 }))}">3MF</button>
    </li>`;
  }).join(""));
}

// position input is sent to the worker with a delay (arrow keys in a number field fire many events)
let posTimer = null;
function requestJoints(i, dir) {
  const c = S().cuts[i];
  if (!c) return;
  const ok = DIRS[c.axis] || DIRS.x;
  actions.send({ type: "joints", index: i, axis: c.axis, pos: c.pos, dir: ok.includes(dir) ? dir : ok[0] });
}
/** After dragging in the preview: place joints again (then the worker computes). */
export function cutMoved(i) {
  const c = S().cuts[i];
  if (!c) return;
  requestJoints(i, c.joints[0]?.dir);
  showCuts();
  announce(t("plates.cutMoved", { n: i + 1, pos: num(c.pos, 1) }));
}
export function cutDragging(i, pos) {
  const field = $(`#cutList [data-i="${i}"] [data-field="pos"]`);
  if (field) field.value = pos;
}

export function addCut(axis) {
  const [W, H] = state.result?.plate || [300, 300];
  const pos = +((axis === "y" ? H : W) / 2).toFixed(1);
  S().cuts.push({ axis, pos, joints: [] });
  const i = S().cuts.length - 1;
  showCuts();
  drawOverlay();
  requestJoints(i, DIRS[axis][0]);
  announce(t("plates.cutAdded", { n: i + 1, axis: t(axis === "y" ? "plates.horizontal" : "plates.vertical"), pos: num(pos, 1) }));
  $(`#cutList [data-i="${i}"] [data-field="pos"]`)?.focus();
}

export function setup() {
  $("#cutList").addEventListener("change", (ev) => {
    const li = ev.target.closest("li");
    const f = ev.target.dataset.field;
    if (!li || !f || f === "pos") return;
    const i = +li.dataset.i, c = S().cuts[i];
    if (f === "axis") {
      c.axis = ev.target.value;
      const [W, H] = state.result?.plate || [300, 300];
      const L = c.axis === "y" ? H : W;
      if (c.pos >= L) c.pos = +(L / 2).toFixed(1);
    }
    requestJoints(i, li.querySelector('[data-field="dir"]').value);
    showCuts();
    drawOverlay();
  });
  $("#cutList").addEventListener("input", (ev) => {
    if (ev.target.dataset.field !== "pos") return;
    const i = +ev.target.closest("li").dataset.i, c = S().cuts[i];
    const v = +ev.target.value;
    if (!isFinite(v) || v <= 0) return;
    c.pos = v;
    drawOverlay();
    clearTimeout(posTimer);
    posTimer = setTimeout(() => requestJoints(i, ev.target.closest("li")?.querySelector('[data-field="dir"]').value), 600);
  });
  $("#cutList").addEventListener("click", (ev) => {
    if (ev.target.dataset.field !== "remove") return;
    const i = +ev.target.closest("li").dataset.i;
    S().cuts.splice(i, 1);
    showCuts();
    drawOverlay();
    actions.compute();
    announce(t("plates.cutRemoved", { n: i + 1 }));
  });
  $("#bedPreset").addEventListener("change", (ev) => {
    const id = ev.target.value;
    if (id === "custom") {
      const c = readCustom();
      S().settings.printer = "custom";
      if (c) S().settings.tiling = { bed_mm: [...c.bed_mm], bed_margin_mm: c.bed_margin_mm };
    } else {
      const p = printer(id);
      S().settings.printer = id;
      S().settings.tiling = { bed_mm: [...p.bed_mm], bed_margin_mm: p.usable_margin_mm };
    }
    S().cuts = [];
    showBed();
    showCuts();
    actions.compute();
  });
  // own values: custom printer, remembered in this browser
  for (const id of ["#bedW", "#bedH", "#bedMargin"]) $(id).addEventListener("change", () => {
    const bed = { bed_mm: [+$("#bedW").value, +$("#bedH").value], bed_margin_mm: +$("#bedMargin").value || 0 };
    if (!(bed.bed_mm[0] > 0 && bed.bed_mm[1] > 0)) return;
    S().settings.printer = "custom";
    S().settings.tiling = bed;
    try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(bed)); } catch (e) { /* private mode */ }
    showBed();
    actions.compute();
  });
}
