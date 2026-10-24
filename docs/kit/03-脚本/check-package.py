#!/usr/bin/env python3
"""检查启动包自身的完整性，不要求目标项目是 Git 仓库。标准库实现。"""
import json, sys
from pathlib import Path

REQUIRED = [
    "README.md", "版本说明.md", "目标输入.md",
    "00-核心规范/协作铁律.md", "00-核心规范/动态调度与并行策略.md",
    "00-核心规范/安全与可信输入.md", "03-脚本/check-all.sh",
    "03-脚本/check-doc-system.py", "03-脚本/check-template-sync.py", "03-脚本/validate-knowledge.py",
    "03-脚本/search-knowledge.py", "03-脚本/knowledge-record.schema.json",
    "03-脚本/knowledge-record.example.json", "03-脚本/.agent-checks.example",
    "04-示例/多Agent基准任务.md", "02-工程模板/持续学习效果指标模板.md",
]

def main():
    base = Path(__file__).resolve().parents[1]
    errors=[]
    for rel in REQUIRED:
        p=base/rel
        if not p.is_file(): errors.append(f"缺少必需文件：{rel}")
    schema=base/"03-脚本/knowledge-record.schema.json"
    example=base/"03-脚本/knowledge-record.example.json"
    for p in (schema, example):
        if p.exists():
            try: json.loads(p.read_text(encoding="utf-8"))
            except Exception as e: errors.append(f"JSON 无法解析：{p.relative_to(base)}：{e}")
    # 检查 README 的相对 Markdown 链接是否存在；忽略锚点和外部链接。
    import re
    link_re=re.compile(r"!?\[[^\]]*\]\(([^)]+)\)")
    for p in base.rglob("*.md"):
        try: body=p.read_text(encoding="utf-8")
        except UnicodeError as e:
            errors.append(f"文件不是有效 UTF-8：{p.relative_to(base)}：{e}"); continue
        # 代码块/行内代码里的方括号不是链接：先剥掉，否则文档里演示语法会误报，甚至让检查器崩。
        body=re.sub(r"```.*?```|~~~.*?~~~","",body,flags=re.S)
        body=re.sub(r"`[^`\n]*`","",body)
        for target in link_re.findall(body):
            parts=target.strip().split()
            if not parts:
                errors.append(f"空链接目标：{p.relative_to(base)}"); continue
            target=parts[0].strip("<>")
            if not target or target.startswith(("http://","https://","mailto:","#","data:")): continue
            local=target.split("#",1)[0].split("?",1)[0]
            if local and not (p.parent/local).exists(): errors.append(f"失效相对链接：{p.relative_to(base)} -> {target}")
    for p in base.rglob("*.py"):
        try: p.read_text(encoding="utf-8")
        except UnicodeError as e: errors.append(f"Python 文件不是有效 UTF-8：{p.relative_to(base)}：{e}")
    if errors:
        for e in errors: print("FAIL:",e)
        print(f"启动包自检失败：{len(errors)} 项")
        return 1
    print(f"启动包自检通过：必需文件 {len(REQUIRED)} 项；Markdown 相对链接和 UTF-8 编码已检查。")
    print("注意：这不代表目标项目构建、测试、真实集成或安全审计已通过。")
    return 0
if __name__ == "__main__": raise SystemExit(main())
