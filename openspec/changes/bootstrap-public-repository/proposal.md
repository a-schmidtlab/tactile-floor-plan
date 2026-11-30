# Proposal: Bootstrap the public repository

## Why

Several people have asked to use the private tactile floor plan tool. It cannot be shared as it is: it is licensed PolyForm Noncommercial, written in German, and its history, tests and analysis are tied to one client's building model. A clean public repository with a permissive license, clear notices and guard rails against leaking private data is the foundation every later change builds on.

## What Changes

- Create `a-schmidtlab/tactile-floor-plan` as a fresh repository with **new history** (the private history is not carried over; it references client files and people).
- License the project under **MIT**, copyright holder **schmidtlab**.
- Ship a complete `THIRD_PARTY_NOTICES.md` for every vendored library (web-ifc, JSTS, earcut, fflate, pdf.js), including the JSTS license texts that are missing in the private repo today.
- Add repository hygiene: `.gitignore` for model and output files, `.editorconfig`, `.gitattributes` (LF, binary WASM), a node-based `tools/check-repo.mjs` that fails on forbidden files (tool/agent folders, model files outside fixtures, oversized files) and on co-author trailers.
- Add community files: `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, issue and pull request templates, `CHANGELOG.md` (Keep a Changelog).
- Add a GitHub Actions workflow skeleton (`ci.yml`) running the repository check and, once code exists, the tests.
- Add a minimal English `README.md` stub that states purpose, status ("porting in progress") and license.

## Capabilities

### New Capabilities

- `licensing`: license, copyright, third-party notices in the repository and in every distributed build.
- `repository-hygiene`: what may and may not be committed (private data, model files, tool folders, authorship) and how this is enforced automatically.

### Modified Capabilities

None (new repository).

## Out of scope

- Porting any application code (see `port-core-pipeline`).
- GitHub Pages and releases (see `publish-first-release`).
- Changing the license of the private predecessor repository.

## Impact

- New public GitHub repository; no effect on the private repository except that it stays private.
- Contributors need Node 22 to run the repository check locally.
