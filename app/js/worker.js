// Web Worker: loads the IFC file and runs all calculations off the main thread so that the
// interface stays responsive. The logic lives in core/session.js (message protocol documented there
// and in docs/architecture.md).
import * as W from "../vendor/web-ifc-api.js";
import { createSession } from "./core/session.js";

const session = createSession(W, (message, transfer) => postMessage(message, transfer));

self.onmessage = (e) => {
  const msg = e.data;
  // without embedded WASM the library is loaded from vendor/
  if (msg.type === "load" && !msg.wasm) msg.wasmPath = new URL("../vendor/", import.meta.url).href;
  session.handle(msg);
};
