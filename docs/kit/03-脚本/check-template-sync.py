#!/usr/bin/env python3
"""Compare a start-package template tree with a project copy.

Usage:
  python3 03-脚本/check-template-sync.py <source-dir> <copy-dir>

Exit 0 only when every source file exists in the copy with identical bytes.
Extra files in the copy are reported as warnings (projects may add local files),
but missing/different source files are errors. This makes "completely identical"
claims checkable instead of manual.
"""
import hashlib
import sys
from pathlib import Path


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main() -> int:
    if len(sys.argv) != 3:
        print("usage: check-template-sync.py <source-dir> <copy-dir>", file=sys.stderr)
        return 2
    source, copy = Path(sys.argv[1]), Path(sys.argv[2])
    if not source.is_dir() or not copy.is_dir():
        print("ERROR: source and copy must both be directories", file=sys.stderr)
        return 2
    errors = []
    checked = 0
    source_files = sorted(
        p
        for p in source.rglob("*")
        if p.is_file()
        and p.name != ".DS_Store"
        and ".git" not in p.parts
        and "__pycache__" not in p.parts
        and p.suffix != ".pyc"
    )
    for src in source_files:
        rel = src.relative_to(source)
        dst = copy / rel
        checked += 1
        if not dst.is_file():
            errors.append(f"missing in copy: {rel}")
        elif digest(src) != digest(dst):
            errors.append(f"different: {rel}")
    extra = [
        p.relative_to(copy)
        for p in sorted(copy.rglob("*"))
        if p.is_file()
        and p.name != ".DS_Store"
        and ".git" not in p.parts
        and "__pycache__" not in p.parts
        and p.suffix != ".pyc"
        and not (source / p.relative_to(copy)).is_file()
    ]
    for rel in extra:
        print(f"WARN extra in copy: {rel}", file=sys.stderr)
    for error in errors:
        print(f"ERROR: {error}", file=sys.stderr)
    print(f"checked {checked} source file(s); {len(errors)} error(s); {len(extra)} extra file(s)")
    if errors:
        return 1
    print("source files are present and byte-identical in the copy")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
