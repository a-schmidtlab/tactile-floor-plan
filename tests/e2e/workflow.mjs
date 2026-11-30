#!/usr/bin/env node
// Browser test of the whole wizard in headless Chrome (puppeteer-core), for every interface language:
// load the synthetic apartment, choose a storey, title, rotation, room table with braille check,
// guide paths from the layered PDF and drawn with the keyboard, a crop entered as numbers, print plates
// (proposal, horizontal cut added and removed), all downloads, project file round trip, language switch
// at runtime, migration of settings of the predecessor, regional profiles (first-start choice, review
// notices, abbreviations, room-type rules with invalid import, printers, scale 1:96, profile export
// and import, settings kept after reopening). Every step is audited with axe-core in the
// light and dark theme, and screenshots are taken at three widths.
//
//   node tests/e2e/workflow.mjs [--lang en,de] [--out test-output/e2e] [--target dev|file|hosted]
//
// Targets: dev = the source files (app/) from a local server, with axe-core audits; file = the
// single-file build opened from disk (file://); hosted = the single-file build served as index.html
// like GitHub Pages, with the network switched off after loading; live = the same against the
// published site (--url, default the project's GitHub Pages address). For the build, every request is
// recorded (only the document itself, blob: and data: are allowed), browser storage is inspected,
// an injected external script must be blocked by the Content-Security-Policy, and a browser without
// WebAssembly must get a message. Run "node tools/build.mjs" first.
//
// Fails on console errors, failed checks or serious/critical accessibility violations.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { ROOT, startServer, startFileServer, chromePath } from "./support.mjs";

const require = createRequire(import.meta.url);
const puppeteer = (await import(require.resolve("puppeteer-core"))).default;
const AXE = require.resolve("axe-core/axe.min.js");
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const LANGS = arg("--lang", "en,de").split(",");
const TARGET = arg("--target", "dev"); // dev | file | hosted | live
const BUILD = TARGET !== "dev";
const LIVE_URL = arg("--url", "https://a-schmidtlab.github.io/tactile-floor-plan/");
const OUT = path.resolve(arg("--out", path.join(ROOT, "test-output", BUILD ? `e2e-${TARGET}` : "e2e")));
const BUILT = path.join(ROOT, "dist", "tactile-floor-plan.html");
if (BUILD && TARGET !== "live" && !existsSync(BUILT)) { console.error(`${BUILT} missing – run "node tools/build.mjs" first`); process.exit(2); }
const IFC = path.join(ROOT, "fixtures/synthetic/apartment.ifc");
const PDF = path.join(ROOT, "fixtures/synthetic/apartment-guide-paths.pdf");
const WIDTHS = [1400, 1000, 800];

const { server, url } = TARGET === "hosted" ? await startFileServer(BUILT) : await startServer();
const START = TARGET === "dev" ? `${url}/app/` : TARGET === "file" ? `file://${BUILT}` : TARGET === "live" ? LIVE_URL : url;
console.log(`target ${TARGET}: ${START}`);
const browser = await puppeteer.launch({ executablePath: chromePath(), args: ["--no-sandbox"], protocolTimeout: 600000 });
const failures = [];
const fail = (lang, msg) => { failures.push(`[${lang}] ${msg}`); console.log(`  ✗ ${msg}`); };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

for (const lang of LANGS) {
  const out = path.join(OUT, lang);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  console.log(`\n=== ${lang}`);
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 950 });
  const errors = [];
  // the injected script of the CSP test is expected to be refused
  page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/WEB-IFC/.test(m.text()) && !/example\.org/.test(m.text())) errors.push(`${m.type()}: ${m.text()}`); });
  // requests that were actually carried out (a request blocked by the Content-Security-Policy is not)
  const requests = [];
  page.on("requestfinished", (r) => requests.push(r.url()));
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.stack || e.message}`));
  // no transitions: axe must not measure colours in the middle of a transition (also tests prefers-reduced-motion)
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  // browser language and a clean storage for this run
  await page.evaluateOnNewDocument((l) => {
    Object.defineProperty(navigator, "languages", { get: () => [l] });
  }, lang);
  const cdp = await page.createCDPSession();
  await cdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: out });

  const click = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) throw new Error(`missing ${s}`); e.click(); }, sel);
  const text = (sel) => page.$eval(sel, (e) => e.textContent.trim());
  const answers = () => page.evaluate(() => +(document.body.dataset.answers || 0));
  async function settle(before) {
    await page.waitForFunction((v) => +(document.body.dataset.answers || 0) > v && document.querySelector("#progress").hidden, { timeout: 300000, polling: 200 }, before);
    for (;;) { const n = await answers(); await pause(700); if (n === (await answers()) && await page.$eval("#progress", (p) => p.hidden)) break; }
  }
  const step = async (n) => { await click(`#stepList [data-goto="${n}"]`); await pause(150); };
  const check = (cond, msg) => { if (cond) console.log(`  ✓ ${msg}`); else fail(lang, msg); };

  async function audit(name) {
    if (BUILD) return; // the build's Content-Security-Policy forbids injecting axe; the interface is the same as in dev
    if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ path: AXE });
    for (const theme of ["light", "dark"]) {
      await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      const r = await page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"], resultTypes: ["violations"] }));
      const bad = r.violations.filter((v) => ["serious", "critical"].includes(v.impact));
      if (bad.length) fail(lang, `axe ${name} (${theme}): ${bad.map((v) => `${v.id} ×${v.nodes.length} [${v.nodes[0].target.join(" ")}]`).join("; ")}`);
    }
    await page.evaluate(() => { delete document.documentElement.dataset.theme; });
  }
  async function shots(name) {
    for (const w of WIDTHS) {
      await page.setViewport({ width: w, height: 950 });
      await pause(100);
      await page.screenshot({ path: path.join(out, `${name}_${w}.png`) });
    }
    await page.setViewport({ width: 1400, height: 950 });
  }

  await page.goto(START, { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction(() => document.body.dataset.ready === "1", { timeout: 60000 });
  if (BUILD) {
    // the Content-Security-Policy blocks scripts from other origins
    const blocked = await page.evaluate(() => new Promise((resolve) => {
      document.addEventListener("securitypolicyviolation", (e) => resolve(e.blockedURI), { once: true });
      const s = document.createElement("script");
      s.src = "https://example.org/x.js";
      document.head.appendChild(s);
      setTimeout(() => resolve(null), 3000);
    }));
    check(String(blocked).startsWith("https://example.org"), "injected external script blocked by the Content-Security-Policy");
    check(!requests.some((r) => r.includes("example.org")), "no request to the external origin");
    check((await page.evaluate(() => globalThis.TFP_VERSION)) === JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")).version, "version injected by the build");
  }
  if (TARGET === "hosted" || TARGET === "live") await page.setOfflineMode(true);
  check(await page.$eval("html", (e) => e.lang) === lang, `interface language ${lang}`);
  check((await text(".privacy-note")).length > 20, "privacy statement shown in step 1");
  await audit("step 1");
  await shots("1_start");

  // ---- about dialog with license and notices
  await click("#aboutButton");
  await page.waitForFunction(() => document.querySelector("#about").open && document.querySelector("#licenseText").textContent.length > 100, { timeout: 10000 });
  check((await text("#licenseText")).startsWith("MIT License") && (await text("#noticesText")).includes("web-ifc"), "about dialog shows license and third-party notices");
  await audit("about dialog");
  await page.keyboard.press("Escape");

  // ---- step 1: load
  await (await page.$("#ifcFile")).uploadFile(IFC);
  await settle(0);
  check(await page.$eval("#panelTitle", (e) => document.querySelector('.step[data-step="2"]').hidden === false), "after loading, step 2 opens");
  check((await page.$$("#storeyList input")).length === 2, "two storeys listed");
  check(!(await page.$eval("#classificationBox", (e) => e.hidden)), "element classification report shown in step 1");
  await step(1);
  await page.$eval("#classificationBox details", (d) => { d.open = true; });
  await audit("step 1 (classification)");
  await step(2);

  // ---- step 2: storey and title
  let n = await answers();
  await click('#storeyList input[value]:not(:checked)');
  await settle(n);
  await page.focus("#title");
  await page.keyboard.type("eg");
  check((await text("#titleBraille")) === "⠑⠛", "braille check of the title");
  const firstProfile = lang === "de" ? "germany" : "international-en";
  check(await page.$eval("#profile", (e) => e.value) === firstProfile, `first start: profile ${firstProfile} shown in step 2`);
  check(!(await page.$eval("#profileReview", (e) => e.hidden)), "braille review notice at the title");
  await page.$eval("#profileOptions", (d) => { d.open = true; });
  await audit("step 2");
  await shots("2_storey");

  // ---- step 3: rotation, crop by numbers
  await step(3);
  n = await answers();
  await click('input[name="rotation"][value="180"]');
  await settle(n);
  await click('[data-tool="crop"]');
  check(!(await page.$eval("#toolHint", (e) => e.hidden)), "tool hint shown for the crop tool");
  for (const p of ["-10, -10", "10; 10"]) {
    await page.$eval("#pointInput", (e, v) => { e.value = v; }, p);
    n = await answers();
    await page.evaluate(() => document.querySelector("#pointForm").requestSubmit());
  }
  await settle(n);
  check((await page.$$("#cropList li")).length === 1, "crop entered as numbers");
  await click('#cropList [data-remove="crop"]');
  await pause(300);
  const status100 = await text("#status");
  n = await answers();
  await page.$eval("#scale", (e) => { e.value = "96"; e.dispatchEvent(new Event("change", { bubbles: true })); });
  await settle(n);
  check((await text("#status")) !== status100 && (await page.$eval("#scale6", (e) => e.value)) === "96", "scale 1:96 computed");
  n = await answers();
  await page.$eval("#scale", (e) => { e.value = "100"; e.dispatchEvent(new Event("change", { bubbles: true })); });
  await settle(n);
  await audit("step 3");
  await shots("3_align");

  // ---- step 4: rooms, unrepresentable braille
  await step(4);
  const rows = await page.$$eval("#roomTable tbody tr", (t) => t.length);
  check(rows === 3, `room table has ${rows} rows`);
  const field = await page.$('#roomTable tbody tr [data-field="braille"]');
  await field.click();
  await page.keyboard.type("€");
  check(await page.evaluate((e) => e.getAttribute("aria-invalid") === "true", field), "unrepresentable braille is flagged (aria-invalid)");
  await field.evaluate((e) => { e.value = ""; e.dispatchEvent(new Event("input", { bubbles: true })); });
  check(!(await page.$eval("#roomsReview", (e) => e.hidden)), "braille review notice in the room step");
  await page.$eval("#rulesBox", (d) => { d.open = true; });
  const roomRow = (name) => page.$$eval("#roomTable tbody tr", (trs, nm) => {
    const tr = trs.find((x) => x.querySelector('[data-field="name"]').value === nm);
    return tr && { braille: tr.querySelector('[data-field="braille"]').placeholder, type: tr.querySelector('[data-field="type"]').value };
  }, name);
  // custom abbreviation
  await page.$eval("#abbrName", (e) => { e.value = "Kitchen"; });
  await page.$eval("#abbrTexts", (e) => { e.value = "kit"; });
  n = await answers();
  await click("#abbrAdd");
  await settle(n);
  check((await roomRow("Kitchen"))?.braille === "kit", "custom abbreviation used for the kitchen");
  // own room-type rule
  await page.$eval("#patternText", (e) => { e.value = "Bathroom"; });
  await page.select("#patternType", "service");
  n = await answers();
  await click("#patternAdd");
  await settle(n);
  check((await roomRow("Bathroom"))?.type === "service", "own rule: Bathroom is a service room");
  // invalid rule set import: the line and the unknown value are named
  const invalid = path.join(OUT, `invalid-rules-${lang}.json`);
  writeFileSync(invalid, '{\n  "id": "x",\n  "name": "Test",\n  "language": "en",\n  "rules": [\n    {"type": "wet", "patterns": ["Bath"]},\n    {"type": "office", "patterns": ["Office"]}\n  ]\n}\n');
  await (await page.$("#ruleSetFile")).uploadFile(invalid);
  await page.waitForFunction(() => !document.querySelector("#errorBanner").hidden, { timeout: 10000 });
  const banner = await text("#errorBanner .banner-text");
  check(banner.includes("7") && banner.includes("office"), `invalid import rejected with line and value: ${banner}`);
  await click("#errorClose");
  await audit("step 4");
  await shots("4_rooms");

  // ---- step 5: guide paths from the PDF and drawn with the keyboard
  await step(5);
  await (await page.$("#pdfFile")).uploadFile(PDF);
  await page.waitForFunction(() => !document.querySelector("#pdfSelection").hidden, { timeout: 60000 });
  const layers = await page.$$eval("#pdfLayerList input", (is) => is.map((i) => [i.value, i.checked]));
  check(layers.length === 2 && layers.some(([name, on]) => /guide/i.test(name) && on), `PDF layers ${JSON.stringify(layers)}, guide-path layer suggested`);
  await audit("step 5 (PDF layers)");
  n = await answers();
  await click("#pdfApply");
  await settle(n);
  const fromPdf = await page.$$eval("#guideList li", (l) => l.length);
  check(fromPdf >= 1, `${fromPdf} guide paths imported from the PDF`);
  await click('[data-tool="guide"]');
  await page.focus("#canvas");
  for (const keys of [["ArrowLeft", "ArrowLeft"], ["ArrowDown", "ArrowDown", "ArrowDown"], ["ArrowRight", "ArrowRight", "ArrowRight"]]) {
    for (const k of keys) await page.keyboard.press(k);
    await page.keyboard.press("Enter");
  }
  n = await answers();
  await page.keyboard.press("Enter"); // on the last point: finish
  await settle(n);
  check((await page.$$eval("#guideList li", (l) => l.length)) === fromPdf + 1, "guide path drawn with the keyboard (3 points)");
  await audit("step 5");
  await shots("5_guide_paths");

  // ---- step 6: plates, printers
  await step(6);
  n = await answers();
  await page.select("#bedPreset", "bambu-lab-p1s");
  await settle(n);
  check((await text("#plateInfo")).includes("246"), "printer preset 256 × 256 mm with 5 mm margin gives 246 × 246 mm");
  n = await answers();
  await page.select("#bedPreset", "prusa-mini-plus");
  await settle(n);
  check((await text("#printerNote")).length > 0 && !(await page.$eval("#singleMaterialNote", (e) => e.hidden)), "single-material printer: printing notes shown");
  n = await answers();
  await page.$eval("#bedW", (e) => { e.value = "400"; e.dispatchEvent(new Event("change", { bubbles: true })); });
  await settle(n);
  n = await answers();
  await page.$eval("#bedH", (e) => { e.value = "400"; e.dispatchEvent(new Event("change", { bubbles: true })); });
  await settle(n);
  check((await page.$eval("#bedPreset", (e) => e.value)) === "custom" && (await text("#plateInfo")).includes("390"), "custom bed 400 × 400 mm used");
  n = await answers();
  await page.$eval("#scale6", (e) => { e.value = "20"; e.dispatchEvent(new Event("change", { bubbles: true })); });
  await settle(n);
  n = await answers();
  await click("#tilingPropose");
  await settle(n);
  await page.waitForFunction(() => document.querySelectorAll("#plateList li.plate").length > 1, { timeout: 60000 });
  const plates = await page.$$eval("#plateList li.plate", (l) => l.length);
  check(plates >= 2, `${plates} print plates proposed`);
  check(await page.$$eval("#overlay .cut-line", (g) => g.length) >= 1, "cuts shown in the preview");
  const cutsBefore = await page.$$eval("#cutList li", (l) => l.length);
  n = await answers();
  await click("#tilingAddY");
  await settle(n);
  check(await page.$$eval("#overlay .cut-line.horizontal", (g) => g.length) >= 1, "horizontal cut added");
  n = await answers();
  await click(`#cutList li[data-i="${cutsBefore}"] [data-field="remove"]`);
  await settle(n);
  check((await page.$$eval("#cutList li", (l) => l.length)) === cutsBefore, "horizontal cut removed");
  await audit("step 6");
  await shots("6_plates");

  // ---- step 7: downloads
  await step(7);
  await audit("step 7");
  await shots("7_export");
  const files = () => readdirSync(out).filter((f) => !f.endsWith(".crdownload") && !f.endsWith(".png"));
  const waitFiles = async (count) => { for (let i = 0; i < 120 && files().length < count; i++) await pause(500); };
  const expected = [];
  const exportButton = async (sel, count) => { await click(sel); expected.push(count); await waitFiles(expected.reduce((a, b) => a + b, 0)); };
  await exportButton('[data-export="3mf"][data-plate="all"]', plates);
  await exportButton('[data-export="3mf"][data-plate=""]', 1);
  await exportButton('[data-export="stl"][data-plate="all"]', plates);
  await exportButton('[data-export="stl"][data-plate=""]', 1);
  await exportButton('[data-export="ifc"]', 1);
  await exportButton('[data-export="ifc-original"]', 1);
  await exportButton('[data-export="dxf"]', 1);
  await exportButton('[data-export="legend"]', 2);
  await exportButton('.step[data-step="7"] [data-save-project]', 1);
  const got = files();
  check(got.length === expected.reduce((a, b) => a + b, 0), `${got.length} downloads: ${got.join(", ")}`);
  const legend = got.find((f) => f.endsWith(".txt"));
  if (legend) check(readFileSync(path.join(out, legend), "utf8").includes(lang === "de" ? "gegenlesen" : "proof-read"), "legend in the interface language");
  const project = got.find((f) => f.endsWith(".tfp.json"));
  check(!!project && JSON.parse(readFileSync(path.join(out, project), "utf8")).format === "tactile-floor-plan-project", "project file saved");
  if (BUILD) {
    const version = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
    const ifcFile = got.find((f) => f.endsWith(".ifc"));
    check(readFileSync(path.join(out, ifcFile), "utf8").includes(`'${version}','Tactile Floor Plan'`), `version ${version} in the IFC export (IfcApplication)`);
    check(JSON.parse(readFileSync(path.join(out, project), "utf8")).app_version === version, `version ${version} in the project file`);
    await click("#aboutButton");
    check((await text("#appVersion")) === version, `version ${version} in the About dialog`);
    await page.keyboard.press("Escape");
  }

  // ---- project round trip
  await (await page.$("#projectFile")).uploadFile(path.join(out, project));
  await pause(800);
  check((await page.$$eval("#messageList .message-text", (m) => m.map((x) => x.textContent).join(" "))).includes(project), "project file loaded again");

  // ---- profile: export, switch, import (sharing with a colleague)
  await step(2);
  await page.$eval("#profileOptions", (d) => { d.open = true; });
  const summary = await text("#profileSummary");
  await click("#profileExport");
  let profileFile = null;
  for (let i = 0; i < 40 && !profileFile; i++) { await pause(250); profileFile = readdirSync(out).find((f) => f.endsWith(".tfp-profile.json")); }
  check(!!profileFile, "profile exported");
  n = await answers();
  await page.select("#profile", firstProfile === "germany" ? "international-en" : "germany");
  await settle(n);
  check((await text("#profileSummary")) !== summary, "switching the profile changes braille table and rules");
  if (profileFile) {
    n = await answers();
    await (await page.$("#profileFile")).uploadFile(path.join(out, profileFile));
    await settle(n);
    check((await page.$eval("#profile", (e) => e.value)).startsWith("my-") && (await text("#profileSummary")) === summary, "imported profile gives identical settings");
  }

  // ---- privacy: requests and storage after the whole workflow
  if (BUILD) {
    const doc = START.split("#")[0];
    const foreign = [...new Set(requests.filter((r) => r !== doc && !r.startsWith("blob:") && !r.startsWith("data:")))];
    check(!foreign.length, `only the document, blob: and data: requested${foreign.length ? `: ${foreign.join(", ")}` : ""}`);
    const keys = await page.evaluate(() => Object.keys(localStorage));
    check(keys.length > 0 && keys.every((k) => k.startsWith("tfp:")), `only tfp: entries in local storage (${keys.length})`);
    check((await page.cookies()).length === 0 && (await page.evaluate(() => document.cookie)) === "", "no cookies");
  }
  if (TARGET === "hosted" || TARGET === "live") await page.setOfflineMode(false);

  // ---- settings kept after reopening the app
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction(() => document.body.dataset.ready === "1");
  await (await page.$("#ifcFile")).uploadFile(IFC);
  await settle(0);
  n = await answers();
  await click('#storeyList input[value]:not(:checked)');
  await settle(n);
  await step(4);
  check((await page.$$eval("#abbrList li", (l) => l.length)) === 1 && (await page.$$eval("#ruleSetList li", (l) => l.length)) >= 6, "abbreviation and own rule set kept after reopening");
  await step(6);
  check((await page.$eval("#bedW", (e) => e.value)) === "400", "custom bed kept after reopening");

  // ---- language switch at runtime
  const other = lang === "de" ? "en" : "de";
  const introBefore = await text('.step[data-step="7"] .intro');
  await page.focus("#language");
  await page.select("#language", other);
  await pause(300);
  check((await text('.step[data-step="7"] .intro')) !== introBefore && (await page.$eval("html", (e) => e.lang)) === other, `language switched to ${other}`);
  check((await page.$$eval("#plateList li.plate", (l) => l.length)) === plates, "plate list kept after the language switch");
  check(await page.evaluate(() => document.activeElement?.id === "language"), "focus stays on the language switch");
  await page.select("#language", lang);
  await pause(300);

  // ---- migration of the predecessor's settings and theme (only once)
  if (lang === LANGS[0]) {
    const size = readFileSync(IFC).length;
    await page.evaluate((key) => {
      for (const k of Object.keys(localStorage)) if (k.startsWith("tfp:")) localStorage.removeItem(k);
      localStorage.setItem(key, JSON.stringify({ 1: { schnitt: { drehung_extra: 90 }, param: { titel: "og 9", massstab: 125 }, extras: {}, mosaik: [] } }));
      localStorage.setItem("tastmodell-ui-thema", "dunkel"); // lang-ok: legacy value
    }, `tastmodell:apartment.ifc:${size}`);
    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => document.body.dataset.ready === "1");
    check(await page.$eval("html", (e) => e.dataset.theme) === "dark", "theme of the predecessor taken over");
    await (await page.$("#ifcFile")).uploadFile(IFC);
    await settle(0);
    const storey = await page.evaluate((key) => Object.entries(JSON.parse(localStorage.getItem(key))), `tfp:apartment.ifc:${size}`);
    check(await page.$eval("#profile", (e) => e.value) === "germany", "settings of the predecessor use the Germany profile");
    check(storey.some(([, s]) => s.settings?.title === "og 9" && s.section?.extra_rotation === 90), "settings of the predecessor converted");
    check(await page.evaluate((key) => localStorage.getItem(key) !== null, `tastmodell:apartment.ifc:${size}`), "predecessor settings kept (copied, not deleted)");
  }

  if (errors.length) fail(lang, `console: ${errors.join(" | ")}`);
  await page.close();
}

// ---- a browser without WebAssembly gets a message (build only)
if (BUILD) {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(() => { delete globalThis.WebAssembly; });
  await page.goto(START, { waitUntil: "load" });
  await page.waitForFunction(() => document.body.dataset.boot === "failed", { timeout: 20000 }).catch(() => {});
  const msg = await page.$eval("#bootError", (e) => (e.hidden ? "" : e.textContent));
  if (msg.includes("WebAssembly") && /Chrome/.test(msg)) console.log("  ✓ without WebAssembly: message names the missing feature and supported browsers");
  else fail("all", `without WebAssembly: no message (${msg})`);
  await page.close();
}

await browser.close();
server.close();
console.log(failures.length ? `\n${failures.length} failure(s):\n${failures.join("\n")}` : "\nAll browser checks passed.");
if (failures.length) process.exitCode = 1;
