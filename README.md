# Tactile Floor Plan

**Tactile Floor Plan** turns an architectural building model (IFC) into a **3D-printable tactile floor plan** for blind and partially sighted people. Per storey, it produces raised walls, room tiles with distinct surface textures, braille labels, and – for large buildings – print plates that join with puzzle connectors.

The app runs entirely in your web browser, offline, without installation. **Your files are processed on your computer and never uploaded.**

> **Beta (version 0.9).** The app works and is tested automatically, but not yet on every platform and printer, and the braille tables have not yet been reviewed by braille readers. Feedback is very welcome – please [open an issue](https://github.com/a-schmidtlab/tactile-floor-plan/issues).

![The app in step 4: room table with name, type and braille per room, preview of the tactile model of a small flat](docs/images/step-rooms.png)

## Get it

- **Download** [`tactile-floor-plan.html`](https://github.com/a-schmidtlab/tactile-floor-plan/releases/latest/download/tactile-floor-plan.html) from the [latest release](https://github.com/a-schmidtlab/tactile-floor-plan/releases/latest), save it, and open it with a double click in a current Chrome, Edge, Firefox or Safari. It is one file of about 2.3 MB and works without internet.
- **Or open the hosted version:** <https://a-schmidtlab.github.io/tactile-floor-plan/> – the same file, for computers where you cannot save files. It too processes everything on your computer.

Each release lists the SHA-256 checksum of the file, so that you can check your download.

## Quick start (5 minutes)

1. Open the app and drag an **IFC file** into the window (export it from Archicad, Revit, Vectorworks, Allplan, Bonsai or FreeCAD; see [docs/ifc-export-guide.md](docs/ifc-export-guide.md)). No model at hand? Use a public one, e.g. the files in [`tests/ifcfiles/public`](https://github.com/ThatOpen/engine_web-ifc/tree/main/tests/ifcfiles/public) of the web-ifc project.
2. **Choose the storey** and type a short braille title ("eg", "level 1"). Check the **regional profile** below the title: it decides the braille table and the room names the app recognises.
3. **Align** the model (rotation, scale 1:100, crop if the building is large).
4. **Check the rooms**: names, room types (they decide the texture) and braille texts.
5. Optionally add **guide paths** (walking routes).
6. **Split into plates** if the model is larger than your printer's bed.
7. **Export** the 3MF for your slicer and the **legend**, and save the project.

The [user guide](docs/user-guide.md) explains every step with screenshots, [docs/printing.md](docs/printing.md) the printing.

> **Braille must be proof-read by a braille reader before a model is used, and every tactile model should be tried out by the people it is made for before it is printed in quantity.** The braille tables of this app have not yet been reviewed by braille readers; the app says so wherever braille is shown.

## Features

- Reads **IFC2x3 and IFC4** from common BIM tools, including models with proxies, split composite elements, millimetre units and survey-point offsets.
- Per storey: horizontal **section** at 1.10 m, walls, low walls for windows and parapets, doors as gaps, stair treads as ribs, raised zones with their own floor level.
- **Room tiles** as separate printable parts with a texture per room type (dots, diagonal grooves, longitudinal grooves, smooth) and a colour.
- **Braille labels** and title: German Basisschrift or English UEB (uncontracted), dimension presets DIN 32976, ADA 2010 or NLS Specification 800, abbreviations for small rooms, visual check as Unicode braille.
- **Regional profiles** for room names (German, English, Dutch, Norwegian, Swedish), layer and classification rules (DIN 276, NL-SfB, keywords) and printers; your own profiles, rule sets and abbreviations can be saved and shared as files.
- **Guide paths** drawn by hand or imported from a layer of a PDF floor plan.
- **Print plates** with automatic cut proposal and puzzle joints, for any printer bed.
- **Exports**: 3MF (multi-colour, one part per room), STL, IFC4 (model size or original position, to continue in your BIM tool), DXF, legend as text and HTML; project files to continue later.
- Interface in **English and German**, usable with keyboard and screen reader ([accessibility](docs/accessibility.md)).

## Inputs and outputs

| In | Out |
|---|---|
| IFC2x3, IFC4 (`.ifc`) | 3MF, STL (ZIP) for printing |
| PDF with layers (guide paths, optional) | IFC4, DXF for CAD |
| Project file (`.tfp.json`) | legend (`.txt`, `.html`), project file |
| Profile and rule set files (`.json`) | profile file (`.tfp-profile.json`) |

The formats are described in [docs/file-formats.md](docs/file-formats.md).

## Limitations

- Only uncontracted braille; the braille tables are not yet reviewed.
- Rooms are taken from `IfcSpace`; without spaces they are derived from walls, which merges open-plan areas.
- Sloped roofs, dormers and split levels need manual corrections in step 3.
- The known technical limitations are listed in [docs/methods.md](docs/methods.md#known-limitations).

## Privacy

The app makes no network requests after it has loaded: no analytics, no fonts or scripts from other servers, no cookies. Settings are kept in your browser's local storage on your computer. A Content-Security-Policy in the file forbids loading anything from elsewhere, and the browser test of every release checks that no request leaves the page.

## Documentation

All documents are listed in [docs/index.md](docs/index.md). The most important:

| Document | Content |
|---|---|
| [docs/user-guide.md](docs/user-guide.md) | the seven steps of the app, with screenshots |
| [docs/printing.md](docs/printing.md) | slicer, settings, colours, assembling plates |
| [docs/ifc-export-guide.md](docs/ifc-export-guide.md) | what the app needs from an IFC file |
| [docs/troubleshooting.md](docs/troubleshooting.md) | common problems and every message of the app |
| [docs/tactile-design.md](docs/tactile-design.md) | design rules of the tactile model: heights, textures, braille, scale |
| [docs/braille.md](docs/braille.md) | braille tables, labels, dimension presets with sources, review status |
| [docs/profiles.md](docs/profiles.md) | regional profiles, room-type and classification rules, printers, file formats |
| [docs/accessibility.md](docs/accessibility.md) | keyboard, screen reader and contrast support of the app |
| [docs/translating.md](docs/translating.md) | adding an interface language |
| [docs/methods.md](docs/methods.md) | how the app computes the model, step by step, with all rules and known limitations |
| [docs/file-formats.md](docs/file-formats.md) | 3MF, STL, IFC4, DXF, legend and project file |
| [docs/tested-models.md](docs/tested-models.md) | public test models and results |
| [docs/architecture.md](docs/architecture.md) | code structure, data flow, worker protocol, build, testing (for developers) |

## Development

```bash
git clone https://github.com/a-schmidtlab/tactile-floor-plan.git
cd tactile-floor-plan
npm ci
npm test              # unit and scenario tests
npm run build         # dist/tactile-floor-plan.html
```

During development, serve the repository folder with any static web server (for example `python3 -m http.server`) and open <http://localhost:8000/app/>. Development follows the specifications and change plans in [`openspec/`](openspec/). Contributions are welcome – printers, room names of your language, layer rules of your office standard, braille reviews; see [CONTRIBUTING.md](CONTRIBUTING.md).

## Acknowledgements

Thanks to Jörk Finkbeiner, Tjasa Kogovsek and Alena Jacobs of Partner&Partner for the initial impulse for this project. <!-- lang-ok: names --> <!-- denylist-exception: acknowledgement -->

## License

[MIT](LICENSE) © 2026 schmidtlab. Bundled third-party libraries keep their own licenses, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
