#!/usr/bin/env python3
"""Validate standard documentation metadata, required sections, and local links."""
import argparse
import json
import re
import sys
from pathlib import Path
from urllib.parse import unquote


REQUIRED = {"title", "doc_type", "maintenance_mode", "status", "owner", "audience", "source_of_truth", "last_verified", "verified_against"}
DOC_TYPES = {"index", "requirement", "design", "current-state", "contract", "guide", "decision", "record", "evidence"}
MAINTENANCE_MODES = {"manual", "generated", "evidence"}
STATUSES = {"active", "needs-verification", "deprecated", "archived"}
SECTIONS = {
    "index": ["适用范围", "快速导航", "当前状态", "权威来源", "文档检查"],
    "requirement": ["背景与目标", "范围与非目标", "验收标准", "约束与假设", "来源", "状态"],
    "current-state": ["摘要", "范围与口径", "当前事实", "已知差异或限制", "来源与验证"],
    "design": ["背景与目标", "非目标", "方案与边界", "取舍", "未决问题", "来源"],
    "contract": ["适用双方", "输入", "输出", "错误与失败语义", "兼容性", "验证"],
    "guide": ["适用条件", "前置条件", "步骤", "验证结果", "故障处理", "回滚或清理"],
    "decision": ["状态", "背景", "决策", "备选方案与代价", "影响", "复核条件"],
    "record": ["场景与包版本", "当前问题与证据", "建议变更", "试用结果与适用边界", "兼容性与迁移", "评审结论"],
    "evidence": ["目标", "基准提交与环境", "命令", "结果与退出码", "日志位置", "未覆盖项"],
}
LEGACY_LESSON_REQUIRED = [
    "成熟度",
    "作用域",
    "状态",
    "主题标签",
    "责任人",
    "创建时间 / 最后复核时间 / 下次复核条件",
    "来源问题 / 任务 / 提交 / 版本",
]
LINK_RE = re.compile(r"!?\[[^\]]*\]\(([^)]+)\)")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def parse_frontmatter(text: str):
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        return None, "missing YAML front matter at file start"
    try:
        end = next(i for i in range(1, len(lines)) if lines[i].strip() == "---")
    except StopIteration:
        return None, "unterminated YAML front matter"
    data = {}
    for number, line in enumerate(lines[1:end], 2):
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        if ":" not in line:
            return None, f"invalid front matter line {number}"
        key, value = line.split(":", 1)
        key, value = key.strip(), value.strip()
        if not key or key in data:
            return None, f"empty or duplicate metadata key on line {number}"
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        data[key] = value
    return (data, "\n".join(lines[end + 1:]))


def is_legacy_lesson(path: Path) -> bool:
    """经批准的例外：06-通用经验/LESSON-*.md 使用固定粗体字段，而非 YAML。"""
    return path.parent.name == "06-通用经验" and path.name.startswith("LESSON-")


def validate_legacy_lesson(path: Path, text: str) -> list[str]:
    errors = []
    for key in LEGACY_LESSON_REQUIRED:
        if not re.search(rf"^-\s*{re.escape(key)}[：:]", text, re.MULTILINE):
            errors.append(f"{path}: legacy lesson missing field '{key}'")
    return errors


def strip_fenced_code(text: str) -> str:
    """把 fenced code block（``` / ~~~）的内容清空，保留行数。

    否则代码块里出现的示例标题（例如在模板里演示 `## 验收标准`）会被当成真章节，
    出现"章节假绿"：文档实际没写，检查器却放过（AUD24-16）。
    """
    out: list[str] = []
    fence: str | None = None
    for line in text.splitlines():
        match = re.match(r"^\s{0,3}(`{3,}|~{3,})", line)
        if fence is None:
            if match:
                fence = match.group(1)[0]
                out.append("")
            else:
                out.append(line)
        else:
            if match and match.group(1)[0] == fence:
                fence = None
            out.append("")
    return "\n".join(out)


def strip_inline_code(text: str) -> str:
    """去掉行内代码（`...`），避免文档里演示链接语法时被当成真链接。"""
    return re.sub(r"`[^`\n]*`", "", text)


def check_links(path: Path, body: str) -> list[str]:
    errors = []
    # 代码块与行内代码里的方括号不是链接：先统一剥离。
    body = strip_inline_code(strip_fenced_code(body))
    for raw in LINK_RE.findall(body):
        parts = raw.strip().split()
        if not parts:
            # `[x]( )`：目标为空。旧实现直接 parts[0]，会抛 IndexError 让整个检查器崩掉。
            errors.append(f"{path}: empty link target")
            continue
        target = parts[0].strip("<>")
        if not target or target.startswith(("http://", "https://", "mailto:", "#", "data:")):
            continue
        local = unquote(target.split("#", 1)[0].split("?", 1)[0])
        if local and not (path.parent / local).exists():
            errors.append(f"{path}: broken local link '{target}'")
    return errors


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("docs_dir", type=Path, help="project docs directory")
    parser.add_argument("--all", action="store_true", help="check every Markdown file, not just managed_docs")
    args = parser.parse_args()
    root = args.docs_dir
    if not root.is_dir():
        print(f"ERROR: docs directory not found: {root}", file=sys.stderr)
        return 2
    config_path = root / ".doc-system.json"
    allow_empty = False
    if args.all:
        # 显式全量模式：不依赖配置；空目录仍会在下面报“checked 0”错误。
        files = sorted(root.rglob("*.md"))
    else:
        if not config_path.exists():
            print(
                "ERROR: .doc-system.json not found; refusing to guess. "
                "Create the config or pass --all explicitly.",
                file=sys.stderr,
            )
            return 2
        try:
            config = json.loads(config_path.read_text(encoding="utf-8"))
            managed = config.get("managed_docs")
            allow_empty = config.get("allow_empty_managed_docs", False)
            if not isinstance(managed, list) or not all(isinstance(item, str) for item in managed):
                raise ValueError("managed_docs must be an array of relative paths")
            if not isinstance(allow_empty, bool):
                raise ValueError("allow_empty_managed_docs must be true or false")
        except (json.JSONDecodeError, OSError, ValueError) as error:
            print(f"ERROR: invalid {config_path}: {error}", file=sys.stderr)
            return 2
        if not managed and not allow_empty:
            print(
                "ERROR: managed_docs is empty. "
                "Set allow_empty_managed_docs to true only if the empty list is intentional.",
                file=sys.stderr,
            )
            return 2
        files = [root / path for path in managed]
    if not files and not allow_empty:
        print("ERROR: no documents selected for checking.", file=sys.stderr)
        return 2
    errors = []
    checked = 0
    for path in files:
        try:
            resolved = path.resolve(strict=True)
            resolved.relative_to(root.resolve())
        except (OSError, ValueError):
            errors.append(f"{path}: managed file missing or escapes docs directory")
            continue
        if not path.is_file() or path.suffix.lower() != ".md":
            errors.append(f"{path}: managed entry must be a Markdown file")
            continue
        checked += 1
        text = path.read_text(encoding="utf-8")
        if is_legacy_lesson(path):
            errors.extend(validate_legacy_lesson(path, text))
            errors.extend(check_links(path, text))
            continue
        metadata, body = parse_frontmatter(text)
        if metadata is None:
            errors.append(f"{path}: {body}")
            continue
        for key in sorted(REQUIRED - metadata.keys()):
            errors.append(f"{path}: missing metadata field '{key}'")
        for key in sorted(REQUIRED & metadata.keys()):
            if not metadata[key].strip():
                errors.append(f"{path}: empty metadata field '{key}'")
        if metadata.get("doc_type") not in DOC_TYPES:
            errors.append(f"{path}: invalid doc_type '{metadata.get('doc_type', '')}'")
        if metadata.get("maintenance_mode") not in MAINTENANCE_MODES:
            errors.append(f"{path}: invalid maintenance_mode '{metadata.get('maintenance_mode', '')}'")
        if metadata.get("status") not in STATUSES:
            errors.append(f"{path}: invalid status '{metadata.get('status', '')}'")
        if not DATE_RE.match(metadata.get("last_verified", "")):
            errors.append(f"{path}: last_verified must use YYYY-MM-DD")
        verified_against = metadata.get("verified_against", "").strip()
        if (
            metadata.get("doc_type") in {"current-state", "contract"}
            and metadata.get("status") == "active"
            and verified_against.lower() in {"not-version-bound", "unknown", "pending", "tbd"}
        ):
            errors.append(
                f"{path}: active {metadata.get('doc_type')} must bind verified_against "
                "to a commit/tag/schema version, not a placeholder"
            )
        # 章节识别前先去掉代码块内容：否则模板示例里的 "## 验收标准" 会算成真章节（AUD24-16）。
        section_body = strip_fenced_code(body)
        for section in SECTIONS.get(metadata.get("doc_type"), []):
            if not re.search(rf"^##\s+{re.escape(section)}\s*$", section_body, re.MULTILINE):
                errors.append(f"{path}: missing required section '## {section}'")
        if metadata.get("maintenance_mode") == "generated":
            for section in ["生成来源", "生成命令", "更新方式"]:
                if not re.search(rf"^##\s+{re.escape(section)}\s*$", section_body, re.MULTILINE):
                    errors.append(f"{path}: generated document missing section '## {section}'")
        if metadata.get("status") == "deprecated":
            replaced_by = metadata.get("replaced_by", "").strip()
            if not replaced_by:
                errors.append(f"{path}: deprecated document must set replaced_by to a local path or URL")
            else:
                for target in re.split(r"[,;]\s*|\s+", replaced_by):
                    target = target.strip()
                    if not target:
                        continue
                    if target.startswith(("http://", "https://")):
                        continue
                    local_target = unquote(target.split("#", 1)[0].split("?", 1)[0])
                    if local_target and not (path.parent / local_target).exists():
                        errors.append(f"{path}: replaced_by target does not exist: {target}")
        errors.extend(check_links(path, body))
    for error in errors:
        print("ERROR:", error)
    print(f"Checked {checked} document(s); {len(errors)} error(s).")
    if allow_empty and checked == 0:
        print("Managed document list is empty (explicitly allowed by allow_empty_managed_docs).")
    if not errors:
        print("Documentation structure and local links are valid.")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
