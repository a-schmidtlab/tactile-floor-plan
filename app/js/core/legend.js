// Legend for a tactile model: every braille text with room and area, the meaning of textures and
// structures, and the braille review notice. Plain text and HTML; texts are replaceable for other
// interface languages.

export const DEFAULT_LEGEND_TEXTS = {
  heading: (name, scale) => `Braille legend ${name} (scale 1:${scale})`,
  title: (title) => `Title on the strip at the bottom: ${title}`,
  columns: ["Braille", "Room", "Area m²"],
  textures: (list) => `Textures: ${list}. Guide paths have longitudinal grooves.`,
  textureNames: { dots: "dots", diagonal: "diagonal grooves", longitudinal: "longitudinal grooves", smooth: "smooth" },
  typeNames: { wet: "bathroom/WC", kitchen: "kitchen", circulation: "corridor", living: "living rooms", service: "storage and service rooms" },
  structures: "Low wall = window, curtain wall or parapet. Ribs = stair treads. Chamfered corner = top left.",
  table: (name) => `Braille table: ${name}.`,
  pending: "This braille table has not yet been reviewed by a braille reader.",
  review: "Have the braille texts proof-read by a braille reader before use.",
  locale: "en",
};

/** "dots = bathroom/WC, diagonal grooves = kitchen, …" from the room-type rules [{type, texture}]. */
export function texturesList(roomTypes, T = DEFAULT_LEGEND_TEXTS) {
  const groups = new Map();
  for (const rt of roomTypes || []) {
    if (rt.type === "none") continue;
    if (!groups.has(rt.texture)) groups.set(rt.texture, []);
    const g = groups.get(rt.texture);
    if (!g.includes(rt.type)) g.push(rt.type);
  }
  return [...groups].map(([tex, types]) => `${T.textureNames[tex] ?? tex} = ${types.map((t) => T.typeNames[t] ?? t).join("/")}`).join(", ");
}

/** Legend entries grouped by braille text and room name, sorted by braille text. */
export function legendRows(m, locale = "en") {
  const groups = new Map();
  for (const l of m.legend) {
    const key = `${l.text}|${l.name}`;
    if (!groups.has(key)) groups.set(key, { text: l.text, name: l.name, areas: [] });
    if (l.area_m2) groups.get(key).areas.push(l.area_m2);
  }
  return [...groups.values()].sort((a, b) => a.text.localeCompare(b.text, locale));
}

/**
 * @param m     buildTactileModel() result
 * @param info  {name, scale, title, roomTypes: [{type, texture}], table: {name, reviewStatus}}
 * @param T     texts (DEFAULT_LEGEND_TEXTS or a translation)
 * @returns {text, html}
 */
export function buildLegend(m, info, T = DEFAULT_LEGEND_TEXTS) {
  const fmt = new Intl.NumberFormat(T.locale, { maximumFractionDigits: 2 });
  const rows = legendRows(m, T.locale);
  const textures = T.textures(texturesList(info.roomTypes, T));
  const tableLines = info.table ? [T.table(info.table.name), ...(info.table.reviewStatus === "reviewed" ? [] : [T.pending])] : [];
  const areas = (r) => r.areas.map((a) => fmt.format(a)).join(" / ");
  const text = [
    T.heading(info.name, info.scale), "",
    ...(info.title ? [T.title(info.title), ""] : []),
    T.columns.join(" | "), T.columns.map(() => "---").join("|"),
    ...rows.map((r) => `${r.text} | ${r.name} | ${areas(r)}`),
    "", textures, T.structures, "", ...tableLines, T.review,
  ].join("\n");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const html = `<!doctype html>
<html lang="${esc(T.locale)}"><head><meta charset="utf-8"><title>${esc(T.heading(info.name, info.scale))}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:48rem;margin:2rem auto;padding:0 1rem}table{border-collapse:collapse}th,td{border:1px solid #999;padding:.3rem .6rem;text-align:left}</style></head>
<body><h1>${esc(T.heading(info.name, info.scale))}</h1>
${info.title ? `<p>${esc(T.title(info.title))}</p>` : ""}
<table><thead><tr>${T.columns.map((c) => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead>
<tbody>${rows.map((r) => `<tr><td>${esc(r.text)}</td><td>${esc(r.name)}</td><td>${esc(areas(r))}</td></tr>`).join("\n")}</tbody></table>
<p>${esc(textures)}</p><p>${esc(T.structures)}</p>
${tableLines.map((l) => `<p><strong>${esc(l)}</strong></p>`).join("")}<p><strong>${esc(T.review)}</strong></p>
</body></html>`;
  return { text, html };
}
