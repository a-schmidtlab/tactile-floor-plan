# Tactile Floor Plan

**Tactile Floor Plan** turns an architectural building model (IFC) into a **3D-printable tactile floor plan** for blind and partially sighted people. Per storey, it produces raised walls, room tiles with distinct surface textures, braille labels, and — for large buildings — print plates that join with puzzle connectors.

The app runs entirely in your web browser, offline, without installation. **Your files are processed on your computer and never uploaded.**

> **Status: porting in progress.** This repository is the public, English successor of a tool that has been used in practice to produce tactile models of residential buildings. The code is being ported step by step; the first release will be announced in the [changelog](CHANGELOG.md). Until then there is nothing to download yet.

## What it will do

- Read IFC2x3 and IFC4 models from Archicad, Revit, Vectorworks, Allplan, BlenderBIM/Bonsai and others.
- Cut a floor plan per storey and abstract it into a tactile model: walls, windows, doors as gaps, stair ribs, one tile per room with a texture per room type, braille labels, an orientation chamfer and a braille title.
- Split large storeys into plates that fit your printer, with puzzle joints placed away from walls, stairs and braille.
- Export **3MF** (multi-colour, one part per room), **STL**, **IFC4** (to continue in your BIM tool) and **DXF**, plus a legend.
- Interface in English and German; braille tables and room-type rules for several regions.

## Important

Braille must be proof-read by a braille reader before a model is used, and every tactile model should be tried out by the people it is made for before it is printed in quantity.

## Documentation

| Document | Content |
|---|---|
| [docs/user-guide.md](docs/user-guide.md) | the seven steps of the app, with screenshots |
| [docs/tactile-design.md](docs/tactile-design.md) | design rules of the tactile model: heights, textures, braille, scale |
| [docs/braille.md](docs/braille.md) | braille tables, labels, dimension presets with sources, review status |
| [docs/profiles.md](docs/profiles.md) | regional profiles, room-type and classification rules, printers, file formats |
| [docs/accessibility.md](docs/accessibility.md) | keyboard, screen reader and contrast support of the app |
| [docs/translating.md](docs/translating.md) | adding an interface language |
| [docs/methods.md](docs/methods.md) | how the app computes the model, step by step, with all rules and known limitations |
| [docs/file-formats.md](docs/file-formats.md) | 3MF, STL, IFC4, DXF, legend and project file |
| [docs/tested-models.md](docs/tested-models.md) | public test models and results |
| [docs/architecture.md](docs/architecture.md) | code structure, data flow, worker protocol, testing (for developers) |

## Planning

Development follows the specifications and change plans in [`openspec/`](openspec/). Contributions are welcome, see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © 2026 schmidtlab. Bundled third-party libraries keep their own licenses, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
