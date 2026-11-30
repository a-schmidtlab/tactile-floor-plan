## ADDED Requirements

### Requirement: Local processing only
All files the user opens (IFC, PDF, project, profile) SHALL be processed in the browser on the user's device. The app SHALL NOT transmit file contents, derived data or usage data to any server.

#### Scenario: Network audit during full workflow
- **WHEN** the end-to-end test runs the full workflow with request interception
- **THEN** no request leaves the page except the initial document load, and all others use `blob:` or `data:` URLs

### Requirement: No external resources
The app SHALL NOT load fonts, scripts, styles, images or WebAssembly from external origins, and SHALL declare a Content-Security-Policy that forbids them.

#### Scenario: Offline after load
- **WHEN** the network is disconnected after opening the hosted version
- **THEN** loading a model and exporting all formats still work

#### Scenario: Injected external script
- **WHEN** a test injects a `<script src="https://example.org/x.js">` into the running page
- **THEN** the browser blocks it due to the Content-Security-Policy

### Requirement: No tracking
The app and the hosted site SHALL contain no analytics, telemetry, cookies or fingerprinting. Settings SHALL be stored only in the browser's local storage on the user's device.

#### Scenario: Storage inspection
- **WHEN** a user inspects browser storage after a session
- **THEN** only local-storage entries with the `tfp:` prefix exist and no cookies are set

### Requirement: Stated privacy
The start screen and README SHALL state that files are processed locally and never uploaded.

#### Scenario: Start screen
- **WHEN** the app starts
- **THEN** step 1 shows the local-processing statement next to the file picker
