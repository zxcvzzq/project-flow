#!/usr/bin/env python3
"""启动包辅助工具的最小回归测试：python3 -m unittest discover -s 03-脚本/tests -v"""
import json, subprocess, sys, tempfile, unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
VALIDATOR=ROOT/"03-脚本/validate-knowledge.py"
CHECKER=ROOT/"03-脚本/check-package.py"
DOC_CHECKER=ROOT/"03-脚本/check-doc-system.py"
SYNC=ROOT/"03-脚本/check-template-sync.py"
EXAMPLE=ROOT/"03-脚本/knowledge-record.example.json"

class ToolingTests(unittest.TestCase):
    def test_package_checker_passes(self):
        r=subprocess.run([sys.executable,str(CHECKER)],capture_output=True,text=True)
        self.assertEqual(r.returncode,0,r.stdout+r.stderr)
    def test_valid_example_passes(self):
        with tempfile.TemporaryDirectory() as d:
            obj=json.loads(EXAMPLE.read_text(encoding="utf-8"))
            (Path(d)/"record.json").write_text(json.dumps(obj),encoding="utf-8")
            r=subprocess.run([sys.executable,str(VALIDATOR),d],capture_output=True,text=True)
            self.assertEqual(r.returncode,0,r.stdout+r.stderr)
    def test_invalid_record_fails(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d)/"bad.json").write_text('{"id":"wrong","kind":"nope"}',encoding="utf-8")
            r=subprocess.run([sys.executable,str(VALIDATOR),d],capture_output=True,text=True)
            self.assertEqual(r.returncode,1,r.stdout+r.stderr)
            self.assertIn("ERROR:",r.stdout)
    def test_duplicate_ids_fail(self):
        with tempfile.TemporaryDirectory() as d:
            obj=json.loads(EXAMPLE.read_text(encoding="utf-8"))
            (Path(d)/"a.json").write_text(json.dumps(obj),encoding="utf-8")
            (Path(d)/"b.json").write_text(json.dumps(obj),encoding="utf-8")
            r=subprocess.run([sys.executable,str(VALIDATOR),d],capture_output=True,text=True)
            self.assertEqual(r.returncode,1,r.stdout+r.stderr)
            self.assertIn("duplicate id",r.stdout)
    def test_nonexistent_directory_has_usage_error(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"missing"
            r=subprocess.run([sys.executable,str(VALIDATOR),str(p)],capture_output=True,text=True)
            self.assertEqual(r.returncode,2,r.stdout+r.stderr)

    def run_doc(self, docs: Path):
        return subprocess.run([sys.executable, str(DOC_CHECKER), str(docs)], capture_output=True, text=True)

    def make_doc(self, docs: Path, name: str, doc_type: str, sections: list[str], extra: str = ""):
        body = "\n".join(f"## {section}\n\n内容。\n" for section in sections)
        path = docs / name
        path.write_text(
            "---\n"
            f"title: 测试文档 {name}\n"
            f"doc_type: {doc_type}\n"
            "maintenance_mode: manual\n"
            "status: active\n"
            "owner: 测试\n"
            "audience: 测试\n"
            "source_of_truth: 本文\n"
            "last_verified: 2026-10-24\n"
            "verified_against: not-version-bound\n"
            f"{extra}"
            "---\n"
            f"# 测试文档 {name}\n\n{body}",
            encoding="utf-8",
        )
        return path

    def test_doc_checker_rejects_empty_managed_list(self):
        with tempfile.TemporaryDirectory() as d:
            docs = Path(d)
            (docs / ".doc-system.json").write_text('{"managed_docs": []}', encoding="utf-8")
            r = self.run_doc(docs)
            self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
            self.assertIn("managed_docs is empty", r.stderr)

    def test_doc_checker_allows_explicit_empty_list(self):
        with tempfile.TemporaryDirectory() as d:
            docs = Path(d)
            (docs / ".doc-system.json").write_text(
                '{"managed_docs": [], "allow_empty_managed_docs": true}', encoding="utf-8"
            )
            r = self.run_doc(docs)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertIn("explicitly allowed", r.stdout)

    def test_doc_checker_missing_config_requires_all(self):
        with tempfile.TemporaryDirectory() as d:
            docs = Path(d)
            self.make_doc(docs, "index.md", "index", [
                "适用范围", "快速导航", "当前状态", "权威来源", "文档检查",
            ])
            r = self.run_doc(docs)
            self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
            self.assertIn(".doc-system.json not found", r.stderr)
            r_all = subprocess.run([sys.executable, str(DOC_CHECKER), str(docs), "--all"], capture_output=True, text=True)
            self.assertEqual(r_all.returncode, 0, r_all.stdout + r_all.stderr)

    def test_requirement_sections_are_enforced(self):
        with tempfile.TemporaryDirectory() as d:
            docs = Path(d)
            (docs / ".doc-system.json").write_text('{"managed_docs": ["req.md"]}', encoding="utf-8")
            self.make_doc(docs, "req.md", "requirement", [])
            r = self.run_doc(docs)
            self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
            self.assertIn("missing required section '## 验收标准'", r.stdout)

    def test_template_sync_detects_differences(self):
        with tempfile.TemporaryDirectory() as d:
            base = Path(d)
            src, copy = base / "src", base / "copy"
            src.mkdir(); copy.mkdir()
            (src / "a.md").write_text("same", encoding="utf-8")
            (copy / "a.md").write_text("same", encoding="utf-8")
            ok = subprocess.run([sys.executable, str(SYNC), str(src), str(copy)], capture_output=True, text=True)
            self.assertEqual(ok.returncode, 0, ok.stdout + ok.stderr)
            (copy / "a.md").write_text("changed", encoding="utf-8")
            bad = subprocess.run([sys.executable, str(SYNC), str(src), str(copy)], capture_output=True, text=True)
            self.assertEqual(bad.returncode, 1, bad.stdout + bad.stderr)
            self.assertIn("different: a.md", bad.stderr)


    def test_index_sections_are_enforced(self):
        with tempfile.TemporaryDirectory() as d:
            docs = Path(d)
            (docs / ".doc-system.json").write_text('{"managed_docs": ["index.md"]}', encoding="utf-8")
            self.make_doc(docs, "index.md", "index", ["适用范围", "快速导航", "当前状态"])
            r = self.run_doc(docs)
            self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
            self.assertIn("missing required section '## 文档检查'", r.stdout)

    def test_replaced_by_target_must_exist(self):
        with tempfile.TemporaryDirectory() as d:
            docs = Path(d)
            (docs / ".doc-system.json").write_text('{"managed_docs": ["old.md"]}', encoding="utf-8")
            self.make_doc(docs, "old.md", "guide", [
                "适用条件", "前置条件", "步骤", "验证结果", "故障处理", "回滚或清理",
            ])
            old = docs / "old.md"
            old.write_text(
                old.read_text(encoding="utf-8")
                .replace("status: active\n", "status: deprecated\n")
                .replace("verified_against: not-version-bound\n", "verified_against: not-version-bound\nreplaced_by: missing.md\n"),
                encoding="utf-8",
            )
            r = self.run_doc(docs)
            self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
            self.assertIn("replaced_by target does not exist", r.stdout)


    def test_legacy_lesson_fields_are_checked(self):
        with tempfile.TemporaryDirectory() as d:
            docs = Path(d)
            lesson = docs / "06-通用经验" / "LESSON-X.md"
            lesson.parent.mkdir(parents=True)
            (docs / ".doc-system.json").write_text(
                '{"managed_docs": ["06-通用经验/LESSON-X.md"]}', encoding="utf-8"
            )
            lesson.write_text(
                "# LESSON-X\n\n"
                "- 成熟度：E1_EVIDENCED\n"
                "- 作用域：GLOBAL\n"
                "- 状态：ACTIVE\n"
                "- 主题标签：测试\n"
                "- 责任人：维护者\n"
                "- 创建时间 / 最后复核时间 / 下次复核条件：2026-10-24 / 2026-10-24 / 规则变化时\n"
                "- 来源问题 / 任务 / 提交 / 版本：测试\n",
                encoding="utf-8",
            )
            ok = self.run_doc(docs)
            self.assertEqual(ok.returncode, 0, ok.stdout + ok.stderr)
            lesson.write_text(lesson.read_text(encoding="utf-8").replace("- 成熟度：E1_EVIDENCED\n", ""), encoding="utf-8")
            bad = self.run_doc(docs)
            self.assertEqual(bad.returncode, 1, bad.stdout + bad.stderr)
            self.assertIn("legacy lesson missing field '成熟度'", bad.stdout)


    def test_active_current_state_needs_real_baseline(self):
        with tempfile.TemporaryDirectory() as d:
            docs = Path(d)
            (docs / ".doc-system.json").write_text('{"managed_docs": ["state.md"]}', encoding="utf-8")
            self.make_doc(docs, "state.md", "current-state", [
                "摘要", "范围与口径", "当前事实", "已知差异或限制", "来源与验证",
            ])
            r = self.run_doc(docs)
            self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
            self.assertIn("must bind verified_against", r.stdout)


    def test_record_sections_are_enforced(self):
        with tempfile.TemporaryDirectory() as d:
            docs = Path(d)
            (docs / ".doc-system.json").write_text('{"managed_docs": ["proposal.md"]}', encoding="utf-8")
            self.make_doc(docs, "proposal.md", "record", [])
            r = self.run_doc(docs)
            self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
            self.assertIn("missing required section '## 场景与包版本'", r.stdout)


    def test_deprecated_needs_structured_replacement(self):
        with tempfile.TemporaryDirectory() as d:
            docs = Path(d)
            (docs / ".doc-system.json").write_text('{"managed_docs": ["old.md"]}', encoding="utf-8")
            self.make_doc(docs, "new.md", "guide", [
                "适用条件", "前置条件", "步骤", "验证结果", "故障处理", "回滚或清理",
            ])
            old = self.make_doc(docs, "old.md", "guide", [
                "适用条件", "前置条件", "步骤", "验证结果", "故障处理", "回滚或清理",
            ], extra="status: deprecated\n")
            # 上面的 helper 会重复 status；改为直接写一份合法的 deprecated 文档
            old.write_text(
                "---\n"
                "title: 旧文档\n"
                "doc_type: guide\n"
                "maintenance_mode: manual\n"
                "status: deprecated\n"
                "owner: 测试\n"
                "audience: 测试\n"
                "source_of_truth: 本文\n"
                "last_verified: 2026-10-24\n"
                "verified_against: not-version-bound\n"
                "---\n"
                "# 旧文档\n\n"
                "## 适用条件\n本文不替代其他文档。\n"
                "## 前置条件\n无。\n## 步骤\n无。\n## 验证结果\n无。\n"
                "## 故障处理\n无。\n## 回滚或清理\n无。\n",
                encoding="utf-8",
            )
            r = self.run_doc(docs)
            self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
            self.assertIn("must set replaced_by", r.stdout)
            content = old.read_text(encoding="utf-8").replace(
                "verified_against: not-version-bound\n",
                "verified_against: not-version-bound\nreplaced_by: new.md\n",
            )
            old.write_text(content, encoding="utf-8")
            r_ok = self.run_doc(docs)
            self.assertEqual(r_ok.returncode, 0, r_ok.stdout + r_ok.stderr)

    def test_section_inside_fenced_code_does_not_satisfy(self):
        """代码块里的假标题不能顶替真章节（AUD24-16）。"""
        with tempfile.TemporaryDirectory() as d:
            docs = Path(d)
            (docs / ".doc-system.json").write_text('{"managed_docs": ["req.md"]}', encoding="utf-8")
            path = self.make_doc(docs, "req.md", "requirement", [])
            path.write_text(
                path.read_text(encoding="utf-8")
                + "\n```markdown\n## 验收标准\n\n这是代码块里的示例标题，不是真章节。\n```\n",
                encoding="utf-8",
            )
            r = self.run_doc(docs)
            self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
            self.assertIn("missing required section '## 验收标准'", r.stdout)

    def test_empty_link_target_is_reported_not_crash(self):
        """空链接目标要报错，不能抛 IndexError（AUD24-16）。"""
        with tempfile.TemporaryDirectory() as d:
            docs = Path(d)
            (docs / ".doc-system.json").write_text('{"managed_docs": ["guide.md"]}', encoding="utf-8")
            path = self.make_doc(docs, "guide.md", "guide", [
                "适用条件", "前置条件", "步骤", "验证结果", "故障处理", "回滚或清理",
            ])
            path.write_text(path.read_text(encoding="utf-8") + "\n[空链接]( )\n", encoding="utf-8")
            r = self.run_doc(docs)
            self.assertNotIn("Traceback", r.stderr, r.stderr)
            self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
            self.assertIn("empty link target", r.stdout)

    def test_links_inside_inline_code_are_ignored(self):
        """行内代码里演示的链接语法不是真链接，不能误报（也避免检查器崩）。"""
        with tempfile.TemporaryDirectory() as d:
            docs = Path(d)
            (docs / ".doc-system.json").write_text('{"managed_docs": ["guide.md"]}', encoding="utf-8")
            path = self.make_doc(docs, "guide.md", "guide", [
                "适用条件", "前置条件", "步骤", "验证结果", "故障处理", "回滚或清理",
            ])
            path.write_text(
                path.read_text(encoding="utf-8") + "\n语法示例：`[x](nope.md)` 不是链接。\n",
                encoding="utf-8",
            )
            r = self.run_doc(docs)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

if __name__=="__main__": unittest.main()
