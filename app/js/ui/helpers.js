// Small interface helpers: DOM access, escaping, file sizes, downloads, re-rendering without losing
// focus, Unicode braille, screen reader announcements.
import { unicode } from "../core/braille/index.js";
import { num } from "../i18n.js";

export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];

export function esc(s) {
  return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

/** Human-readable file size. */
export function fileSize(bytes) {
  if (bytes >= 1e6) return `${num(bytes / 1e6, 1)} MB`;
  if (bytes >= 1e3) return `${num(bytes / 1e3, 0)} kB`;
  return `${bytes} B`;
}

export function download(name, data, type = "application/octet-stream") {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * Replace the content of an element while keeping focus, cursor and unsaved input
 * (tables are re-rendered after every computation – keyboard users must not lose their place).
 * Rows carry data-key, fields data-field (or data-remove / data-export).
 */
export function replaceHtml(el, html) {
  const a = document.activeElement;
  const ident = (x) => x.dataset.field ?? x.dataset.remove ?? x.dataset.export ?? x.id;
  let memo = null;
  if (a && a !== document.body && el.contains(a)) {
    memo = { row: a.closest("[data-key]")?.dataset.key, field: ident(a), value: a.value, type: a.type };
    try { memo.sel = a.selectionStart; } catch (e) { /* number fields */ }
  }
  el.innerHTML = html;
  if (!memo) return;
  const row = memo.row != null ? el.querySelector(`[data-key="${CSS.escape(memo.row)}"]`) : el;
  const target = row && [...row.querySelectorAll("input, select, button, summary")].find((x) => ident(x) === memo.field);
  if (!target) { (row || el).querySelector("input, select, button")?.focus(); return; }
  if ((memo.type === "text" || memo.type === "number") && target.value !== memo.value) target.value = memo.value;
  target.focus({ preventScroll: true });
  try { if (memo.sel != null) target.setSelectionRange(memo.sel, memo.sel); } catch (e) { /* not possible */ }
}

/** Braille text as Unicode braille with the given table (visual check on screen); null = cannot be represented. */
export function brailleUnicode(text, table) {
  if (!text) return "";
  try { return unicode(text, table); } catch (e) { return null; }
}

/** Short announcement for screen readers (aria-live). */
let announceTimer = null;
export function announce(text) {
  const el = $("#announce");
  if (!el) return;
  el.textContent = "";
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => { el.textContent = text; }, 60);
}
