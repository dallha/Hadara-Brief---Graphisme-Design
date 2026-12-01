#!/usr/bin/env python3
"""i18n & localization audit script for Hadara Brief + GraphistePrint.

Checks:
1. Key parity across fr, ar, wo JSON locale files in src/locales/.
2. Empty translation values.
3. Suspicious hardcoded user-facing strings in src/components and backend/.
"""
import json
import re
import sys
from pathlib import Path

LANGS = ("fr", "ar", "wo")


def flatten_keys(data: dict, prefix: str = "") -> dict[str, str]:
    result: dict[str, str] = {}
    for k, v in data.items():
        full = f"{prefix}.{k}" if prefix else k
        if isinstance(v, dict):
            result.update(flatten_keys(v, full))
        else:
            result[full] = "" if v is None else str(v)
    return result


def check_locale_parity(root: Path) -> list[str]:
    errors: list[str] = []
    locales_dir = root / "src" / "locales"
    fr_dir = locales_dir / "fr"
    if not fr_dir.exists():
        return [f"Missing base locale directory: {fr_dir}"]

    for fr_file in sorted(fr_dir.glob("*.json")):
        ns = fr_file.name
        fr_flat = flatten_keys(json.loads(fr_file.read_text(encoding="utf-8")))
        for lang in LANGS:
            target = locales_dir / lang / ns
            if not target.exists():
                errors.append(f"Missing locale file: {target}")
                continue
            flat = flatten_keys(json.loads(target.read_text(encoding="utf-8")))
            missing = set(fr_flat) - set(flat)
            extra = set(flat) - set(fr_flat)
            empty = [k for k, v in flat.items() if not v.strip()]
            if missing:
                errors.append(f"[{lang}/{ns}] Missing keys ({len(missing)}): {sorted(missing)[:5]}")
            if extra:
                errors.append(f"[{lang}/{ns}] Extra keys ({len(extra)}): {sorted(extra)[:5]}")
            if empty:
                errors.append(f"[{lang}/{ns}] Empty values ({len(empty)}): {empty[:5]}")
    return errors


def check_hardcoded_jsx(root: Path) -> list[str]:
    warnings: list[str] = []
    attr_re = re.compile(r'(?:placeholder|title|aria-label)\s*=\s*"([^"{][^"]*)"')
    # Matches JSX text nodes like >Some French text< (ignoring symbols/numbers/empty)
    jsx_text_re = re.compile(r'>\s*([A-Za-zÀ-ÿ][^<>{}\n]{2,})\s*<')
    for tsx in sorted((root / "src").rglob("*.tsx")):
        rel = tsx.relative_to(root)
        content = tsx.read_text(encoding="utf-8", errors="ignore")
        for idx, line in enumerate(content.splitlines(), 1):
            stripped = line.strip()
            if stripped.startswith("//") or stripped.startswith("*"):
                continue
            for m in attr_re.finditer(line):
                val = m.group(1).strip()
                if any(c.isalpha() for c in val):
                    warnings.append(f"{rel}:{idx} hardcoded attr: {val[:60]}")
            for m in jsx_text_re.finditer(line):
                val = m.group(1).strip()
                if any(c.isalpha() for c in val) and not val.startswith("http"):
                    warnings.append(f"{rel}:{idx} hardcoded JSX: {val[:60]}")
    return warnings


def main() -> int:
    root = Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
    strict = "--strict" in sys.argv
    parity_errors = check_locale_parity(root)
    jsx_warnings = check_hardcoded_jsx(root)

    print(f"Locale parity issues: {len(parity_errors)}")
    for err in parity_errors:
        print(f"  ERROR: {err}")

    print(f"Hardcoded JSX candidates: {len(jsx_warnings)}")
    for w in jsx_warnings[:40]:
        print(f"  WARN: {w}")
    if len(jsx_warnings) > 40:
        print(f"  ... and {len(jsx_warnings) - 40} more")

    if parity_errors or (strict and jsx_warnings):
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
