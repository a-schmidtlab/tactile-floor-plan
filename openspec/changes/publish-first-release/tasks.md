# Tasks: Publish the first release

## 1. Build

- [x] 1.1 Port the private single-file bundler to `tools/build.mjs` (all modules, worker, WASM, pdf.js worker, i18n, profiles, LICENSE and notices inlined; banner comment; version injection; `SOURCE_DATE_EPOCH`); verify two builds are byte-identical
- [x] 1.2 Add CSP meta tag and browser feature check with message; verify the injected-script scenario and the missing-WebAssembly scenario (feature stubbed) in E2E
- [x] 1.3 Write version into About dialog, project files, IFC `IfcApplication` and 3MF metadata; verify by inspecting exports in a test

## 2. Privacy verification

- [x] 2.1 Extend the E2E test with request interception and storage inspection over the full workflow, for the `file://` build and a local Pages-like server; verify only allowed requests and `tfp:` storage keys
- [x] 2.2 Add an offline test: load hosted build, disable network, run workflow; verify all exports succeed
- [x] 2.3 Add the local-processing statement to step 1 (both languages) and README; verify presence in E2E

## 3. Release pipeline

- [x] 3.1 Add `.github/workflows/release.yml` (on tag `v*`: repo check, tests, double build, E2E on build in en/de, release with HTML + `.sha256` + notes from `CHANGELOG.md`, Pages deploy); verify with a pre-release tag (`v1.0.0-rc.2`; `v1.0.0-rc.1` stopped at the Pages deployment, fixed by giving the job read access to artifacts). The release itself is created from the workflow artifact with the project's account (CONTRIBUTING.md, "Releasing")
- [x] 3.2 Configure GitHub Pages (Actions source) and verify the hosted version passes the E2E smoke test against the live URL

## 4. Documentation

- [ ] 4.1 Write the full `README.md` per design D6 (no client names, images from public/synthetic models); verify link check passes and the quick start works on a clean machine following only the README
- [ ] 4.2 Write `docs/printing.md` and `docs/ifc-export-guide.md`; verify slicer steps against current Bambu Studio, OrcaSlicer and PrusaSlicer versions and note the tested versions
- [x] 4.3 Write `docs/troubleshooting.md` and `docs/index.md`; verify every warning code has a troubleshooting entry or a link (test enumerates codes)
- [x] 4.4 Final language and privacy review of all docs (English, no private terms, no tool mentions); verify `npm run check:repo` with private denylist and `tools/check-language.mjs` pass

## 5. First release

- [ ] 5.1 Update `CHANGELOG.md` for 1.0.0, bump version, tag `v1.0.0`; verify release assets, checksum and Pages are live
- [ ] 5.2 Download the release file on Windows, macOS and Linux, run the workflow on a public model and print one plate; verify fit of puzzle joints and readability of braille, record results in `docs/tested-models.md`
