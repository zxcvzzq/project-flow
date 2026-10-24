#!/usr/bin/env python3
"""轻量关键词检索器：仅检索指定知识目录中的文本/JSON，不联网，不做语义推断。

用法：
  python3 search-knowledge.py <目录> "权限 数据范围"
  python3 search-knowledge.py <目录> "timeout" --kind lesson --scope PROJECT
"""
import argparse, json
from pathlib import Path

EXTS = {".md", ".txt", ".json", ".yaml", ".yml"}

def main():
    p = argparse.ArgumentParser()
    p.add_argument("directory", type=Path)
    p.add_argument("query")
    p.add_argument("--kind")
    p.add_argument("--scope")
    p.add_argument("--limit", type=int, default=20)
    a = p.parse_args()
    terms = [x.lower() for x in a.query.split() if x.strip()]
    if not terms:
        p.error("query must contain at least one term")
    hits = []
    for f in a.directory.rglob("*"):
        if not f.is_file() or f.suffix.lower() not in EXTS: continue
        try: raw = f.read_text(encoding="utf-8")
        except Exception: continue
        if a.kind or a.scope:
            try: obj = json.loads(raw)
            except Exception: obj = {}
            if a.kind and obj.get("kind") != a.kind: continue
            if a.scope and obj.get("scope") != a.scope: continue
        low = raw.lower()
        count = sum(low.count(t) for t in terms)
        matched = [t for t in terms if t in low]
        if count:
            excerpt = " ".join(raw.split())[:360]
            hits.append((count, f, matched, excerpt))
    hits.sort(key=lambda x: (-x[0], str(x[1])))
    for score, f, matched, excerpt in hits[:max(1, a.limit)]:
        print(f"[score={score}] {f} | matched={','.join(matched)}")
        print(f"  {excerpt}")
    print(f"Results: {min(len(hits), max(1, a.limit))} shown / {len(hits)} matching files")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
