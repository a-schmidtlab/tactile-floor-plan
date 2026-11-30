## ADDED Requirements

### Requirement: Single-file app
The project SHALL build one self-contained HTML file containing the complete app (code, worker, WebAssembly, PDF reader, language files, profiles, license and notices) that runs when opened from the local file system without a server.

#### Scenario: Double-click
- **WHEN** a user downloads `tactile-floor-plan.html` and opens it from disk in a current Chrome, Edge or Firefox
- **THEN** the full workflow including all exports works

### Requirement: Reproducible build
Building the same commit twice SHALL produce byte-identical output, and each release SHALL publish the SHA-256 checksum of the file.

#### Scenario: Verify download
- **WHEN** a user computes the SHA-256 of the downloaded file
- **THEN** it equals the checksum published in the release

### Requirement: Hosted version
The same file SHALL be served on the project's GitHub Pages site and behave identically to the downloaded file.

#### Scenario: Open hosted version
- **WHEN** a user opens the Pages URL
- **THEN** the app loads and works without further downloads after the initial page

### Requirement: Versioning
Releases SHALL follow Semantic Versioning. The version SHALL be shown in the About dialog and written into project files, IFC exports and 3MF metadata. Each release SHALL have a changelog entry.

#### Scenario: Version in export
- **WHEN** an IFC is exported with version 1.2.0
- **THEN** its application entity names Tactile Floor Plan 1.2.0

### Requirement: Supported browsers
The project SHALL support the two latest major versions of Chrome, Edge, Firefox and Safari on desktop; unsupported browsers SHALL see a message naming the missing feature instead of failing silently.

#### Scenario: Missing WebAssembly
- **WHEN** the app opens in a browser without WebAssembly support
- **THEN** a message explains that WebAssembly is required and lists supported browsers

#### Scenario: Safari from disk
- **WHEN** Safari blocks workers or WebAssembly for files opened from disk
- **THEN** the app names the restriction and points to the hosted version
