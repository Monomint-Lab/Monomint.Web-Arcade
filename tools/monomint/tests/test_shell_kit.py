"""A2 — 새 앱 셸이 공용 리텐션·공유 모듈(assets/mm-kit.js)을 app.js보다 먼저 불러오는가."""
from __future__ import annotations

import re
import shutil
import subprocess
import unittest
from pathlib import Path

from tools.monomint import agent, gate

ROOT = Path(__file__).resolve().parents[3]
KIT = ROOT / "assets" / "mm-kit.js"
NODE = shutil.which("node") or next((p for p in gate.NODE_FALLBACKS if Path(p).exists()), None)


class ShellKitTest(unittest.TestCase):
    def setUp(self):
        self.plan = {"slug": "09-demo", "title": "데모", "desc": "데모 앱", "kind": "game"}
        self.html = agent._render_index(self.plan, {"body_html": '<div class="mm-share"></div>'}, agent.APP_VER)

    def test_index_loads_kit_before_app(self):
        kit = '<script src="../../assets/mm-kit.js?v=%s" defer></script>' % agent.KIT_VER
        self.assertIn(kit, self.html)
        self.assertLess(self.html.index(kit), self.html.index('<script src="app.js?v='))
        self.assertNotIn("{{KITV}}", self.html)

    def test_kit_file_exists_and_version_matches(self):
        self.assertTrue(KIT.exists())
        head = KIT.read_text(encoding="utf-8")[:200]
        self.assertIn("v" + agent.KIT_VER, head)
        self.assertIn("var VERSION = '%s';" % agent.KIT_VER, KIT.read_text(encoding="utf-8"))

    def test_kit_makes_no_outside_requests(self):
        text = KIT.read_text(encoding="utf-8")
        self.assertIsNone(re.search(r"\b(fetch|XMLHttpRequest|import\s*\()", text))
        self.assertIsNone(re.search(r"\bsrc\s*=", text))

    def test_style_and_prompt_mention_share_row(self):
        css = agent._render_style("")
        self.assertIn(".mm-share {", css)
        self.assertIn(".mm-share .btn {", css)
        self.assertEqual(css.count("{"), css.count("}"))
        prompt = agent._build_prompt({**self.plan, "core_mechanic": "탭"})
        self.assertIn("MMKit.shareBar", prompt)
        self.assertIn("MMKit.log", prompt)

    def test_shell_passes_static_gate_for_internal_links(self):
        # 내부 href·src 대상 파일이 저장소에 있어야 G2를 통과한다
        srcs = re.findall(r'<script src="(\.\./\.\./assets/[^"?]+)', self.html)
        self.assertIn("../../assets/mm-kit.js", srcs)
        for s in srcs:
            self.assertTrue((ROOT / "apps" / "09-demo" / s).resolve().exists(), s)

    @unittest.skipUnless(NODE, "node 없음")
    def test_kit_syntax_and_node_tests(self):
        subprocess.run([NODE, "--check", str(KIT)], check=True)
        r = subprocess.run([NODE, "--test", str(Path(__file__).with_name("mm_kit.test.js"))],
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout[-2000:] + r.stderr[-2000:])


if __name__ == "__main__":
    unittest.main()
