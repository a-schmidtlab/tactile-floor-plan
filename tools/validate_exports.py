#!/usr/bin/env python3
"""Validates sample exports written by tools/export-samples.mjs.

- IFC4: schema validation with IfcOpenShell (no errors allowed), one proxy per part,
  property set TFP_TactileModel on every tile, English presentation layers.
- DXF: ezdxf audit without errors, all expected layers present.

Usage:  pip install ifcopenshell ezdxf
        python tools/validate_exports.py [test-output/exports]
"""
import glob
import logging
import os
import sys

import ezdxf
import ifcopenshell
import ifcopenshell.validate

DXF_LAYERS = {"PLATE", "WALLS", "WINDOWS", "STAIRS", "TEXTURE", "BRAILLE", "ROOM_NAMES", "PLATES",
              "TILES_WET", "TILES_KITCHEN", "TILES_CIRCULATION", "TILES_LIVING", "TILES_SERVICE"}


def check_ifc(path):
    problems = []
    model = ifcopenshell.open(path)
    logger = ifcopenshell.validate.json_logger()
    ifcopenshell.validate.validate(model, logger)
    problems += [f"schema: {s.get('message', s)}" for s in logger.statements if s.get("level", logging.ERROR) >= logging.ERROR]
    proxies = model.by_type("IfcBuildingElementProxy")
    if not proxies:
        problems.append("no IfcBuildingElementProxy")
    for p in proxies:
        if p.ObjectType and p.ObjectType.startswith("Tile"):
            psets = [r.RelatingPropertyDefinition.Name for r in p.IsDefinedBy if r.is_a("IfcRelDefinesByProperties")]
            if "TFP_TactileModel" not in psets:
                problems.append(f"{p.Name}: property set TFP_TactileModel missing")
    for layer in model.by_type("IfcPresentationLayerAssignment"):
        if not layer.Name.startswith("TFP "):
            problems.append(f"unexpected layer {layer.Name}")
    return problems, len(proxies)


def check_dxf(path):
    doc = ezdxf.readfile(path)
    auditor = doc.audit()
    problems = [f"audit: {e.message}" for e in auditor.errors]
    missing = DXF_LAYERS - {layer.dxf.name for layer in doc.layers}
    if missing:
        problems.append(f"layers missing: {sorted(missing)}")
    return problems, len(doc.modelspace())


def main():
    folder = sys.argv[1] if len(sys.argv) > 1 else os.path.join("test-output", "exports")
    files = sorted(glob.glob(os.path.join(folder, "*.ifc")) + glob.glob(os.path.join(folder, "*.dxf")))
    if not files:
        print(f"no exports in {folder}; run node tools/export-samples.mjs first")
        return 2
    failed = 0
    for f in files:
        problems, count = check_ifc(f) if f.endswith(".ifc") else check_dxf(f)
        status = "ok  " if not problems else "FAIL"
        print(f"{status} {os.path.basename(f)} ({count} {'proxies' if f.endswith('.ifc') else 'entities'})")
        for p in problems[:10]:
            print(f"       {p}")
        failed += bool(problems)
    print(f"{len(files) - failed}/{len(files)} files valid")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
