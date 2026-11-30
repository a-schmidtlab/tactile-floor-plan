// Messages of the app, grouped per wizard step. A message stores a language key and parameters, not a
// finished sentence, so that switching the language also translates the existing messages.
// Sources: "load" (notes about the file), "result" (core, replaced on every computation),
// "proposal" (plate proposal), "action" (operation, errors).  Kinds: info | warn | error.  step: 1–7 or 0.
import { $, esc } from "./helpers.js";
import { t, num } from "../i18n.js";

let list = [];

export function setSource(source, entries) {
  list = list.filter((m) => m.source !== source).concat(entries.map((m) => ({ kind: "info", step: 0, ...m, source })));
}

/** Add a message from a language key. */
export function add(key, params = {}, kind = "info", step = 0, source = "action") {
  list.push({ key, params, kind, step, source });
  // keep operation messages limited
  const ops = list.filter((m) => m.source === "action");
  if (ops.length > 12) list.splice(list.indexOf(ops[0]), 1);
}

export const clear = (source) => { list = source ? list.filter((m) => m.source !== source) : []; };
export const forStep = (step) => list.filter((m) => m.step === step);
export const all = () => list;
export const warningsIn = (step) => forStep(step).filter((m) => m.kind !== "info").length;

const KIND = { info: "info", warning: "warn", error: "error" };

/** Message entry from a structured core warning {code, severity, step, params}. */
export function fromWarning(w, extra = {}) {
  const scales = w.code === "scale.many_plates" ? [w.params.scale_for_4, w.params.scale_for_1].filter(Boolean) : [];
  return { key: `warning.${w.code}`, params: w.params, kind: KIND[w.severity] || "warn", step: w.step, scales, ...extra };
}

/** Display parameters: lists and tuples are formatted for the current language. */
export function displayParams(key, p = {}) {
  const q = { ...p };
  if (Array.isArray(p.tiles)) q.tiles = p.tiles.map((x) => `${x.name} (${num(x.area_m2, 2)} m²)`).join(", ");
  if (Array.isArray(p.ids)) q.ids = p.ids.join(", ") + (p.count > p.ids.length ? " …" : "");
  if (Array.isArray(p.size_mm)) q.size_mm = p.size_mm.map((v) => num(v, 0)).join(" × ");
  if (typeof p.pos === "number") q.pos = num(p.pos, 1);
  if (key.startsWith("warning.plate.cut") || key === "warning.plate.joint_through_tile") q.cut = t(p.axis === "y" ? "cut.horizontal" : "cut.vertical", { pos: q.pos });
  if (p.inner) q.text = render(p.inner);
  return q;
}

export const render = (m) => t(m.key, displayParams(m.key, m.params));

const ICON = { info: "i", warn: "!", error: "×" };
const STEP_IDS = ["load", "storey", "align", "rooms", "guide", "plates", "export"];

function entry(m, withStep) {
  // scale suggestions as buttons
  const buttons = (m.scales || []).map((v) => `<button type="button" class="small-button" data-scale="${v}">${esc(t("messages.applyScale", { scale: v }))}</button>`).join("");
  const place = withStep && m.step ? `<button type="button" class="link" data-goto="${m.step}">${esc(t("messages.stepLink", { n: m.step, name: t(`step.${STEP_IDS[m.step - 1]}.short`) }))}</button> ` : "";
  return `<li class="message ${m.kind}"><span class="message-icon" aria-hidden="true">${ICON[m.kind]}</span>
    <span class="message-text"><span class="sr-only">${esc(t(`messages.kind.${m.kind}`))}: </span>${place}${esc(render(m))}${buttons ? `<span class="message-actions">${buttons}</span>` : ""}</span></li>`;
}

/** Draw the messages of the current step in the panel and the full list below the preview. */
export function draw(step) {
  const own = forStep(step).sort((a, b) => rank(a) - rank(b));
  const box = $("#stepMessages");
  box.hidden = !own.length;
  // notes about single plates are collapsed from 4 on (large models have dozens), so that the controls stay visible
  const plates = own.filter((m) => m.group === "plate"), rest = own.filter((m) => m.group !== "plate");
  const ul = (ms) => `<ul class="message-list">${ms.map((m) => entry(m, false)).join("")}</ul>`;
  box.innerHTML = !own.length ? "" : plates.length > 3
    ? `${rest.length ? ul(rest) : ""}<details class="messages-group"><summary>${esc(t("messages.plateNotes", { count: plates.length }))}</summary>${ul(plates)}</details>`
    : ul(own);
  const shown = list.filter((m) => m.step !== 0 || m.kind !== "info");
  const n = list.filter((m) => m.kind !== "info").length;
  $("#messagesCount").textContent = n ? String(n) : "";
  $("#messagesCount").hidden = !n;
  $("#messagesButton").classList.toggle("has-warning", n > 0);
  // accessible name = visible text ("Messages 3") + hidden hint (WCAG 2.5.3)
  $("#messagesHint").textContent = ` ${n ? t("messages.showAllCount", { count: n }) : t("messages.showAll")}`;
  $("#messageList").innerHTML = shown.length
    ? shown.sort((a, b) => a.step - b.step || rank(a) - rank(b)).map((m) => entry(m, true)).join("")
    : `<li class="message info"><span class="message-text">${esc(t("messages.none"))}</span></li>`;
}
const rank = (m) => ({ error: 0, warn: 1, info: 2 })[m.kind];
