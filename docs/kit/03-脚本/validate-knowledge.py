#!/usr/bin/env python3
"""基础知识记录校验器（Python 标准库，无第三方依赖）。

用法：
  python3 validate-knowledge.py <目录>
  python3 validate-knowledge.py <目录> --strict

扫描 .json 文件，检查必要字段、ID 唯一性、引用 ID、猜测/成熟度标记和敏感内容的明显模式。
这不是完整 JSON Schema 校验器或秘密扫描器；输出必须结合人工审查。
"""
import argparse, json, re, sys
from pathlib import Path

REQUIRED = ["id", "kind", "title", "status", "scope", "created_at", "created_by", "summary", "evidence"]
KINDS = {"issue", "lesson", "knowledge", "rule", "attempt"}
SCOPES = {"TASK", "MODULE", "PROJECT", "ORG", "GLOBAL"}
MATURITY = {"E0_CANDIDATE", "E1_EVIDENCED", "E2_VALIDATED", "E3_APPROVED_RULE"}
ID_RE = re.compile(r"^(ISSUE|LESSON|KNOWLEDGE|RULE|ATTEMPT)-[A-Za-z0-9._-]+$")
SECRET_PATTERNS = [
    re.compile(r"(?i)\b(api[_-]?key|access[_-]?token|client[_-]?secret|password)\s*[:=]\s*['\"]?[A-Za-z0-9_./+=-]{8,}"),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")
]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("directory", type=Path)
    ap.add_argument("--strict", action="store_true", help="把所有警告升级为失败")
    args = ap.parse_args()
    if not args.directory.exists():
        print(f"ERROR: directory not found: {args.directory}", file=sys.stderr); return 2
    files = sorted(f for f in args.directory.rglob("*.json") if f.name != "knowledge-record.schema.json" and not f.name.endswith(".schema.json"))
    if not files:
        print("INFO: no .json records found; nothing to validate."); return 0
    errors, warnings, records = [], [], {}
    for f in files:
        try:
            obj = json.loads(f.read_text(encoding="utf-8"))
        except Exception as e:
            errors.append(f"{f}: invalid JSON: {e}"); continue
        if not isinstance(obj, dict):
            errors.append(f"{f}: top-level JSON must be an object"); continue
        for k in REQUIRED:
            if k not in obj or obj[k] in ("", None, []):
                errors.append(f"{f}: missing/empty required field '{k}'")
        rid = obj.get("id")
        if rid:
            if not ID_RE.match(str(rid)): errors.append(f"{f}: invalid id format: {rid}")
            if rid in records: errors.append(f"{f}: duplicate id {rid}; first seen in {records[rid]}")
            records[rid] = f
        if obj.get("kind") not in KINDS: errors.append(f"{f}: invalid kind")
        if obj.get("scope") not in SCOPES: errors.append(f"{f}: invalid scope")
        if obj.get("maturity") and obj["maturity"] not in MATURITY: errors.append(f"{f}: invalid maturity")
        if obj.get("kind") == "rule" and obj.get("status") == "APPROVED" and not obj.get("approved_by"):
            errors.append(f"{f}: approved rule requires approved_by")
        if obj.get("kind") == "lesson" and obj.get("maturity") == "E2_VALIDATED" and not obj.get("verification"):
            errors.append(f"{f}: validated lesson requires verification evidence")
        if obj.get("kind") == "lesson" and obj.get("maturity") == "E3_APPROVED_RULE":
            errors.append(f"{f}: use kind=rule for approved rules; lessons cannot impersonate rules")
        blob = json.dumps(obj, ensure_ascii=False)
        for pat in SECRET_PATTERNS:
            if pat.search(blob):
                warnings.append(f"{f}: possible secret detected; inspect and redact immediately")
                break
        if obj.get("hypotheses") and obj.get("maturity") in {"E2_VALIDATED", "E3_APPROVED_RULE"}:
            if not obj.get("verification"):
                errors.append(f"{f}: hypotheses exist at validated maturity but verification is empty")
        for ref in obj.get("related_ids", []):
            if not isinstance(ref, str): errors.append(f"{f}: related_ids must contain strings")
    known = set(records)
    for f in files:
        try: obj = json.loads(f.read_text(encoding="utf-8"))
        except Exception: continue
        for ref in obj.get("related_ids", []):
            if ref not in known: warnings.append(f"{f}: related ID not found locally: {ref}")
    for m in errors: print("ERROR:", m)
    for m in warnings: print("WARN :", m)
    print(f"Summary: {len(files)} files, {len(records)} IDs, {len(errors)} errors, {len(warnings)} warnings.")
    return 1 if errors or (args.strict and warnings) else 0

if __name__ == "__main__":
    raise SystemExit(main())
