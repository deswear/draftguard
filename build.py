#!/usr/bin/env python3
"""Deterministic packager for DraftGuard Chrome (MV3) and Firefox Add-ons .zip bundles."""

from __future__ import annotations

import json
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
EXT_DIR = ROOT / "extension"
DIST_DIR = ROOT / "dist"

FORBIDDEN_TERM_RE = re.compile(r"\b(berkehan|argus|lingxi|jarvis|ing)\b", re.IGNORECASE)
FORBIDDEN_CODE_RE = re.compile(r"(<all_urls>|clickSendButton|auto_send|api/send)", re.IGNORECASE)


def collect_extension_files() -> list[Path]:
    files: list[Path] = []
    for p in sorted(EXT_DIR.rglob("*")):
        if not p.is_file():
            continue
        if p.name.startswith(".") or "__pycache__" in p.parts:
            continue
        files.append(p)
    return files


def validate_sources(files: list[Path]) -> None:
    manifest = json.loads((EXT_DIR / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["manifest_version"] == 3, "manifest_version must be 3"
    assert "<all_urls>" not in json.dumps(manifest), "<all_urls> is forbidden"
    assert manifest.get("permissions") == ["storage"], "permissions must stay minimal (storage only)"

    for fp in files:
        if fp.suffix.lower() not in {".js", ".mjs", ".css", ".html", ".json"}:
            continue
        txt = fp.read_text(encoding="utf-8")
        if fp.suffix.lower() == ".json":
            json.loads(txt)
        m_term = FORBIDDEN_TERM_RE.search(txt)
        assert not m_term, f"Forbidden term {m_term.group(0)!r} in {fp.relative_to(ROOT)}"
        m_code = FORBIDDEN_CODE_RE.search(txt)
        assert not m_code, f"Forbidden pattern {m_code.group(0)!r} in {fp.relative_to(ROOT)}"


def build_zip(out_path: Path, files: list[Path], manifest_override: dict | None = None) -> None:
    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for fp in files:
            arcname = fp.relative_to(EXT_DIR).as_posix()
            if manifest_override is not None and arcname == "manifest.json":
                zf.writestr(arcname, json.dumps(manifest_override, indent=2) + "\n")
            else:
                zf.write(fp, arcname)
    # Verify integrity
    with zipfile.ZipFile(out_path, "r") as zf:
        bad = zf.testzip()
        assert bad is None, f"Corrupt entry in {out_path.name}: {bad}"
        assert "manifest.json" in zf.namelist(), f"manifest.json missing in {out_path.name}"


def main() -> int:
    DIST_DIR.mkdir(parents=True, exist_ok=True)
    files = collect_extension_files()
    validate_sources(files)

    chrome_zip = DIST_DIR / "draftguard-chrome-mv3.zip"
    build_zip(chrome_zip, files)

    base_manifest = json.loads((EXT_DIR / "manifest.json").read_text(encoding="utf-8"))
    ff_manifest = dict(base_manifest)
    ff_manifest["browser_specific_settings"] = {
        "gecko": {
            "id": "draftguard@localfirst.tools",
            "strict_min_version": "142.0",
            "data_collection_permissions": {
                "required": ["none"],
                "optional": ["personalCommunications"],
            },
        }
    }
    # Firefox MV3 uses background.scripts cleanly alongside service_worker fallback
    ff_manifest["background"] = {
        "scripts": [
            "core/guard.js",
            "core/kb.js",
            "core/crm.js",
            "core/style.js",
            "core/providers.js",
            "background.js",
        ]
    }
    firefox_zip = DIST_DIR / "draftguard-firefox.zip"
    build_zip(firefox_zip, files, manifest_override=ff_manifest)

    print(f"BUILD_OK chrome={chrome_zip.name} ({chrome_zip.stat().st_size} B, {len(files)} files)")
    print(f"BUILD_OK firefox={firefox_zip.name} ({firefox_zip.stat().st_size} B, {len(files)} files)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
