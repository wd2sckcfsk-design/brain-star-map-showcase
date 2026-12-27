#!/usr/bin/env python3
"""Projection protocol v0 contract tests (schema / privacy / ingest layer).

Dependency-free: stdlib unittest only, no DB, no network, no live library.
Covers the contract items that do not need the kernel:
C-S1 C-S3 C-S4 C-S5, C-P1..C-P5, C-T1 C-T2, C-C1 C-C3, plus a schema/validator
drift guard. Kernel-side items (C-R*, C-T3..C-T8, C-C2) live in Line A tests.
"""
from __future__ import annotations

import copy
import json
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import projection_contract as pc  # noqa: E402

SCHEMA = json.loads((HERE / "projection_v0.schema.json").read_text(encoding="utf-8"))
EXAMPLES = json.loads((HERE / "examples.json").read_text(encoding="utf-8"))

FAKE_LIBRARY_REVISION = "a1b2c3d4e5f60718"
CANARY = "金丝雀-不应出库-7Q"


def snapshot(**overrides) -> dict:
    body = {
        "projection_revision": "pr-0000000000000000",
        "expression_state": "calm",
        "intensity": "mid",
        "gate_state": "open",
        "bubble": None,
        "stale_after_s": 120,
    }
    body.update(overrides)
    body["projection_revision"] = pc.derive_projection_revision("v1.0-kernel", body)
    return {
        "protocol": pc.PROTOCOL,
        "schema_version": "0.1.0",
        "msg_type": "snapshot",
        "seq": 1,
        "generated_at": "2026-12-21T09:30:00+08:00",
        "body": body,
    }


class SchemaComplianceTests(unittest.TestCase):
    def test_c_s1_examples_valid_and_invalid(self) -> None:
        for i, msg in enumerate(EXAMPLES["valid"]):
            self.assertEqual(pc.validate_message(msg), [], f"valid[{i}]")
        for msg in EXAMPLES["invalid"]:
            msg = dict(msg)
            why = msg.pop("_why")
            self.assertTrue(pc.validate_message(msg), f"should reject: {why}")

    def test_validator_enums_match_schema_file(self) -> None:
        """Drift guard: the pure-Python mirror must use the schema's enums."""
        defs = SCHEMA["$defs"]
        snap = defs["snapshot"]["properties"]
        task = defs["task_event"]["properties"]
        self.assertEqual(tuple(SCHEMA["properties"]["msg_type"]["enum"]), pc.MSG_TYPES)
        self.assertEqual(tuple(snap["expression_state"]["enum"]), pc.EXPRESSION_STATES)
        self.assertEqual(tuple(snap["intensity"]["enum"]), pc.INTENSITIES)
        self.assertEqual(tuple(snap["gate_state"]["enum"]), pc.GATE_STATES)
        self.assertEqual(tuple(task["origin"]["enum"]), pc.ORIGINS)
        self.assertEqual(tuple(task["source"]["enum"]), pc.SOURCES)
        self.assertEqual(tuple(task["evidence_tier"]["enum"]), pc.EVIDENCE_TIERS)
        self.assertEqual(tuple(task["celebration"]["enum"]), pc.CELEBRATIONS)
        self.assertEqual(task["source"]["default"], pc.DEFAULT_SOURCE)
        self.assertEqual(task["evidence_tier"]["default"], pc.DEFAULT_EVIDENCE_TIER)
        bubble = snap["bubble"]["oneOf"][1]["properties"]
        self.assertEqual(bubble["text"]["maxLength"], pc.BUBBLE_MAX_CHARS)
        self.assertEqual(task["display_label"]["maxLength"], pc.LABEL_MAX_CHARS)

    def test_optional_jsonschema_cross_check(self) -> None:
        """If jsonschema is installed, it must agree with the mirror on every example."""
        try:
            import jsonschema  # noqa: PLC0415
        except ImportError:
            return  # not a skip: the mirror tests above are the authority
        validator = jsonschema.Draft202012Validator(SCHEMA)
        for msg in EXAMPLES["valid"]:
            self.assertEqual(list(validator.iter_errors(msg)), [])
        for msg in EXAMPLES["invalid"]:
            msg = dict(msg)
            msg.pop("_why")
            self.assertTrue(list(validator.iter_errors(msg)))

    def test_c_s3_float_anywhere_rejected(self) -> None:
        msg = snapshot()
        msg["body"]["bubble"] = {"text": "嗯。", "sensitivity": "neutral", "ttl_s": 8}
        bad = copy.deepcopy(msg)
        bad["body"]["bubble"]["ttl_s"] = 8.0
        self.assertTrue(pc.validate_message(bad))
        self.assertTrue(any(e.startswith("C-S3") for e in pc.scan_privacy(bad)))
        self.assertFalse(any(e.startswith("C-S3") for e in pc.scan_privacy(msg)))

    def test_bool_is_not_int(self) -> None:
        msg = snapshot()
        msg["seq"] = True
        self.assertTrue(pc.validate_message(msg))

    def test_c_s4_bubble_clamped_before_send(self) -> None:
        long_text = "这是一段明显超过四十个字符上限的气泡文字，" * 4
        clamped = pc.clamp_bubble_text(long_text)
        self.assertLessEqual(len(clamped), pc.BUBBLE_MAX_CHARS)
        msg = snapshot(bubble={"text": clamped, "sensitivity": "neutral", "ttl_s": 8})
        self.assertEqual(pc.validate_message(msg), [])

    def test_c_s5_check_outbound_fails_closed(self) -> None:
        good = snapshot()
        pc.check_outbound(good, library_revision=FAKE_LIBRARY_REVISION, canaries=[CANARY])
        bad = copy.deepcopy(good)
        bad["body"]["trust"] = 3
        with self.assertRaises(pc.ContractViolation):
            pc.check_outbound(bad)


class PrivacyTests(unittest.TestCase):
    def test_c_p1_forbidden_keys_any_depth(self) -> None:
        for key in ("quotes", "Trust", "conflict", "score_totals", "claim_id", "episode_ref", "library_revision", "task_id"):
            msg = snapshot()
            msg["body"]["bubble"] = {"text": "嗯。", "sensitivity": "neutral", "ttl_s": 8, key: "x"}
            errors = pc.scan_privacy(msg)
            self.assertTrue(any(e.startswith("C-P1") for e in errors), key)

    def test_c_p2_kernel_id_values(self) -> None:
        for leaked in ("cl012", "ep079", "ask003", "em7"):
            msg = snapshot(bubble={"text": leaked, "sensitivity": "neutral", "ttl_s": 8})
            self.assertTrue(any(e.startswith("C-P2") for e in pc.scan_privacy(msg)), leaked)
        clean = snapshot(bubble={"text": "先把那件事做完吧。", "sensitivity": "neutral", "ttl_s": 8})
        self.assertEqual(pc.scan_privacy(clean), [])

    def test_c_p3_canary_never_leaves(self) -> None:
        msg = snapshot(bubble={"text": f"你说过{CANARY}", "sensitivity": "personal", "ttl_s": 8})
        self.assertTrue(any(e.startswith("C-P3") for e in pc.scan_privacy(msg, canaries=[CANARY])))

    def test_c_p4_revision_not_derived_from_library_revision(self) -> None:
        msg = snapshot()
        rev = msg["body"]["projection_revision"]
        self.assertNotEqual(rev, FAKE_LIBRARY_REVISION)
        self.assertEqual(pc.scan_privacy(msg, library_revision=FAKE_LIBRARY_REVISION), [])
        leaky = copy.deepcopy(msg)
        leaky["body"]["projection_revision"] = "pr-" + FAKE_LIBRARY_REVISION
        self.assertTrue(
            any(e.startswith("C-P4") for e in pc.scan_privacy(leaky, library_revision=FAKE_LIBRARY_REVISION))
        )

    def test_c_p5_label_whitelist(self) -> None:
        ok = EXAMPLES["valid"][2]
        self.assertEqual(pc.scan_privacy(ok), [])
        bad = copy.deepcopy(ok)
        bad["body"]["display_label"] = "给导师交论文第三章"
        self.assertEqual(pc.validate_message(bad), [])  # structurally fine
        self.assertTrue(any(e.startswith("C-P5") for e in pc.scan_privacy(bad)))


class IngestTierTests(unittest.TestCase):
    def test_c_t1_defaults(self) -> None:
        event = pc.normalize_ingest_task_event({"origin": "mobile"})
        self.assertEqual(event["source"], "self_report")
        self.assertEqual(event["evidence_tier"], "display_only")
        self.assertRegex(event["event_key"], r"^te-[A-Za-z0-9]{12}$")

    def test_c_t2_caller_cannot_raise_tier(self) -> None:
        for source in ("self_report", "app_sync", "machine_receipt", "bogus", None):
            for tier in ("verified_by_kernel", "pending_verification", "display_only", None):
                raw = {"origin": "pc", "source": source, "evidence_tier": tier}
                event = pc.normalize_ingest_task_event(raw)
                self.assertEqual(event["evidence_tier"], "display_only", (source, tier))

    def test_ingest_drops_private_title_and_bad_key(self) -> None:
        event = pc.normalize_ingest_task_event(
            {"origin": "cloud", "display_label": "给导师交论文第三章", "event_key": "cl012"}
        )
        self.assertNotIn("display_label", event)
        self.assertNotEqual(event["event_key"], "cl012")

    def test_normalized_event_is_sendable(self) -> None:
        body = pc.normalize_ingest_task_event({"origin": "mobile", "display_label": "完成一项任务"})
        msg = {
            "protocol": pc.PROTOCOL,
            "schema_version": "0.1.0",
            "msg_type": "task_event",
            "seq": 9,
            "generated_at": "2026-12-21T09:32:00+08:00",
            "body": body,
        }
        pc.check_outbound(msg)

    def test_unverifiable_source_cannot_carry_higher_tier(self) -> None:
        for source in ("self_report", "app_sync"):
            body = {
                "event_key": "te-a1B2c3D4e5F6",
                "origin": "pc",
                "source": source,
                "evidence_tier": "verified_by_kernel",
                "celebration": "medium",
            }
            msg = {
                "protocol": pc.PROTOCOL,
                "schema_version": "0.1.0",
                "msg_type": "task_event",
                "seq": 1,
                "generated_at": "2026-12-21T09:32:00+08:00",
                "body": body,
            }
            self.assertTrue(pc.validate_message(msg), source)


class ConsistencyTests(unittest.TestCase):
    def test_c_c1_hidden_requires_isolated(self) -> None:
        for state in pc.EXPRESSION_STATES:
            msg = snapshot(gate_state="hidden", expression_state=state)
            errors = pc.validate_message(msg)
            if state == "isolated":
                self.assertEqual(errors, [])
            else:
                self.assertTrue(errors, state)

    def test_c_c3_revision_deterministic_and_order_free(self) -> None:
        a = {"expression_state": "calm", "intensity": "mid", "gate_state": "open", "bubble": None, "stale_after_s": 120}
        b = dict(reversed(list(a.items())))
        self.assertEqual(pc.derive_projection_revision("v1.0-kernel", a), pc.derive_projection_revision("v1.0-kernel", b))
        changed = dict(a, expression_state="alert")
        self.assertNotEqual(pc.derive_projection_revision("v1.0-kernel", a), pc.derive_projection_revision("v1.0-kernel", changed))
        self.assertNotEqual(pc.derive_projection_revision("v1.0-kernel", a), pc.derive_projection_revision("v1.1-kernel", a))


class IsolationTests(unittest.TestCase):
    def test_contract_module_has_no_db_or_io_imports(self) -> None:
        """The contract module itself must stay pure (no DB / write / network imports)."""
        import ast  # noqa: PLC0415

        tree = ast.parse((HERE / "projection_contract.py").read_text(encoding="utf-8"))
        imported: set[str] = set()
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                imported.update(alias.name.split(".")[0] for alias in node.names)
            elif isinstance(node, ast.ImportFrom) and node.module:
                imported.add(node.module.split(".")[0])
        allowed = {"__future__", "hashlib", "json", "re", "secrets", "typing"}
        self.assertTrue(imported <= allowed, imported - allowed)


if __name__ == "__main__":
    unittest.main()
