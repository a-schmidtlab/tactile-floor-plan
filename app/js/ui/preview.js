// Preview: SVG of the worker result with zoom and pan (mouse, wheel, keyboard), overlay of the
// additions, drawing tools (plan metres) with mouse or keyboard crosshair, draggable cuts (step 6).
import { $, $$, announce, esc } from "./helpers.js";
import { state, S } from "./state.js";
import { t, num } from "../i18n.js";

const canvas = () => $("#canvas");
const svgEl = () => $("#canvas svg");
let callbacks = { done: () => {}, cutMoved: () => {}, cutDragging: () => {} };

const RECT_TOOLS = new Set(["room", "crop", "area", "floor"]);

/** Insert the SVG of the result (the view is kept, except after "fit"). */
export function showSvg(m) {
  const z = canvas();
  z.innerHTML = m.svg;
  const svg = z.querySelector("svg");
  svg.removeAttribute("width");
  svg.removeAttribute("height");
  svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
  svg.setAttribute("role", "img");
  labelSvg(m);
  if (state.view) svg.setAttribute("viewBox", state.view.join(" "));
  else state.view = svg.getAttribute("viewBox").split(" ").map(Number);
  const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
  g.id = "overlay";
  svg.appendChild(g);
  drawOverlay();
}

export function labelSvg(m = state.result) {
  const svg = svgEl();
  if (!svg || !m) return;
  svg.setAttribute("aria-label", t(m.plates.length ? "preview.svgLabelPlates" : "preview.svgLabel",
    { w: num(m.plate[0], 0), h: num(m.plate[1], 0), tiles: m.tiles, plates: m.plates.length }));
}

function setView(vb) {
  state.view = vb;
  svgEl()?.setAttribute("viewBox", vb.join(" "));
}
export function zoom(f, cx, cy) {
  if (!state.view) return;
  const [x, y, w, h] = state.view;
  cx ??= x + w / 2; cy ??= y + h / 2;
  setView([cx - (cx - x) * f, cy - (cy - y) * f, w * f, h * f]);
}
export function fit() {
  state.view = null;
  if (state.result) showSvg(state.result);
}
function pan(fx, fy) {
  if (!state.view) return;
  const [x, y, w, h] = state.view;
  setView([x + fx * w, y + fy * h, w, h]);
}
function svgPoint(ev) {
  const svg = svgEl();
  const p = svg.createSVGPoint();
  p.x = ev.clientX; p.y = ev.clientY;
  return p.matrixTransform(svg.getScreenCTM().inverse());
}

// model mm (SVG: y mirrored) <-> plan metres: x_mm = k*x + dx
function toPlan(p) {
  const { k, dx, dy } = state.result.mapping;
  const H = state.result.plate[1];
  return [+((p.x - dx) / k).toFixed(3), +((H - p.y - dy) / k).toFixed(3)];
}
function toSvg([x, y]) {
  const { k, dx, dy } = state.result.mapping;
  const H = state.result.plate[1];
  return [k * x + dx, H - (k * y + dy)];
}

export function setTool(tool) {
  state.tool = tool;
  state.drawing = [];
  state.cursor = null;
  for (const b of $$("[data-tool]")) {
    const on = b.dataset.tool === tool;
    b.classList.toggle("active", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  }
  canvas().classList.toggle("drawing", !!tool);
  $("#toolHint").hidden = !tool;
  $("#toolDone").hidden = tool !== "guide";
  $("#toolDone").disabled = true;
  $("#pointInput").value = "";
  drawToolText();
  if (tool) announce(`${t(`tool.${tool}.hint`)} ${t("tool.keyboardHint")}`);
  drawOverlay();
}

export function drawToolText() {
  if (!state.tool) { $("#toolText").textContent = ""; return; }
  const c = state.cursor ? ` · ${t("tool.cursorAt", { x: num(state.cursor[0], 2), y: num(state.cursor[1], 2) })}` : "";
  $("#toolText").textContent = t(`tool.${state.tool}.hint`) + c;
}

/** Overlay: helper areas, additions, current drawing, keyboard crosshair, cut lines. */
export function drawOverlay(mouse) {
  const g = $("#overlay");
  const s = S();
  if (!g || !state.result || !s) return;
  const pathOf = (json) => json.map((p) => "M" + p.a.map(toSvg).map((q) => q.map((v) => v.toFixed(2)).join(",")).join("L") + "Z").join("");
  let out = "";
  if ($("#layerAids").checked) {
    out += `<path class="aid-area" d="${state.result.aids.area}"/>`;
    if (state.result.aids.raisedZone) out += `<path class="aid-raised" d="${state.result.aids.raisedZone}"><title>${esc(t("preview.raisedZone"))}</title></path>`;
  }
  for (const l of s.extras.guidePaths) if (l.line) out += `<polyline class="overlay-guide" fill="none" stroke-width="${(l.width_m * state.result.mapping.k).toFixed(2)}" stroke-opacity=".35" points="${l.line.map(toSvg).map((q) => q.join(",")).join(" ")}"/>`;
  for (const a of s.extras.derived) out += `<path class="overlay-room" d="${pathOf(a.area)}"/>`;
  if (s.extras.crop) out += `<path class="overlay-crop" d="${pathOf(s.extras.crop)}"/>`;
  for (const b of s.section.added_areas) out += `<path class="overlay-area" d="${pathOf(b)}"/>`;
  for (const b of s.section.floor_levels) out += `<path class="overlay-crop" d="${pathOf(b.area)}"><title>${esc(t("preview.floorLevel", { m: num(b.floor_rel_m, 2) }))}</title></path>`;
  if (state.step === 6) out += cutLines(s);
  if (state.tool) {
    const live = mouse ? [[mouse.x, mouse.y]] : state.cursor ? [toSvg(state.cursor)] : [];
    const pts = [...state.drawing.map(toSvg), ...live];
    if (state.tool === "guide" && pts.length) out += `<polyline class="overlay-draw" points="${pts.map((q) => q.join(",")).join(" ")}"/>`;
    else if (pts.length === 2) {
      const [[x0, y0], [x1, y1]] = pts;
      out += `<rect class="overlay-draw" x="${Math.min(x0, x1)}" y="${Math.min(y0, y1)}" width="${Math.abs(x1 - x0)}" height="${Math.abs(y1 - y0)}"/>`;
    }
    for (const p of state.drawing.map(toSvg)) out += `<circle class="overlay-point" cx="${p[0]}" cy="${p[1]}" r="1"/>`;
    if (state.cursor) {
      const [cx, cy] = toSvg(state.cursor), r = (state.view?.[2] || 100) * 0.03;
      out += `<g class="overlay-cursor"><line x1="${cx - r}" y1="${cy}" x2="${cx + r}" y2="${cy}"/><line x1="${cx}" y1="${cy - r}" x2="${cx}" y2="${cy + r}"/><circle cx="${cx}" cy="${cy}" r="${r / 3}"/></g>`;
    }
  }
  g.innerHTML = out;
}

/** Plate cuts as draggable lines (x: vertical, y: horizontal; y mirrored in the SVG). */
function cutLines(s) {
  const [W, H] = state.result.plate;
  const r = 6;
  return s.cuts.map((c, i) => {
    const vertical = c.axis !== "y";
    const [x1, y1, x2, y2] = vertical ? [c.pos, -r, c.pos, H + r] : [-r, H - c.pos, W + r, H - c.pos];
    const [lx, ly] = vertical ? [c.pos, -r - 1.5] : [-r - 1.5, H - c.pos];
    return `<g class="cut-line ${vertical ? "vertical" : "horizontal"}${dragging?.i === i ? " dragging" : ""}" data-cut="${i}">
      <line class="cut-stroke" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>
      <line class="cut-handle" data-cut="${i}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><title>${esc(t("preview.cutHandle", { n: i + 1 }))}</title></line>
      <text class="cut-label" x="${lx}" y="${ly}" text-anchor="${vertical ? "middle" : "end"}" dominant-baseline="${vertical ? "auto" : "middle"}">S${i + 1}</text></g>`;
  }).join("");
}

// ---------------------------------------------------------------- keyboard drawing
function cursorStep(big) {
  const w = state.view?.[2] || 100; // model mm visible
  return ((big ? 0.1 : 0.02) * w) / state.result.mapping.k;
}
function ensureCursor() {
  if (state.cursor) return;
  const [x, y, w, h] = state.view;
  state.cursor = toPlan({ x: x + w / 2, y: y + h / 2 });
}
let announceTimer = null;
function announceCursor() {
  drawToolText();
  clearTimeout(announceTimer);
  const [x, y] = state.cursor; // the tool may end before the delayed announcement
  announceTimer = setTimeout(() => announce(t("tool.cursorAt", { x: num(x, 2), y: num(y, 2) })), 250);
}

/** Add a point (plan metres) to the current drawing; finishes rectangles after two points. */
export function addPoint(p) {
  if (!state.tool) return;
  const last = state.drawing[state.drawing.length - 1];
  // guide path: a point on the previous point finishes the line
  if (state.tool === "guide" && last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.01) {
    if (state.drawing.length >= 2) finish();
    return;
  }
  state.drawing.push([+p[0].toFixed(3), +p[1].toFixed(3)]);
  announce(t("tool.pointSet", { n: state.drawing.length, x: num(p[0], 2), y: num(p[1], 2) }));
  if (RECT_TOOLS.has(state.tool) && state.drawing.length === 2) finish();
  else {
    $("#toolDone").disabled = state.drawing.length < 2;
    drawOverlay();
  }
}

/** Parse "x, y" / "x; y" / "x y" (decimal comma allowed with ";"). */
export function parsePoint(text) {
  const s = String(text).trim();
  const parts = s.includes(";") ? s.split(";").map((v) => v.replace(",", ".")) : s.split(/[\s,]+/);
  const nums = parts.map((v) => v.trim()).filter(Boolean).map(Number);
  return nums.length === 2 && nums.every(Number.isFinite) ? nums : null;
}

function keyboardDrawing(ev) {
  const k = ev.key;
  const step = cursorStep(ev.shiftKey);
  const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
  if (moves[k]) {
    ensureCursor();
    state.cursor = [state.cursor[0] + moves[k][0], state.cursor[1] + moves[k][1]];
    drawOverlay();
    announceCursor();
    return true;
  }
  if (k === "Enter" || k === " ") {
    ensureCursor();
    addPoint(state.cursor);
    return true;
  }
  if (k === "Backspace" && state.drawing.length) {
    state.drawing.pop();
    $("#toolDone").disabled = state.drawing.length < 2;
    announce(t("tool.pointRemoved", { n: state.drawing.length }));
    drawOverlay();
    return true;
  }
  return false;
}

// ---------------------------------------------------------------- events
let dragging = null;        // pan {x, y, vb} or drag a cut {i, ...}
export function setup(cb) {
  callbacks = { ...callbacks, ...cb };
  const c = canvas();
  c.addEventListener("wheel", (ev) => {
    if (!svgEl()) return;
    ev.preventDefault();
    const p = svgPoint(ev);
    zoom(ev.deltaY > 0 ? 1.15 : 1 / 1.15, p.x, p.y);
  }, { passive: false });
  c.addEventListener("pointerdown", (ev) => {
    if (!svgEl() || ev.button > 0) return;
    const handle = ev.target.closest?.(".cut-handle");
    if (handle && !state.tool) {
      const i = +handle.dataset.cut;
      dragging = { i, start: S().cuts[i].pos, moved: false };
      c.setPointerCapture(ev.pointerId);
      ev.preventDefault();
      return;
    }
    if (state.tool) return;
    dragging = { x: ev.clientX, y: ev.clientY, vb: [...state.view] };
    c.classList.add("panning");
    c.setPointerCapture(ev.pointerId);
  });
  c.addEventListener("pointermove", (ev) => {
    if (dragging && dragging.i != null) {
      const p = svgPoint(ev), cut = S().cuts[dragging.i];
      if (!cut) return;
      const [W, H] = state.result.plate;
      const v = cut.axis === "y" ? H - p.y : p.x;
      cut.pos = +(Math.round(Math.max(1, Math.min((cut.axis === "y" ? H : W) - 1, v)) * 2) / 2).toFixed(1);
      dragging.moved = true;
      drawOverlay();
      callbacks.cutDragging(dragging.i, cut.pos);
    } else if (dragging) {
      const s = state.view[2] / c.clientWidth;
      setView([dragging.vb[0] - (ev.clientX - dragging.x) * s, dragging.vb[1] - (ev.clientY - dragging.y) * s, dragging.vb[2], dragging.vb[3]]);
    } else if (state.tool && state.drawing.length) drawOverlay(svgPoint(ev));
  });
  const end = () => {
    if (dragging && dragging.i != null && dragging.moved) {
      const i = dragging.i;
      dragging = null;
      callbacks.cutMoved(i);
    } else dragging = null;
    c.classList.remove("panning");
  };
  c.addEventListener("pointerup", end);
  c.addEventListener("pointercancel", end);
  c.addEventListener("click", (ev) => {
    if (!state.tool || !state.result || !svgEl()) return;
    state.cursor = null;
    addPoint(toPlan(svgPoint(ev)));
  });
  c.addEventListener("dblclick", (ev) => { if (state.tool === "guide") { ev.preventDefault(); finish(); } });
  // keyboard: + / − zoom, 0 fit, arrows pan – or move the crosshair while a drawing tool is active
  c.addEventListener("keydown", (ev) => {
    if (!svgEl() || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (state.tool && keyboardDrawing(ev)) { ev.preventDefault(); ev.stopPropagation(); return; }
    const k = ev.key;
    const step = ev.shiftKey ? 0.25 : 0.08;
    const action = { "+": () => zoom(0.7), "=": () => zoom(0.7), "-": () => zoom(1 / 0.7), "0": fit,
      ArrowLeft: () => pan(-step, 0), ArrowRight: () => pan(step, 0),
      ArrowUp: () => pan(0, -step), ArrowDown: () => pan(0, step) }[k];
    if (action) { ev.preventDefault(); action(); }
  });
  // points typed as numbers
  $("#pointForm").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const p = parsePoint($("#pointInput").value);
    if (!p) { announce(t("tool.pointInvalid")); $("#pointInput").setAttribute("aria-invalid", "true"); return; }
    $("#pointInput").removeAttribute("aria-invalid");
    $("#pointInput").value = "";
    addPoint(p);
  });
}

/** Finish the drawing of the active tool. */
export function finish() {
  const tool = state.tool, pts = state.drawing;
  // a double click produces two equal points at the end
  const clean = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.05);
  setTool(null);
  callbacks.done(tool, clean);
}
