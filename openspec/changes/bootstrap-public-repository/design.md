# Design: Bootstrap the public repository

## Context

The private predecessor repository contains (besides the app):

- `LICENSE.md` PolyForm Noncommercial 1.0.0 with a personal copyright notice.
- `PLAN.md`, `NOTIZEN.md`, `analyse/BERICHT.md`: German working notes that name the client project, its people and its files.
- `analyse/*.py`: a Python reference implementation used to validate the JS section algorithm against the client model.
- `tests/*`: tests that read the client IFC and PDF from a sibling folder.
- `dist/tastmodell.html`: a committed build artifact.
- `app/vendor/`: pinned libraries. `LIZENZEN.md` lists JSTS as EPL-1.0/EDL-1.0, but `werkzeuge/vendor.sh` copies the JSTS license files with `|| true`, so they are absent.

## Goals / Non-Goals

**Goals:**
- A repository that is safe to make public on day one and stays safe as it grows.
- Licensing that lets anyone, including companies and print services, use and modify the tool.

**Non-Goals:**
- Preserving the private git history or its authorship timeline.
- Publishing the Python analysis or the client comparison.

## Decisions

### D1 Fresh history instead of filtering the old one
`git filter-repo` could strip files, but commit messages, dates and the old license would remain and would need a line-by-line review. A fresh repository whose first commits are the ported English code is simpler to audit. **Alternative rejected:** history rewrite.

### D2 MIT, holder "schmidtlab"
`LICENSE` uses the standard MIT text with `Copyright (c) 2026 schmidtlab`. Source files carry no per-file headers (keeps diffs small); the single-file build carries a short banner with the license and a pointer to the notices (see `licensing` spec).
**License compatibility of bundled libraries:**

| Library | License | Consequence |
|---|---|---|
| web-ifc | MPL-2.0 | File-level copyleft: shipped unmodified, license text and source URL in notices. Modifications to its files would have to be published under MPL. |
| JSTS | EPL-1.0 or EDL-1.0 (dual) | We elect **EDL-1.0** (BSD-3-style); ship both texts. |
| pdf.js | Apache-2.0 | Ship license; no NOTICE file in pdfjs-dist, so none to reproduce. |
| earcut | ISC | Ship license. |
| fflate | MIT | Ship license. |

### D3 Private-term check stays private
A list of forbidden words (client name, project codes, people) would itself leak them if committed. The public `tools/check-repo.mjs` therefore enforces only generic rules. It optionally reads an extra denylist from a path in the environment variable `TFP_PRIVATE_DENYLIST`, which the maintainer keeps outside the repository and runs in a local `pre-push` hook.

### D4 Generic checks enforced in CI
`tools/check-repo.mjs` works with **allowlists** rather than naming unwanted tools, so the public repository never mentions any assistant or editor by name. It fails when:
- a tracked dot-path is not on the allowlist (`.github/workflows/`, `.github/ISSUE_TEMPLATE/`, `.github/pull_request_template.md`, `.gitignore`, `.gitattributes`, `.editorconfig`);
- a tracked file in the repository root is not on the allowlist (`README.md`, `LICENSE`, `CHANGELOG.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `THIRD_PARTY_NOTICES.md`, `package.json`, `package-lock.json`);
- a tracked top-level folder is not on the allowlist (`app`, `docs`, `fixtures`, `openspec`, `tests`, `tools`);
- a tracked file has extension `.ifc`, `.ifczip`, `.pdf`, `.3mf`, `.stl`, `.dxf` outside `fixtures/synthetic/` and `docs/images/`;
- a tracked file exceeds 5 MB, except the vendored `web-ifc.wasm` and pdf.js files (explicit allowlist);
- any commit message in the checked range contains a `Co-authored-by:` trailer.

`openspec/` is explicitly allowed (decided by the maintainer: specs are public and serve contributors).

### D5 Node instead of shell for tooling
`werkzeuge/vendor.sh` becomes `tools/vendor.mjs` so contributors on Windows can run every tool. Same for the repository check.

### D6 Community files
`CODE_OF_CONDUCT.md` uses Contributor Covenant 2.1 with a project contact address. `SECURITY.md` explains that the app runs locally and how to report a vulnerability privately (GitHub private vulnerability reporting). `CONTRIBUTING.md` covers setup, tests, commit style (English, imperative), the "never commit client data" rule and how to add a translation or profile.

## Risks / Trade-offs

- [Private data slips in through a later port step] → Local `pre-push` hook with the private denylist; review of every ported file in the port changes; check runs in CI on every push.
- [MPL-2.0 file is accidentally modified] → Vendored files are only copied by `tools/vendor.mjs`; CI compares their SHA-256 against `app/vendor/CHECKSUMS` so local edits fail the build.
- [Contact address in Code of Conduct and SECURITY.md is public] → Use a role address, not a personal one.

## Migration Plan

1. Create files locally, run `node tools/check-repo.mjs`, push the first commit to the empty GitHub repository.
2. Enable branch protection on `main` (CI must pass) and private vulnerability reporting.
3. Rollback: the repository is empty before this change; deleting and recreating it is possible until the first release.

## Open Questions

- Commit e-mail: the account's public address or the GitHub `noreply` address. Either satisfies the specs; decide before the first push.
- Contact address for Code of Conduct and security reports.
