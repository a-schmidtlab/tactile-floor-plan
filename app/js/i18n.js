// Interface languages: string catalogues, placeholders, plural forms, number formatting,
// language detection and switching. English is the default and the fallback for missing keys.
//
//   t("rooms.count", {tiles: 3, rooms: 4})           "{tiles} tiles from {rooms} rooms"
//   plural keys: "key.one" / "key.other" (Intl.PluralRules), chosen by params.count
//   static HTML: data-i18n="key" (text), data-i18n-html="key" (trusted catalogue HTML),
//                data-i18n-attr="aria-label:key;title:key2"
//
// To add a language: add app/i18n/<code>.json and an entry in LANGUAGES (see docs/translating.md).

import en from "../i18n/en.json" with { type: "json" };
import de from "../i18n/de.json" with { type: "json" };

export const LANGUAGES = {
  en: { name: "English", catalogue: en, locale: "en-GB" },
  de: { name: "Deutsch", catalogue: de, locale: "de-DE" },
};
export const DEFAULT_LANGUAGE = "en";
const STORAGE_KEY = "tfp:lang";

let current = DEFAULT_LANGUAGE;
const listeners = new Set();

/** Language from saved choice, then the browser's preferred languages, then English. */
export function detectLanguage(preferred = globalThis.navigator?.languages ?? [], saved = readSaved()) {
  if (saved && LANGUAGES[saved]) return saved;
  for (const tag of preferred) {
    const code = String(tag).toLowerCase().split("-")[0];
    if (LANGUAGES[code]) return code;
  }
  return DEFAULT_LANGUAGE;
}

function readSaved() {
  try { return globalThis.localStorage?.getItem(STORAGE_KEY) ?? null; } catch (e) { return null; }
}

export const language = () => current;
export const locale = () => LANGUAGES[current].locale;

/** Switch language, remember it and re-render static texts; listeners re-render dynamic parts. */
export function setLanguage(code, { save = true, root = globalThis.document } = {}) {
  if (!LANGUAGES[code]) code = DEFAULT_LANGUAGE;
  current = code;
  if (save) { try { globalThis.localStorage?.setItem(STORAGE_KEY, code); } catch (e) { /* private mode */ } }
  if (root?.documentElement) root.documentElement.lang = code;
  if (root) translateDom(root);
  for (const f of listeners) f(code);
}
export const onLanguageChange = (f) => listeners.add(f);

function lookup(key, code) {
  const cat = LANGUAGES[code]?.catalogue;
  return cat && Object.prototype.hasOwnProperty.call(cat, key) ? cat[key] : undefined;
}

/** Raw catalogue entry: current language, else English, else undefined. */
export function has(key) {
  return lookup(key, current) !== undefined || lookup(key, DEFAULT_LANGUAGE) !== undefined;
}

/** Catalogue text without placeholder substitution (templates sent to the worker). */
export function raw(key) {
  return lookup(key, current) ?? lookup(key, DEFAULT_LANGUAGE) ?? key;
}

/** Translate a key with {placeholders}. Numbers are formatted for the current locale. */
export function t(key, params = {}) {
  let k = key;
  if (typeof params.count === "number") {
    const form = new Intl.PluralRules(locale()).select(params.count);
    if (lookup(`${key}.${form}`, current) !== undefined || lookup(`${key}.${form}`, DEFAULT_LANGUAGE) !== undefined) k = `${key}.${form}`;
    else if (lookup(`${key}.other`, current) !== undefined || lookup(`${key}.other`, DEFAULT_LANGUAGE) !== undefined) k = `${key}.other`;
  }
  const text = lookup(k, current) ?? lookup(k, DEFAULT_LANGUAGE);
  if (text === undefined) {
    if (globalThis.TFP_I18N_STRICT) throw new Error(`Missing translation key: ${key}`);
    return key;
  }
  return text.replace(/\{(\w+)\}/g, (_, name) => format(params[name]));
}

/** Locale-aware number formatting (up to `digits` decimals). */
export function num(v, digits = 1) {
  return Number(v).toLocaleString(locale(), { maximumFractionDigits: digits });
}

function format(v) {
  if (v === undefined || v === null) return "";
  if (typeof v === "number") return num(v, 2);
  if (Array.isArray(v)) return v.map(format).join(", ");
  return String(v);
}

/** Apply data-i18n, data-i18n-html and data-i18n-attr below root. */
export function translateDom(root = document) {
  for (const el of root.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll("[data-i18n-html]")) el.innerHTML = t(el.dataset.i18nHtml);
  for (const el of root.querySelectorAll("[data-i18n-attr]")) {
    for (const pair of el.dataset.i18nAttr.split(";")) {
      const [attr, key] = pair.split(":").map((s) => s.trim());
      if (attr && key) el.setAttribute(attr, t(key));
    }
  }
}
