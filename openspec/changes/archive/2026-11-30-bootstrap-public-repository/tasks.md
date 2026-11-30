# Tasks: Bootstrap the public repository

## 1. Repository scaffold

- [x] 1.1 Configure local git identity for this repository (`user.name` = `a-schmidtlab`, e-mail per design open question); verify with `git config --local -l`
- [x] 1.2 Add `.gitignore` (models, PDFs, outputs, `node_modules/`, `fixtures/public/`, `dist/`), `.editorconfig`, `.gitattributes` (LF; `*.wasm binary`); verify `git check-ignore` on a sample `.ifc` file
- [x] 1.3 Add `package.json` (`name: tactile-floor-plan`, `license: MIT`, `author: schmidtlab`, `type: module`, `engines.node >= 22`, pinned devDependencies taken over from the private repo); verify `npm install` succeeds

## 2. Licensing

- [x] 2.1 Add `LICENSE` (MIT, `Copyright (c) 2026 schmidtlab`); verify text against the SPDX MIT template
- [x] 2.2 Port `werkzeuge/vendor.sh` to `tools/vendor.mjs`, fixing the missing JSTS license copy and writing `app/vendor/CHECKSUMS` (SHA-256); verify by running it and checking that `jsts.LICENSE_EDLv1.txt` and `jsts.LICENSE_EPLv1.txt` exist
- [x] 2.3 Write `THIRD_PARTY_NOTICES.md` (component, version, license, elected license for JSTS, source URL, path to license text); verify every file in `app/vendor/` is covered

## 3. Repository check

- [x] 3.1 Implement `tools/check-repo.mjs` with the rules of the `repository-hygiene` and `licensing` specs (path allowlist, model files, size limit with allowlist, co-author trailers, vendor checksums, notice/version drift, optional `TFP_PRIVATE_DENYLIST`); add `npm run check:repo`
- [x] 3.2 Add `tests/tools/check-repo.test.mjs` that runs the check against temporary git repositories for each violation type; verify `node --test tests/tools/` passes
- [x] 3.3 Add a sample `pre-push` hook in `tools/hooks/pre-push` and document its installation in `CONTRIBUTING.md`; verify it blocks a push in a scratch repository containing a denylisted term

## 4. Community files and CI

- [x] 4.1 Add `README.md` stub (purpose, status "porting in progress", license), `CHANGELOG.md` (Keep a Changelog, `Unreleased`), `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1); verify all links resolve with `npm run check:links` (offline check of relative links, also in CI)
- [x] 4.2 Add `.github/ISSUE_TEMPLATE/` (bug report with "which IFC exporter / version" field and an explicit warning not to upload private models, feature request, translation, profile request) and `.github/pull_request_template.md`; verify all forms parse and are structurally valid (js-yaml check) and the contact link is recognised by GitHub
- [x] 4.3 Add `.github/workflows/ci.yml` (Node 22, `npm ci`, `npm run check:repo`, `npm test` when present); verify the workflow is green on the first push

## 5. First push

- [x] 5.1 Run `npm run check:repo` with the private denylist locally, then push `main` to `https://github.com/a-schmidtlab/tactile-floor-plan`; verify CI passes on GitHub
- [x] 5.2 Enable branch protection for `main` (required CI check) and private vulnerability reporting; verify in repository settings
