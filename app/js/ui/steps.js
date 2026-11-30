// Wizard: stepper with a status per step, switching the step panels, back/next.
import { $, $$, esc, announce } from "./helpers.js";
import { state, S, STEPS, visited, fitsWhole } from "./state.js";
import * as M from "./messages.js";
import { t } from "../i18n.js";

const name = (n) => t(`step.${STEPS[n - 1].id}.name`);
const short = (n) => t(`step.${STEPS[n - 1].id}.short`);

/** Status of a step: {kind: done | warning | open | locked, text}. */
export function status(n) {
  const loaded = !!state.modelInfo;
  if (n > 1 && !loaded) return { kind: "locked", text: "" };
  const s = S();
  const w = M.warningsIn(n);
  const warn = (text) => ({ kind: "warning", text });
  const notes = (count) => warn(t("status.notes", { count }));
  switch (n) {
    case 1:
      if (!loaded) return { kind: "open", text: t("status.chooseIfc") };
      return state.loadWarnings.length ? notes(state.loadWarnings.length) : { kind: "done", text: t("status.loaded") };
    case 2:
      if (!state.result) return { kind: "open", text: t("status.choose") };
      return state.result.withoutSpaces ? warn(t("status.roomsMissing")) : { kind: "done", text: t("status.chosen") };
    case 5:
      if (w) return notes(w);
      if (s?.extras.guidePaths.length) return { kind: "done", text: t("status.guidePaths", { count: s.extras.guidePaths.length }) };
      return visited().has(5) ? { kind: "done", text: t("status.noneOptional") } : { kind: "open", text: t("status.optional") };
    case 6: {
      const plates = state.result?.plates || [];
      if (state.result && !s.cuts.length && !fitsWhole()) return warn(t("status.splitNeeded"));
      if (plates.some((p) => !p.fits)) return warn(t("status.plateTooLarge"));
      if (w) return notes(w);
      if (s.cuts.length) return { kind: "done", text: t("status.plates", { count: plates.length }) };
      return visited().has(6) ? { kind: "done", text: t("status.onePlate") } : { kind: "open", text: t("status.check") };
    }
    case 7:
      return state.exported[state.storeyId] ? { kind: "done", text: t("status.exported") } : { kind: "open", text: t("status.download") };
    default:
      if (w) return notes(w);
      return visited().has(n) ? { kind: "done", text: t("status.checked") } : { kind: "open", text: t("status.check") };
  }
}

const MARK = { done: "✓", warning: "!" };

export function drawStepper() {
  $("#stepList").innerHTML = STEPS.map((step, i) => {
    const n = i + 1, st = status(n), active = n === state.step;
    // accessible name = hidden prefix + visible text + hidden suffix, so that it contains the visible label (WCAG 2.5.3)
    const suffix = st.kind === "warning" ? t("stepper.warningSuffix") : st.kind === "locked" ? t("stepper.lockedSuffix") : "";
    return `<li class="step-item ${st.kind}${active ? " active" : ""}">
      <button type="button" data-goto="${n}" ${active ? 'aria-current="step"' : ""} ${st.kind === "locked" ? 'aria-disabled="true"' : ""}>
        <span class="sr-only">${esc(t("stepper.prefix", { n, total: STEPS.length }))} </span>
        <span class="step-mark" aria-hidden="true">${MARK[st.kind] || n}</span>
        <span class="label"><span class="step-name">${esc(short(n))}</span><span class="state"><span class="sr-only">, </span>${esc(st.text)}</span></span>${suffix ? `<span class="sr-only">, ${esc(suffix)}</span>` : ""}
      </button></li>`;
  }).join("");
  drawFooter();
}

/** Back/next matching the current step. */
function drawFooter() {
  const n = state.step;
  const back = $("#back"), next = $("#next");
  back.disabled = n === 1;
  back.querySelector(".footer-target").textContent = n > 1 ? `: ${short(n - 1)}` : "";
  next.hidden = n === STEPS.length;
  next.disabled = n === 1 && !state.modelInfo;
  next.querySelector(".footer-target").textContent = n < STEPS.length ? `: ${short(n + 1)}` : "";
}

/** Switch to step n. focus: focus the panel heading (keyboard and screen reader users). */
export function showStep(n, { focus = false, before = null } = {}) {
  n = Math.max(1, Math.min(STEPS.length, n));
  if (n > 1 && !state.modelInfo) return;
  if (before) before(n);
  state.step = n;
  if (state.modelInfo) visited(n);
  for (const s of $$(".step[data-step]")) s.hidden = +s.dataset.step !== n;
  drawHeading();
  document.body.dataset.step = STEPS[n - 1].id;
  // messages of the step directly below the introduction
  $(`.step[data-step="${n}"]`).querySelector(".intro")?.after($("#stepMessages"));
  drawFooter();
  $("#panelContent").scrollTop = 0;
  if (focus) {
    $("#panelTitle").focus();
    announce(t("stepper.announce", { n, total: STEPS.length, name: name(n) }));
  }
}

/** Heading of the panel (also after a language switch). */
export function drawHeading() {
  const n = state.step;
  $("#stepNr").textContent = t(STEPS[n - 1].optional ? "stepper.numberOptional" : "stepper.number", { n, total: STEPS.length });
  $("#panelTitle").textContent = name(n);
}
