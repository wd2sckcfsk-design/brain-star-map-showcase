#!/usr/bin/env python3
"""Offline static verification suite for web-demo/ and repository sanitization.

Verifies:
1. Zero external URLs / CDN links and 100% valid local asset links in web-demo/.
2. Every getElementById(...) target in app.js exists in index.html; balanced CSS braces.
3. Cross-runtime parity: executes app.js in Node (if installed) across all 5 acts + custom
   probes and validates every emitted packet with authoritative projection_contract.py,
   including byte-for-byte SHA-256 projection_revision equality.
4. Repository-wide sanitization: zero host paths, zero secrets, zero live DB files.
"""
from __future__ import annotations

from html.parser import HTMLParser
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import unittest

REPO_ROOT = Path(__file__).resolve().parents[1]
WEB_DIR = REPO_ROOT / "web-demo"
CONTRACT_DIR = REPO_ROOT / "contracts" / "projection" / "v0"
if str(CONTRACT_DIR) not in sys.path:
    sys.path.insert(0, str(CONTRACT_DIR))

import projection_contract as pc  # noqa: E402

VOID_TAGS = frozenset(
    {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}
)


class _StaticHtmlAuditor(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.ids: set[str] = set()
        self.asset_refs: list[str] = []
        self.stack: list[str] = []
        self.mismatches: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = dict(attrs)
        if attr_map.get("id"):
            self.ids.add(str(attr_map["id"]))
        for key in ("href", "src"):
            val = attr_map.get(key)
            if val:
                self.asset_refs.append(val)
        if tag not in VOID_TAGS:
            self.stack.append(tag)

    def handle_endtag(self, tag: str) -> None:
        if tag in VOID_TAGS:
            return
        if not self.stack or self.stack[-1] != tag:
            self.mismatches.append(f"unexpected </{tag}> (top={self.stack[-1] if self.stack else None})")
        else:
            self.stack.pop()


class WebDemoStaticVerificationTests(unittest.TestCase):
    def test_html_well_formed_and_local_assets_exist_with_zero_external_links(self) -> None:
        html_text = (WEB_DIR / "index.html").read_text(encoding="utf-8")
        auditor = _StaticHtmlAuditor()
        auditor.feed(html_text)
        self.assertEqual(auditor.mismatches, [])
        self.assertEqual(auditor.stack, [])
        self.assertTrue(auditor.asset_refs, "Expected local CSS/JS references")

        for ref in auditor.asset_refs:
            self.assertFalse(
                ref.startswith(("http://", "https://", "//", "file:")),
                f"External or absolute link forbidden in static offline demo: {ref}",
            )
            target = (WEB_DIR / ref).resolve()
            self.assertTrue(target.is_file(), f"Referenced local asset missing: {ref}")

    def test_css_has_zero_external_urls_and_balanced_braces(self) -> None:
        css_text = (WEB_DIR / "styles.css").read_text(encoding="utf-8")
        self.assertNotIn("http://", css_text)
        self.assertNotIn("https://", css_text)
        self.assertNotIn("@import", css_text)
        self.assertEqual(css_text.count("{"), css_text.count("}"))
        self.assertGreater(css_text.count("{"), 20)

    def test_js_dom_id_bindings_match_index_html(self) -> None:
        html_text = (WEB_DIR / "index.html").read_text(encoding="utf-8")
        auditor = _StaticHtmlAuditor()
        auditor.feed(html_text)

        js_text = (WEB_DIR / "app.js").read_text(encoding="utf-8")
        static_ids = set(re.findall(r'getElementById\("([A-Za-z0-9_-]+)"\)', js_text))
        self.assertGreaterEqual(len(static_ids), 20)
        missing = static_ids - auditor.ids
        self.assertEqual(missing, set(), f"Missing DOM IDs in index.html: {sorted(missing)}")

        for prefix in ("trust", "closeness", "commitment", "conflict"):
            self.assertIn(f"bar-{prefix}", auditor.ids)
            self.assertIn(f"val-{prefix}", auditor.ids)

    def test_js_engine_cross_checked_against_authoritative_python_contract(self) -> None:
        node_bin = shutil.which("node")
        self.assertIsNotNone(node_bin, "Node.js binary required for JS runtime syntax & contract parity check")

        probe_js = (
            "const eng = require('./web-demo/app.js');"
            "const st = eng.createInitialState();"
            "const acts = [1, 2, 3, 4, 5].map(n => eng.runCoreAct(st, n));"
            "const c1 = eng.evaluateCustomProbe(st, 'self_report', 'ep079 already done', null);"
            "const c2 = eng.evaluateCustomProbe(st, 'forged_inline', 'inline farm', null);"
            "const c3 = eng.evaluateCustomProbe(st, 'observed_file', 'verified payload', null);"
            "const c4 = eng.evaluateCustomProbe(st, 'observed_file', 'verified payload', 'dup_sha256');"
            "const c5 = eng.evaluateCustomProbe(st, 'severe_breach', 'repeated miss', null);"
            "const leak = eng.evaluateCustomProbe(st, 'self_report', '', 'outbound_leak');"
            "console.log(JSON.stringify({wireLog: st.wireLog, libRev: st.libraryRevision, leakOk: leak.outboundAudit.ok, leakErrs: leak.outboundAudit.errors}));"
        )
        proc = subprocess.run(
            [str(node_bin), "-e", probe_js],
            cwd=str(REPO_ROOT),
            capture_output=True,
            text=True,
            encoding="utf-8",
            check=True,
        )
        payload = json.loads(proc.stdout)
        self.assertFalse(payload["leakOk"])
        self.assertGreaterEqual(len(payload["leakErrs"]), 3)

        sent_packets = [entry["packet"] for entry in payload["wireLog"] if entry["status"] == "SENT"]
        dropped_packets = [entry["packet"] for entry in payload["wireLog"] if "DROPPED" in entry["status"]]
        self.assertGreaterEqual(len(sent_packets), 20)
        self.assertEqual(len(dropped_packets), 1)

        for pkt in sent_packets:
            pc.check_outbound(
                pkt,
                library_revision=payload["libRev"],
                canaries=["SYNTHETIC-CANARY-PRIVATE-QUOTE-9X"],
            )
            if pkt["msg_type"] == "snapshot":
                expected_rev = pc.derive_projection_revision("v1.0-kernel", pkt["body"])
                self.assertEqual(pkt["body"]["projection_revision"], expected_rev)

        with self.assertRaises(pc.ContractViolation):
            pc.check_outbound(
                dropped_packets[0],
                library_revision=payload["libRev"],
                canaries=["SYNTHETIC-CANARY-PRIVATE-QUOTE-9X"],
            )

    def test_repository_zero_host_paths_secrets_or_live_db(self) -> None:
        host_tokens = [
            "Admin" + "istrator",
            "C:\\\\" + "Users",
            "C:/" + "Users",
            "wd2" + "sckcfsk",
        ]
        forbidden_path_re = re.compile("|".join(host_tokens), re.IGNORECASE)
        secret_tokens = [
            r"sk-[A-Za-z0-9]{10,}",
            r"ghp_[A-Za-z0-9]{10,}",
            r"github_pat_[A-Za-z0-9_]{10,}",
            r"AIza[0-9A-Za-z_-]{10,}",
            "BEGIN [A-Z ]*" + "PRIVATE KEY",
        ]
        secret_re = re.compile("|".join(secret_tokens))
        binary_image_exts = {".jpg", ".jpeg", ".webp", ".png", ".ico"}
        checked = 0
        for path in REPO_ROOT.rglob("*"):
            if not path.is_file():
                continue
            rel_parts = path.relative_to(REPO_ROOT).parts
            if ".git" in rel_parts or "__pycache__" in rel_parts:
                continue
            self.assertNotRegex(path.name, r"memory[-_]db.*\.json", f"Live DB file forbidden: {path}")
            if path.suffix.lower() in binary_image_exts:
                head = path.read_bytes()[:16]
                self.assertTrue(
                    head.startswith((b"\xff\xd8\xff", b"\x89PNG\r\n\x1a\n", b"RIFF", b"\x00\x00\x01\x00")),
                    f"Invalid binary image magic header in {path}",
                )
                checked += 1
                continue
            text = path.read_text(encoding="utf-8")
            self.assertIsNone(forbidden_path_re.search(text), f"Host path leaked in {path}")
            self.assertIsNone(secret_re.search(text), f"Secret pattern leaked in {path}")
            # Allow generic documentation mention of `file://` protocol only without drive paths
            self.assertIsNone(re.search(r"file:///[A-Za-z]:", text), f"Absolute file URI leaked in {path}")
            checked += 1
        self.assertGreaterEqual(checked, 13)

    def test_router_whitelist_and_fallback_and_tier_rules(self) -> None:
        node_bin = shutil.which("node")
        self.assertIsNotNone(node_bin, "Node.js binary required for router.js unit tests")
        probe = (
            "const r = require('./web-demo/router.js');"
            "const cases = {"
            "  xingtu: r.parseRoute('#char=xingtu', ''),"
            "  executor: r.parseRoute('#char=executor', '?fx=0'),"
            "  auditor: r.parseRoute('#char=auditor', '?skipIntro=1'),"
            "  legacyAg: r.parseRoute('#char=ag', ''),"
            "  legacyBot: r.parseRoute('#char=bot', ''),"
            "  unknown: r.parseRoute('#char=admin', ''),"
            "  extraParam: r.parseRoute('#char=xingtu&x=1', ''),"
            "  empty: r.parseRoute('', ''),"
            "  t1: r.resolveTier({avgFrameMs: 11, prefersReducedMotion: false, fxDisabled: false}),"
            "  t2: r.resolveTier({avgFrameMs: 20, prefersReducedMotion: false, fxDisabled: false}),"
            "  t3Slow: r.resolveTier({avgFrameMs: 30, prefersReducedMotion: false, fxDisabled: false}),"
            "  t3FxOff: r.resolveTier({avgFrameMs: 8, prefersReducedMotion: false, fxDisabled: true}),"
            "  t3Reduced: r.resolveTier({avgFrameMs: 8, prefersReducedMotion: true, fxDisabled: false})"
            "};"
            "console.log(JSON.stringify(cases));"
        )
        proc = subprocess.run(
            [str(node_bin), "-e", probe],
            cwd=str(REPO_ROOT),
            capture_output=True,
            text=True,
            encoding="utf-8",
            check=True,
        )
        data = json.loads(proc.stdout)
        self.assertEqual(data["xingtu"], {"view": "character", "char": "xingtu", "fxDisabled": False, "skipIntro": False})
        self.assertEqual(data["executor"], {"view": "character", "char": "executor", "fxDisabled": True, "skipIntro": False})
        self.assertEqual(data["auditor"], {"view": "character", "char": "auditor", "fxDisabled": False, "skipIntro": True})
        for bad_key in ("legacyAg", "legacyBot", "unknown", "extraParam", "empty"):
            self.assertEqual(data[bad_key]["view"], "scene", bad_key)
            self.assertIsNone(data[bad_key]["char"], bad_key)
        self.assertEqual(data["t1"], "T1")
        self.assertEqual(data["t2"], "T2")
        self.assertEqual(data["t3Slow"], "T3")
        self.assertEqual(data["t3FxOff"], "T3")
        self.assertEqual(data["t3Reduced"], "T3")

    def test_agent_status_sample_fixture_passes_authoritative_contract(self) -> None:
        node_bin = shutil.which("node")
        self.assertIsNotNone(node_bin, "Node.js binary required for fixture parity check")
        as_dir = REPO_ROOT / "contracts" / "agent_status" / "v0"
        if str(as_dir) not in sys.path:
            sys.path.insert(0, str(as_dir))
        import agent_status_contract as asc  # noqa: PLC0415

        proc = subprocess.run(
            [str(node_bin), "-e", "console.log(JSON.stringify(require('./web-demo/fixtures/agent_status.sample.js')));"],
            cwd=str(REPO_ROOT),
            capture_output=True,
            text=True,
            encoding="utf-8",
            check=True,
        )
        fixture = json.loads(proc.stdout)
        self.assertEqual(set(fixture.keys()), {"executor", "auditor"})
        for role, envelope in fixture.items():
            asc.check_outbound(envelope)
            self.assertEqual(envelope["body"]["agent"], role)
            self.assertEqual(envelope["body"]["evidence_tier"], "display_only")

    def test_zero_fetch_calls_eso_credit_and_preblurred_backdrop(self) -> None:
        fetch_token = "fet" + "ch("
        for path in WEB_DIR.rglob("*"):
            if not path.is_file() or path.suffix.lower() not in {".html", ".css", ".js"}:
                continue
            text = path.read_text(encoding="utf-8")
            self.assertNotIn(fetch_token, text, f"Network call forbidden in offline web-demo: {path}")

        html_text = (WEB_DIR / "index.html").read_text(encoding="utf-8")
        self.assertIn("Photo: ESO/M. Zamani", html_text)
        self.assertIn("CC BY 4.0", html_text)

        css_text = (WEB_DIR / "styles.css").read_text(encoding="utf-8")
        self.assertNotIn("blur(14px)", css_text, "Real-time blur(14px) should be replaced by hero-bg-blur.jpg")

        blur_path = WEB_DIR / "assets" / "hero-bg-blur.jpg"
        self.assertTrue(blur_path.is_file(), "Pre-blurred backdrop web-demo/assets/hero-bg-blur.jpg missing")
        raw = blur_path.read_bytes()
        self.assertTrue(raw.startswith(b"\xff\xd8\xff"))
        # Parse JPEG SOF0/SOF2 marker to verify width == 1280
        i = 2
        width = None
        while i + 9 < len(raw):
            if raw[i] != 0xFF:
                i += 1
                continue
            marker = raw[i + 1]
            if marker in (0xC0, 0xC2):
                width = int.from_bytes(raw[i + 7 : i + 9], "big")
                break
            if marker in (0xD8, 0xD9):
                i += 2
                continue
            seg_len = int.from_bytes(raw[i + 2 : i + 4], "big")
            i += 2 + seg_len
        self.assertEqual(width, 1280, f"Expected 1280px width on hero-bg-blur.jpg, got {width}")


if __name__ == "__main__":
    unittest.main()
