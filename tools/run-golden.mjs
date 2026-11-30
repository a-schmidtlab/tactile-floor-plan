#!/usr/bin/env node
// Runs the golden test on all public models (cross-platform replacement for TFP_GOLDEN=all node --test …).
//   node tools/run-golden.mjs [file.ifc …]
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const files = process.argv.slice(2);
const r = spawnSync(process.execPath, ["--test", "--test-timeout=1800000", path.join(ROOT, "tests", "golden.test.mjs")], {
  stdio: "inherit", env: { ...process.env, TFP_GOLDEN: files.length ? files.join(",") : "all" },
});
process.exit(r.status ?? 1);
