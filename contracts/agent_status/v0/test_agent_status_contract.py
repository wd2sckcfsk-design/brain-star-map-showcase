#!/usr/bin/env python3
"""Agent status protocol v0 contract tests (schema / privacy / isolation).

Dependency-free: stdlib unittest only, no DB, no network, no live library.
"""
from __future__ import annotations

import ast
import json
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import agent_status_contract as asc  # noqa: E402

SCHEMA = json.loads((HERE / "agent_status_v0.schema.json").read_text(encoding="utf-8"))
EXAMPLES = json.loads((HERE / "examples.json").read_text(encoding="utf-8"))

CANARY = "SYNTHETIC-CANARY-AGENT-STATUS-9Z"


def status_msg(**body_overrides) -> dict:
    body = {
        "agent": "executor",
        "state": "working",
        "evidence_tier": "display_only",
    }
    body.update(body_overrides)
    return {
        "protocol": asc.PROTOCOL,
        "schema_version": "0.1.0",
        "seq": 1,
        "generated_at": "2026-12-28T10:00:00+08:00",
        "body": body,
    }


class SchemaComplianceTests(unittest.TestCase):
    def test_examples_valid_and_invalid(self) -> None:
        for i, msg in enumerate(EXAMPLES["valid"]):
            self.assertEqual(asc.validate_message(msg), [], f"valid[{i}]")
            self.assertEqual(asc.scan_privacy(msg), [], f"valid[{i}] privacy")
            asc.check_outbound(msg)
        for msg in EXAMPLES["invalid"]:
            bad = dict(msg)
            why = bad.pop("_why")
            with self.assertRaises(asc.ContractViolation, msg=f"should reject: {why}"):
                asc.check_outbound(bad)

    def test_validator_enums_match_schema_file(self) -> None:
        """Drift guard: pure-Python mirror must stay exact with JSON Schema."""
        defs = SCHEMA["$defs"]
        body_props = defs["status_body"]["properties"]
        recent_props = defs["recent_item"]["properties"]
        self.assertEqual(SCHEMA["properties"]["protocol"]["const"], asc.PROTOCOL)
        self.assertEqual(tuple(body_props["agent"]["enum"]), asc.AGENTS)
        self.assertEqual(tuple(body_props["state"]["enum"]), asc.STATES)
        self.assertEqual(body_props["evidence_tier"]["const"], asc.EVIDENCE_TIER)
        self.assertEqual(frozenset(body_props["label"]["enum"]), asc.LABEL_WHITELIST)
        self.assertEqual(body_props["label"]["maxLength"], asc.LABEL_MAX_CHARS)
        self.assertEqual(body_props["recent"]["maxItems"], asc.RECENT_MAX_ITEMS)
        self.assertEqual(tuple(recent_props["state"]["enum"]), asc.STATES)
        self.assertEqual(tuple(recent_props["age_bucket"]["enum"]), asc.AGE_BUCKETS)

    def test_optional_jsonschema_cross_check(self) -> None:
        """If jsonschema is installed, it must agree with the mirror on every example."""
        try:
            import jsonschema  # noqa: PLC0415
        except ImportError:
            return  # not a skip: mirror tests above are authoritative
        validator = jsonschema.Draft202012Validator(SCHEMA)
        for msg in EXAMPLES["valid"]:
            self.assertEqual(list(validator.iter_errors(msg)), [])
        for msg in EXAMPLES["invalid"]:
            bad = dict(msg)
            bad.pop("_why")
            self.assertTrue(list(validator.iter_errors(bad)))

    def test_evidence_tier_cannot_be_elevated(self) -> None:
        for tier in ("verified_by_kernel", "pending_verification", "hard_observed", None, ""):
            msg = status_msg(evidence_tier=tier)
            self.assertTrue(asc.validate_message(msg), tier)
            with self.assertRaises(asc.ContractViolation):
                asc.check_outbound(msg)

    def test_agent_enum_strictly_neutral(self) -> None:
        for bad_agent in ("ag", "bot", "gemini", "xingtu", "root", ""):
            msg = status_msg(agent=bad_agent)
            self.assertTrue(asc.validate_message(msg), bad_agent)

    def test_resolve_canonical_agent_aliases(self) -> None:
        self.assertEqual(asc.resolve_canonical_agent("executor"), "executor")
        self.assertEqual(asc.resolve_canonical_agent("auditor"), "auditor")
        self.assertEqual(asc.resolve_canonical_agent("ag", allow_legacy=True), "executor")
        self.assertEqual(asc.resolve_canonical_agent("bot", allow_legacy=True), "auditor")
        self.assertIsNone(asc.resolve_canonical_agent("ag", allow_legacy=False))
        self.assertIsNone(asc.resolve_canonical_agent("bot", allow_legacy=False))
        self.assertIsNone(asc.resolve_canonical_agent("gemini", allow_legacy=True))
        self.assertIsNone(asc.resolve_canonical_agent(123, allow_legacy=True))

    def test_bool_is_not_int_and_float_anywhere_rejected(self) -> None:
        bool_msg = status_msg()
        bool_msg["seq"] = True
        self.assertTrue(asc.validate_message(bool_msg))

        float_seq = status_msg()
        float_seq["seq"] = 1.0
        self.assertTrue(asc.validate_message(float_seq))
        self.assertTrue(any(e.startswith("AS-S3") for e in asc.scan_privacy(float_seq)))

        float_nested = status_msg(recent=[{"state": "done", "age_bucket": "lt_1h", "score": 0.9}])
        errors = asc.scan_privacy(float_nested)
        self.assertTrue(any(e.startswith("AS-S3") for e in errors))
        self.assertTrue(any(e.startswith("AS-P1") for e in errors))

    def test_recent_bounds_and_no_timestamps(self) -> None:
        too_many = [{"state": "done", "age_bucket": "lt_1h"} for _ in range(asc.RECENT_MAX_ITEMS + 1)]
        self.assertTrue(asc.validate_message(status_msg(recent=too_many)))

        with_ts = status_msg(recent=[{"state": "done", "age_bucket": "lt_1d", "ts": 1700000000}])
        self.assertTrue(asc.validate_message(with_ts))
        self.assertTrue(any(e.startswith("AS-P1") for e in asc.scan_privacy(with_ts)))


class PrivacyAndTopologyTests(unittest.TestCase):
    def test_graph_topology_fields_rejected_at_any_depth(self) -> None:
        for key in ("nodes", "node", "edges", "edge", "graph"):
            top_bad = status_msg(**{key: []})
            self.assertTrue(asc.validate_message(top_bad), key)
            self.assertTrue(any(e.startswith("AS-P1") for e in asc.scan_privacy(top_bad)), key)

            nested_bad = status_msg(recent=[{"state": "working", "age_bucket": "lt_1h", key: [{"id": "x"}]}])
            self.assertTrue(any(e.startswith("AS-P1") for e in asc.scan_privacy(nested_bad)), key)

    def test_forbidden_ledger_and_revision_keys_rejected(self) -> None:
        for key in ("quotes", "trust", "closeness", "commitment", "conflict", "score_total", "claim_id", "episode_ref", "library_revision", "projection_revision", "task_id"):
            bad = status_msg(**{key: "x"})
            self.assertTrue(any(e.startswith("AS-P1") for e in asc.scan_privacy(bad)), key)

    def test_private_title_label_rejected(self) -> None:
        for bad_label in ("Fix secret thesis ch3", "src/secret.py", "private-repo-fix", "给导师交论文第三章"):
            msg = status_msg(label=bad_label)
            self.assertTrue(asc.validate_message(msg), bad_label)
            self.assertTrue(any(e.startswith("AS-P5") for e in asc.scan_privacy(msg)), bad_label)

    def test_kernel_id_and_canary_rejected(self) -> None:
        for leaked in ("ep079", "cl012", "ask003", "evt-12"):
            msg = status_msg(label=leaked)
            self.assertTrue(any(e.startswith("AS-P2") for e in asc.scan_privacy(msg)), leaked)
        canary_msg = status_msg(label=CANARY)
        self.assertTrue(any(e.startswith("AS-P3") for e in asc.scan_privacy(canary_msg, canaries=[CANARY])))

    def test_make_envelope_validates_fail_closed(self) -> None:
        ok = asc.make_envelope(
            agent="auditor",
            state="done",
            seq=5,
            generated_at="2026-12-28T11:00:00+08:00",
            label="Verification passed",
            recent=[{"state": "working", "age_bucket": "lt_1h"}],
        )
        self.assertEqual(ok["body"]["evidence_tier"], "display_only")
        with self.assertRaises(asc.ContractViolation):
            asc.make_envelope(
                agent="executor",
                state="working",
                seq=6,
                generated_at="2026-12-28T11:00:00+08:00",
                label="Private task title",
            )


class IsolationTests(unittest.TestCase):
    def test_contract_module_has_no_db_or_io_imports(self) -> None:
        """The contract module must stay pure (no DB / filesystem / network imports)."""
        tree = ast.parse((HERE / "agent_status_contract.py").read_text(encoding="utf-8"))
        imported: set[str] = set()
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                imported.update(alias.name.split(".")[0] for alias in node.names)
            elif isinstance(node, ast.ImportFrom) and node.module:
                imported.add(node.module.split(".")[0])
        allowed = {"__future__", "json", "re", "typing"}
        self.assertTrue(imported <= allowed, imported - allowed)


if __name__ == "__main__":
    unittest.main()
