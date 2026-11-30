#!/usr/bin/env node
// Writes sample exports (IFC4 model size, IFC4 original position, DXF, 3MF, legend) of every storey
// of the synthetic fixtures into test-output/exports/ for external validation
// (tools/validate_exports.py: IfcOpenShell schema validation, ezdxf audit).
//
//   node tools/export-samples.mjs

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createSession } from "../app/js/core/session.js";
import { newStoreySettings } from "../app/js/core/project-file.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "test-output", "exports");
mkdirSync(OUT, { recursive: true });
const W = await import(path.join(ROOT, "node_modules/web-ifc/web-ifc-api-node.js"));

for (const file of readdirSync(path.join(ROOT, "fixtures", "synthetic")).filter((f) => f.endsWith(".ifc")).sort()) {
  const out = [];
  const session = createSession(W, (m) => out.push(m));
  const data = readFileSync(path.join(ROOT, "fixtures", "synthetic", file));
  const log = console.log;
  console.log = () => {};
  await session.handle({ type: "load", data: data.buffer.slice(data.byteOffset, data.byteOffset + data.length) });
  console.log = log;
  const loaded = out.find((m) => m.type === "loaded");
  for (const [i, st] of loaded.storeys.entries()) {
    out.length = 0;
    await session.handle({ type: "compute", storeyId: st.id, storey: newStoreySettings(st, { title: "test 1" }) });
    if (out.find((m) => m.type === "error")) continue;
    for (const format of ["ifc", "ifc-original", "dxf", "3mf", "legend"]) {
      out.length = 0;
      await session.handle({ type: "export", format, plate: null, version: "dev" });
      const err = out.find((m) => m.type === "error");
      if (err) throw new Error(`${file} ${st.name} ${format}: ${err.message}`);
      for (const f of out.find((m) => m.type === "export").files) {
        const name = `${path.basename(file, ".ifc")}_${i}_${format}${path.extname(f.name)}`;
        writeFileSync(path.join(OUT, name), f.data);
      }
    }
  }
  console.log(`exported ${file}`);
}
