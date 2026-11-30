// Support for the browser tests: a static file server for the repository and the headless browser.
import http from "node:http";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".wasm": "application/wasm", ".json": "application/json", ".md": "text/plain", "": "text/plain" };

/** Serves the repository root (the app is at /app/), only GET of existing files. */
export async function startServer(root = ROOT) {
  const server = http.createServer((req, res) => {
    const p = path.normalize(path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname)));
    let file = p;
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!file.startsWith(root) || !existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] ?? "application/octet-stream" });
    res.end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}

/** Serves one file as "/" and "/index.html", like the hosted version on GitHub Pages. */
export async function startFileServer(file) {
  const server = http.createServer((req, res) => {
    const p = new URL(req.url, "http://x").pathname;
    if (p !== "/" && p !== "/index.html") { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { server, url: `http://127.0.0.1:${server.address().port}/` };
}

/** Path of a headless Chrome: TFP_CHROME, or the newest chrome-headless-shell installed by
 *  "npx @puppeteer/browsers install chrome-headless-shell@stable --path ~/.cache/tfp-browser". */
export function chromePath() {
  if (process.env.TFP_CHROME) return process.env.TFP_CHROME;
  for (const base of [path.join(os.homedir(), ".cache/tfp-browser/chrome-headless-shell"), path.join(os.homedir(), ".cache/tastmodell-browser/chrome-headless-shell")]) {
    if (!existsSync(base)) continue;
    const version = readdirSync(base).sort().pop();
    for (const dir of ["chrome-headless-shell-linux64", "chrome-headless-shell-mac-arm64", "chrome-headless-shell-mac-x64", "chrome-headless-shell-win64"]) {
      const exe = path.join(base, version, dir, dir.includes("win") ? "chrome-headless-shell.exe" : "chrome-headless-shell");
      if (existsSync(exe)) return exe;
    }
  }
  throw new Error("No headless Chrome found: run \"npx @puppeteer/browsers install chrome-headless-shell@stable --path ~/.cache/tfp-browser\" or set TFP_CHROME");
}
