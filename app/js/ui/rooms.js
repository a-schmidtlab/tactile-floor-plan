// Step 4: room table (tile on/off, name, type with texture, braille with visual check) and filter.
import { $, $$, esc, replaceHtml, brailleUnicode } from "./helpers.js";
import { S, actions, ROOM_TYPES, textureOf, current } from "./state.js";
import { t, num, locale } from "../i18n.js";

let last = [];

function row(r, cur) {
  const tex = textureOf(r.type);
  const off = r.off || r.type === "none";
  const text = r.ownBraille || r.braille || "";
  const uni = brailleUnicode(text, cur.braille_table);
  const invalid = r.ownBraille && uni === null;
  // automatic label: a letter of the name is missing in the braille table
  const issue = !r.ownBraille && r.brailleIssue
    ? `<span class="sub warn-text">${esc(t(r.braille && /\D/.test(r.braille) ? "rooms.brailleShortened" : "rooms.brailleNumber", { character: r.brailleIssue.character }))}</span>` : "";
  const sub = [`${num(r.area, 1)} m²`];
  if (r.floor_rel_m) sub.push(t("rooms.floor", { m: num(r.floor_rel_m, 2) }));
  if (r.name !== r.ifcName) sub.push(t("rooms.ifcName", { name: r.ifcName }));
  return `<tr data-key="${r.id}" data-id="${r.id}" class="${off ? "off" : ""}" data-name="${esc(r.name.toLowerCase())}">
    <td class="col-on"><input type="checkbox" data-field="on" ${r.off ? "" : "checked"} aria-label="${esc(t("rooms.tileFor", { name: r.name }))}"></td>
    <td class="col-name"><input type="text" data-field="name" value="${esc(r.name)}" aria-label="${esc(t("rooms.nameLabel", { name: r.ifcName }))}">
      <span class="sub">${esc(sub.join(" · "))}</span></td>
    <td class="col-type"><select data-field="type" aria-label="${esc(t("rooms.typeLabel", { name: r.name }))}">${ROOM_TYPES.map((x) => `<option value="${x}" ${x === r.type ? "selected" : ""}>${esc(t(`type.${x}`))}</option>`).join("")}</select>
      <span class="sub"><span class="swatch" style="background:${cur.colours[r.type] || "transparent"}" aria-hidden="true"></span>${esc(tex ? t(`texture.${tex}`) : t("type.none"))}</span></td>
    <td class="col-braille"><input type="text" data-field="braille" value="${esc(r.ownBraille)}" placeholder="${esc(r.braille || "–")}"
        aria-label="${esc(r.braille ? t("rooms.brailleLabelAuto", { name: r.name, auto: r.braille }) : t("rooms.brailleLabel", { name: r.name }))}" ${invalid ? 'aria-invalid="true"' : ""} spellcheck="false">
      <span class="sub braille-text" ${uni ? `title="${esc(t("rooms.brailleCheck", { text }))}"` : ""}>${esc(invalid ? t("braille.unrepresentable") : uni || (r.braille === null && !off ? t("rooms.tooSmall") : ""))}</span>${issue}</td>
  </tr>`;
}

export function showRooms(rooms = last) {
  last = rooms;
  const tiles = rooms.filter((r) => !r.off && r.type !== "none").length;
  $("#roomCount").textContent = t("rooms.count", { tiles, rooms: rooms.length });
  const sorted = [...rooms].sort((a, b) => a.name.localeCompare(b.name, locale()));
  const cur = current();
  replaceHtml($("#roomTable tbody"), sorted.map((r) => row(r, cur)).join(""));
  filter();
  showLegend(rooms, cur);
}

/** Texture overview: which textures occur (at most 4–5 are clearly distinguishable). */
function showLegend(rooms, cur) {
  const count = new Map();
  for (const r of rooms) if (!r.off && r.type !== "none") count.set(r.type, (count.get(r.type) || 0) + 1);
  $("#textureLegend").innerHTML = [...count.entries()].map(([type, n]) => `<li><span class="swatch" style="background:${cur.colours[type]}" aria-hidden="true"></span>
    <span><b>${esc(t(`type.${type}`))}</b> · ${esc(t(`texture.${textureOf(type)}`))}</span><span class="count">${n}</span></li>`).join("");
}

function filter() {
  const q = $("#roomFilter").value.trim().toLowerCase();
  let n = 0;
  for (const tr of $$("#roomTable tbody tr")) {
    const show = !q || tr.dataset.name.includes(q);
    tr.hidden = !show;
    if (show) n++;
  }
  $("#roomFilterInfo").textContent = q ? t("rooms.filtered", { n, total: last.length }) : "";
}

export function setup() {
  $("#roomFilter").addEventListener("input", filter);
  $("#roomTable").addEventListener("change", (ev) => {
    const tr = ev.target.closest("tr");
    if (!tr) return;
    const id = +tr.dataset.id;
    const edit = (S().extras.rooms[id] ||= {});
    const f = ev.target.dataset.field;
    if (f === "on") edit.off = !ev.target.checked;
    else if (f === "name") edit.name = ev.target.value;
    else if (f === "type") edit.type = ev.target.value;
    else if (f === "braille") edit.braille = ev.target.value.trim().toLowerCase() || undefined;
    if (f === "on" || f === "type") tr.classList.toggle("off", !tr.querySelector('[data-field="on"]').checked || tr.querySelector('[data-field="type"]').value === "none");
    actions.compute();
  });
  // braille check while typing
  $("#roomTable").addEventListener("input", (ev) => {
    if (ev.target.dataset.field !== "braille") return;
    const uni = brailleUnicode(ev.target.value.trim().toLowerCase(), current().braille_table);
    const display = ev.target.parentElement.querySelector(".braille-text");
    if (uni === null) ev.target.setAttribute("aria-invalid", "true");
    else ev.target.removeAttribute("aria-invalid");
    display.textContent = uni === null ? t("braille.unrepresentable") : uni;
  });
}
