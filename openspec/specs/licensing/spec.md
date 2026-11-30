# licensing Specification

## Purpose

Defines how the project is licensed and how third-party licenses are honoured: the MIT license of the project's own code with schmidtlab as the only copyright holder, complete notices for every bundled library, notices that travel with every distributed build, and byte-identical copies of components under file-level copyleft.

## Requirements

### Requirement: MIT license for project code
The repository SHALL contain a `LICENSE` file with the unmodified MIT license text and the copyright line `Copyright (c) 2026 schmidtlab`. No other copyright holder SHALL be named for the project's own code.

#### Scenario: License file present and correct
- **WHEN** the repository root is inspected
- **THEN** `LICENSE` exists, contains the MIT license text and names `schmidtlab` as the only copyright holder

#### Scenario: Package metadata matches
- **WHEN** `package.json` is read
- **THEN** its `license` field is `MIT` and its `author` field names `schmidtlab`

### Requirement: Third-party notices
The repository SHALL contain `THIRD_PARTY_NOTICES.md` listing every bundled third-party component with name, exact version, license identifier, source URL and the full license text (or the path to it under `app/vendor/`). For dual-licensed components the elected license SHALL be stated.

#### Scenario: Every vendored library is listed
- **WHEN** a file is present in `app/vendor/`
- **THEN** the component it belongs to is listed in `THIRD_PARTY_NOTICES.md` with a license text that exists in the repository

#### Scenario: Version drift is detected
- **WHEN** a pinned version in `package.json` differs from the version stated in `THIRD_PARTY_NOTICES.md`
- **THEN** the repository check fails and names the component

### Requirement: Notices travel with distributed builds
Every distributed build of the app SHALL include the project license and the third-party notices, readable without network access.

#### Scenario: Single-file build
- **WHEN** the single-file HTML build is opened in a browser
- **THEN** an "About / Licenses" view shows the MIT license and all third-party notices

#### Scenario: Banner in the build file
- **WHEN** the single-file HTML build is opened as text
- **THEN** its first comment names the project, the MIT license, the copyright holder and the repository URL

### Requirement: Unmodified copyleft components
Components under a file-level copyleft license (MPL-2.0) SHALL be shipped byte-identical to their published package files.

#### Scenario: Modified vendored file
- **WHEN** a vendored file's SHA-256 differs from the value recorded in `app/vendor/CHECKSUMS`
- **THEN** the repository check fails
