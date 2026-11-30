// A small JSON Schema validator (the subset used by the schemas in app/profiles/schemas/) and a JSON
// reader that knows the line of every value, so that import errors can name the line.
//
// Supported keywords: type, enum, const, properties, required, additionalProperties, items,
// minItems, maxItems, minLength, pattern, minimum, maximum, exclusiveMinimum, minProperties,
// propertyNames, anyOf, oneOf, $ref (local "#/$defs/…" or the file name of another schema passed in
// the registry). Unknown keywords are ignored.

const typeOf = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v);
const fits = (v, t) => t === typeOf(v) || (t === "number" && typeof v === "number");

/**
 * Validates a value. Returns a list of errors {path, keyword, params, message, value}; empty = valid.
 * keyword and params identify the problem for translated messages; message is English (logs).
 * path is a JSON pointer ("/rules/2/type"). registry: {"file.schema.json": schema} for $ref to other files.
 */
export function validate(value, schema, registry = {}) {
  return check(value, schema, schema, "", registry);
}

function check(value, schema, root, path, registry) {
  const errors = [];
  const err = (keyword, message, params = {}, v = value) => errors.push({ path: path || "/", keyword, params, message, value: v });
  if (schema === true || schema == null) return errors;
  if (schema === false) { err("false", "no value is allowed here"); return errors; }
  if (schema.$ref) {
    const [file, pointer = ""] = schema.$ref.split("#");
    const base = file ? registry[file] : root;
    const ref = pointer.replace(/^\//, "").split("/").filter(Boolean).reduce((o, k) => o?.[k], base);
    if (!ref) throw new Error(`Schema reference not found: ${schema.$ref}`);
    errors.push(...check(value, ref, file ? base : root, path, registry));
  }
  if (schema.type) {
    const types = [].concat(schema.type);
    if (!types.some((t) => fits(value, t))) { err("type", `expected ${types.join(" or ")}`, { expected: types.join(" | ") }); return errors; }
  }
  if (schema.enum && !schema.enum.some((e) => JSON.stringify(e) === JSON.stringify(value))) err("enum", `unknown value; allowed: ${schema.enum.join(", ")}`, { allowed: schema.enum.join(", ") });
  if ("const" in schema && JSON.stringify(schema.const) !== JSON.stringify(value)) err("const", `expected ${JSON.stringify(schema.const)}`, { expected: JSON.stringify(schema.const) });
  if (typeof value === "string") {
    if (schema.minLength != null && value.length < schema.minLength) err("minLength", `at least ${schema.minLength} characters`, { limit: schema.minLength });
    if (schema.pattern && !new RegExp(schema.pattern, "u").test(value)) err("pattern", `does not match ${schema.pattern}`, { pattern: schema.pattern });
  }
  if (typeof value === "number") {
    if (schema.minimum != null && value < schema.minimum) err("minimum", `at least ${schema.minimum}`, { limit: schema.minimum });
    if (schema.maximum != null && value > schema.maximum) err("maximum", `at most ${schema.maximum}`, { limit: schema.maximum });
    if (schema.exclusiveMinimum != null && value <= schema.exclusiveMinimum) err("exclusiveMinimum", `greater than ${schema.exclusiveMinimum}`, { limit: schema.exclusiveMinimum });
  }
  if (Array.isArray(value)) {
    if (schema.minItems != null && value.length < schema.minItems) err("minItems", `at least ${schema.minItems} entries`, { limit: schema.minItems });
    if (schema.maxItems != null && value.length > schema.maxItems) err("maxItems", `at most ${schema.maxItems} entries`, { limit: schema.maxItems });
    if (schema.items) value.forEach((v, i) => errors.push(...check(v, schema.items, root, `${path}/${i}`, registry)));
  }
  if (typeOf(value) === "object") {
    const keys = Object.keys(value);
    if (schema.minProperties != null && keys.length < schema.minProperties) err("minProperties", `at least ${schema.minProperties} entries`, { limit: schema.minProperties });
    for (const r of schema.required || []) if (!(r in value)) err("required", `missing "${r}"`, { key: r });
    const props = schema.properties || {};
    for (const k of keys) {
      const p = `${path}/${k.replace(/~/g, "~0").replace(/\//g, "~1")}`;
      if (schema.propertyNames) {
        const e = check(k, schema.propertyNames, root, p, registry);
        if (e.length) errors.push({ ...e[0], message: `name "${k}": ${e[0].message}`, value: k });
      }
      if (k in props) errors.push(...check(value[k], props[k], root, p, registry));
      else if (schema.additionalProperties === false) errors.push({ path: p, keyword: "additionalProperties", params: { key: k }, message: `unknown key "${k}"`, value: k });
      else if (typeof schema.additionalProperties === "object") errors.push(...check(value[k], schema.additionalProperties, root, p, registry));
    }
  }
  if (schema.anyOf && !schema.anyOf.some((s) => !check(value, s, root, path, registry).length)) {
    // report the errors of the closest alternative
    const all = schema.anyOf.map((s) => check(value, s, root, path, registry)).sort((a, b) => a.length - b.length);
    errors.push(...all[0]);
  }
  if (schema.oneOf) {
    const results = schema.oneOf.map((s) => check(value, s, root, path, registry));
    const ok = results.filter((r) => !r.length).length;
    if (ok === 0) errors.push(...results.sort((a, b) => a.length - b.length)[0]);
    else if (ok > 1) err("oneOf", "matches more than one alternative");
  }
  return errors;
}

/**
 * JSON.parse that also returns the line (1-based) of every value, keyed by JSON pointer.
 * Throws SyntaxError with .line on invalid JSON.
 */
export function parseWithLines(text) {
  const lines = new Map();
  let i = 0, line = 1;
  const fail = (msg) => { const e = new SyntaxError(`${msg} (line ${line})`); e.line = line; throw e; };
  const ws = () => {
    while (i < text.length && /\s/.test(text[i])) { if (text[i] === "\n") line++; i++; }
  };
  const str = () => {
    let j = i + 1;
    while (j < text.length && text[j] !== '"') { if (text[j] === "\\") j++; if (text[j] === "\n") fail("line break in string"); j++; }
    if (j >= text.length) fail("unterminated string");
    const s = JSON.parse(text.slice(i, j + 1));
    i = j + 1;
    return s;
  };
  const val = (path) => {
    ws();
    lines.set(path || "/", line);
    const c = text[i];
    if (c === "{") {
      i++; const o = {}; ws();
      if (text[i] === "}") { i++; return o; }
      for (;;) {
        ws(); if (text[i] !== '"') fail("expected a key");
        const k = str(); ws();
        if (text[i] !== ":") fail("expected ':'");
        i++;
        o[k] = val(`${path}/${k.replace(/~/g, "~0").replace(/\//g, "~1")}`);
        ws();
        if (text[i] === ",") { i++; continue; }
        if (text[i] === "}") { i++; return o; }
        fail("expected ',' or '}'");
      }
    }
    if (c === "[") {
      i++; const a = []; ws();
      if (text[i] === "]") { i++; return a; }
      for (;;) {
        a.push(val(`${path}/${a.length}`)); ws();
        if (text[i] === ",") { i++; continue; }
        if (text[i] === "]") { i++; return a; }
        fail("expected ',' or ']'");
      }
    }
    if (c === '"') return str();
    const m = /^(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/.exec(text.slice(i, i + 40));
    if (!m) fail("unexpected character");
    i += m[0].length;
    return JSON.parse(m[0]);
  };
  const value = val("");
  ws();
  if (i < text.length) fail("unexpected text after the end");
  return { value, lines };
}

/** Line of a JSON pointer, or of its nearest parent that has one. */
export function lineOf(lines, path) {
  let p = path;
  while (p && !lines.has(p)) p = p.replace(/\/[^/]*$/, "");
  return lines.get(p || "/") ?? null;
}
