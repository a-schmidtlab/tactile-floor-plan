// Entry of the single-file build (tools/build.mjs). PDF.js runs there without a worker of its own on
// the main thread: the embedded worker module is handed to PDF.js as globalThis.pdfjsWorker.
// The PDF module is imported on demand (guide-paths-pdf.js), after this assignment has run.
import * as pdfWorker from "../vendor/pdf.worker.min.mjs";
import "./main.js";

globalThis.pdfjsWorker = pdfWorker;
