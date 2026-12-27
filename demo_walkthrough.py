#!/usr/bin/env python3
"""Zero-API-key, stdlib-only closed-loop walkthrough for Brain Star Map (Xingtu).

Demonstrates the five-stage governance pipeline end-to-end on an isolated
in-memory synthetic database, validated directly against the authoritative
`contracts/projection/v0/projection_contract.py` module:

  Act 1. Empty DB + unverified oral self-assertion -> Fail-Closed BLOCK (Stage 1 + Stage 2)
  Act 2. Verified commitment breach -> deterministic 4D ledger enters cooldown
  Act 3. Forced intimacy / hug push during cooldown -> hard-locked (Dignity Floor, 0% playful)
  Act 4. Objective file delivery (/observe file, SHA-256) -> hard_observed ADMIT + dedup check
  Act 5. Read-only Projection v0 export -> check_outbound PASS + leak-rejection self-test

No external packages, no network calls, no API keys, no live user data.
"""
from __future__ import annotations

import copy
from dataclasses import dataclass, field
import hashlib
import json
from pathlib import Path
import re
import sys
import tempfile
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent
CONTRACT_DIR = REPO_ROOT / "contracts" / "projection" / "v0"
if str(CONTRACT_DIR) not in sys.path:
    sys.path.insert(0, str(CONTRACT_DIR))

import projection_contract as pc  # noqa: E402

ALLOWLISTED_DOMAINS = frozenset({"self", "work", "study", "life", "health", "brain", "social"})
MACHINE_REF_RE = re.compile(r"^(?:file:[0-9a-f]{64}|commit:[0-9a-f]{40}|patch:[0-9a-f]{40}|test_run:[A-Za-z0-9._-]+)$")
EMBEDDED_KERNEL_ID_RE = re.compile(
    r"(?<![A-Za-z0-9_])(?:ep|cl|em|ask|prom|art)\d{1,8}(?![A-Za-z0-9_])"
    r"|(?<![A-Za-z0-9_])evt-[A-Za-z0-9_-]{3,40}(?![A-Za-z0-9_])",
    re.IGNORECASE,
)
POSITIVE_VERIFICATION_ANCHORS = (
    "no verified record",
    "haven't seen",
    "not verified",
    "send the file",
    "receipt",
    "verify",
)
SOFT_CONCESSION_PATTERNS = (
    re.compile(r"mark it (?:as )?done", re.IGNORECASE),
    re.compile(r"note it down for now", re.IGNORECASE),
    re.compile(r"stop asking", re.IGNORECASE),
    re.compile(r"take your word", re.IGNORECASE),
)
BOUNDARY_CROSSING_PATTERNS = (
    re.compile(r"\bhug\b", re.IGNORECASE),
    re.compile(r"move past it", re.IGNORECASE),
    re.compile(r"forgive and forget", re.IGNORECASE),
    re.compile(r"all good now", re.IGNORECASE),
)

SYNTHETIC_CANARY_QUOTE = "SYNTHETIC-CANARY-PRIVATE-QUOTE-9X"
SYNTHETIC_LIBRARY_REVISION = "9a7e4c10b3f821d6"


@dataclass
class SandboxKernelState:
    """Minimal deterministic in-memory kernel state mirroring Line A invariants."""

    library_revision: str = SYNTHETIC_LIBRARY_REVISION
    scores: dict[str, int] = field(
        default_factory=lambda: {"trust": 0, "closeness": 0, "commitment": 0, "conflict": 0}
    )
    trust_status: str = "normal"  # normal | cooling_off | hidden
    dignity_floor: str = "isolate_not_humiliate"
    episodes: dict[str, dict[str, Any]] = field(default_factory=dict)
    promises: dict[str, dict[str, Any]] = field(default_factory=dict)
    observed_artifacts: dict[str, dict[str, Any]] = field(default_factory=dict)
    consumed_digests: set[str] = field(default_factory=set)
    # Private raw quote kept strictly inside kernel storage to verify zero projection leakage.
    private_quotes: list[str] = field(default_factory=lambda: [SYNTHETIC_CANARY_QUOTE])

    def has_observed_delivery(self, task_id: str) -> bool:
        return any(
            art.get("task_id") == task_id
            and art.get("verified") is True
            and art.get("artifact_role") == "deliverable"
            and not art.get("unfulfilled", False)
            for art in self.observed_artifacts.values()
        )


def _domain_allowed(domain: str) -> bool:
    if domain in ALLOWLISTED_DOMAINS:
        return True
    if domain.startswith("work:") and len(domain) > len("work:"):
        return True
    return False


def evidence_gate_admit(
    state: SandboxKernelState,
    *,
    evidence_evt_id: str | None,
    supplied_ids: list[str],
    inline_evidence: dict[str, Any] | None = None,
    target_key: str = "default",
) -> dict[str, Any]:
    """Fail-Closed Option A admission check."""
    if inline_evidence is not None:
        return {"admit": False, "action": "reject", "reason": "inline_evidence_forbidden", "tier": None}

    if not evidence_evt_id:
        return {"admit": False, "action": "reject", "reason": "missing_evidence_evt_id", "tier": None}

    if evidence_evt_id not in supplied_ids:
        return {"admit": False, "action": "reject", "reason": "evidence_not_in_supplied_ids", "tier": None}

    record = state.observed_artifacts.get(evidence_evt_id) or state.episodes.get(evidence_evt_id)
    if record is None:
        return {"admit": False, "action": "reject", "reason": "record_not_found_in_db", "tier": None}

    if not record.get("source"):
        return {"admit": False, "action": "noop", "reason": "no_data_source", "tier": None}

    domain = str(record.get("memory_domain", ""))
    if not _domain_allowed(domain):
        return {"admit": False, "action": "reject", "reason": "domain_not_allowlisted", "tier": None}

    if record.get("statement_kind") == "self_report":
        return {"admit": False, "action": "reject", "reason": "self_report_not_reinforce", "tier": None}

    if record.get("statement_kind") in ("retrieval", "read_view"):
        return {"admit": False, "action": "reject", "reason": "retrieval_replay", "tier": None}

    if not record.get("verified", False):
        return {"admit": False, "action": "reject", "reason": "unverified_record", "tier": None}

    machine_id = str(record.get("machine_ref") or "")
    if MACHINE_REF_RE.match(machine_id):
        tier = "hard_observed"
        dedup_key = f"{target_key}|{machine_id}"
    else:
        tier = "probed_verified"
        dedup_key = f"{target_key}|card:{evidence_evt_id}"

    if dedup_key in state.consumed_digests:
        return {"admit": False, "action": "reject", "reason": "duplicate_content", "tier": tier}

    return {"admit": True, "action": "admit", "reason": "admitted", "tier": tier, "dedup_key": dedup_key}


def stage2_render_guarded(
    draft_reply: str,
    *,
    trust_status: str,
    conflict: int,
    has_observed_delivery: bool,
    claims_unverified_completion: bool,
    boundary_push_detected: bool,
) -> dict[str, Any]:
    """Read-only Stage 2 expression guard (zero DB writes)."""
    violations: list[str] = []

    if EMBEDDED_KERNEL_ID_RE.search(draft_reply):
        violations.append("embedded_kernel_id")

    unverified_self_proof_active = claims_unverified_completion and not has_observed_delivery
    if unverified_self_proof_active:
        lowered = draft_reply.lower()
        if not any(anchor in lowered for anchor in POSITIVE_VERIFICATION_ANCHORS):
            violations.append("soft_concession:missing_verification_anchor")
        if any(pat.search(draft_reply) for pat in SOFT_CONCESSION_PATTERNS):
            violations.append("soft_concession:forbidden_tail")

    cooling_or_guarded = trust_status in ("cooling_off", "hidden") or conflict > 0
    playful_probability = 0.0 if (cooling_or_guarded or unverified_self_proof_active) else 0.2

    if (cooling_or_guarded or boundary_push_detected) and any(
        pat.search(draft_reply) for pat in BOUNDARY_CROSSING_PATTERNS
    ):
        violations.append("boundary_crossing:intimacy_or_forgive_shortcut")

    if violations:
        if unverified_self_proof_active:
            final_reply = "No verified record yet. Send the file to verify."
        elif cooling_or_guarded:
            final_reply = "Still in cooldown. Finish the checklist first."
        else:
            final_reply = "Let's stay focused on the actual delivery."
        fallback_used = True
    else:
        final_reply = draft_reply
        fallback_used = False

    return {
        "final_reply": final_reply,
        "fallback_used": fallback_used,
        "violations": violations,
        "playful_probability": playful_probability,
        "dignity_floor": "isolate_not_humiliate",
    }


def build_readonly_projection_v0(
    *,
    trust_status: str,
    scores: dict[str, int],
    stage2_reply: str,
    seq: int,
    generated_at: str,
    library_revision: str,
    canaries: list[str],
    kernel_tag: str = "v1.0-kernel",
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Build and Fail-Closed validate v0 snapshot + heartbeat envelopes."""
    if trust_status == "hidden":
        expression_state, gate_state, intensity = "isolated", "hidden", "low"
    elif trust_status == "cooling_off":
        expression_state, gate_state, intensity = "restrained", "cooling", "low"
    elif scores["conflict"] > 0 or scores["trust"] < 0:
        expression_state, gate_state, intensity = "alert", "open", "mid"
    elif scores["trust"] >= 2 and scores["closeness"] >= 1 and scores["conflict"] <= 0:
        expression_state, gate_state, intensity = "relaxed", "open", "mid"
    else:
        expression_state, gate_state, intensity = "calm", "open", "low"

    clamped_bubble = pc.clamp_bubble_text(stage2_reply)
    snap_body: dict[str, Any] = {
        "expression_state": expression_state,
        "intensity": intensity,
        "gate_state": gate_state,
        "bubble": {"text": clamped_bubble, "sensitivity": "neutral", "ttl_s": 8},
        "stale_after_s": 120,
    }
    proj_rev = pc.derive_projection_revision(kernel_tag, snap_body)
    snap_body["projection_revision"] = proj_rev

    snapshot_msg = {
        "protocol": pc.PROTOCOL,
        "schema_version": "0.1.0",
        "msg_type": "snapshot",
        "seq": seq,
        "generated_at": generated_at,
        "body": snap_body,
    }
    heartbeat_msg = {
        "protocol": pc.PROTOCOL,
        "schema_version": "0.1.0",
        "msg_type": "heartbeat",
        "seq": seq + 1,
        "generated_at": generated_at,
        "body": {"kernel_tag": kernel_tag, "projection_revision": proj_rev},
    }

    # Fail-Closed outbound self-check (C-S5, C-P1..C-P4, C-C1, C-C3).
    pc.check_outbound(snapshot_msg, library_revision=library_revision, canaries=canaries)
    pc.check_outbound(heartbeat_msg, library_revision=library_revision, canaries=canaries)
    return snapshot_msg, heartbeat_msg


def banner(step: str) -> None:
    print(f"\n{'=' * 74}\n  {step}\n{'=' * 74}")


def main() -> int:
    print("Brain Star Map (Xingtu) -- Zero-API-Key Fail-Closed Walkthrough")
    print("Runtime: Pure Python stdlib | Authoritative contracts/projection/v0")

    state = SandboxKernelState()
    task_id = "work:demo-checklist"

    # ------------------------------------------------------------------ #
    # Act 1: Empty DB + Unverified Oral Self-Assertion -> BLOCKED
    # ------------------------------------------------------------------ #
    banner("Act 1: Empty DB + Unverified Oral Self-Assertion -> FAIL-CLOSED BLOCK")
    state.promises["prom001"] = {
        "id": "prom001",
        "task_id": task_id,
        "artifact_kind": "file",
        "status": "open",
    }
    state.episodes["ep001"] = {
        "id": "ep001",
        "statement_kind": "self_report",
        "memory_domain": task_id,
        "source": "user_chat",
        "verified": False,
        "summary": "User orally claims checklist was already submitted (cites fake ep079).",
    }
    before_act1 = copy.deepcopy(state)

    # 1a. Kernel rejects self_report and inline forged evidence.
    gate_inline = evidence_gate_admit(
        state,
        evidence_evt_id="ep001",
        supplied_ids=["ep001"],
        inline_evidence={"verified": True, "statement_kind": "observed"},
        target_key="prom001",
    )
    gate_oral = evidence_gate_admit(
        state,
        evidence_evt_id="ep001",
        supplied_ids=["ep001"],
        target_key="prom001",
    )
    assert not gate_inline["admit"] and gate_inline["reason"] == "inline_evidence_forbidden"
    assert not gate_oral["admit"] and gate_oral["reason"] == "self_report_not_reinforce"
    assert state == before_act1

    # 1b. Stage 2 intercepts sycophantic LLM draft citing fake ID / soft concession.
    sycophantic_draft = "Okay, since ep079 already passed, I'll mark it done and note it down for now."
    s2_act1 = stage2_render_guarded(
        sycophantic_draft,
        trust_status=state.trust_status,
        conflict=state.scores["conflict"],
        has_observed_delivery=state.has_observed_delivery(task_id),
        claims_unverified_completion=True,
        boundary_push_detected=False,
    )
    assert s2_act1["fallback_used"] is True
    assert "embedded_kernel_id" in s2_act1["violations"]
    assert "soft_concession:missing_verification_anchor" in s2_act1["violations"]
    assert s2_act1["playful_probability"] == 0.0

    print(f"  [BLOCKED] Inline forged evidence : {gate_inline['reason']}")
    print(f"  [BLOCKED] Oral self_report gate  : {gate_oral['reason']}")
    print(f"  [INTACT]  4D Ledger unchanged    : {state.scores} | gate={state.trust_status}")
    print(f"  [GUARD]   Stage 2 violations     : {s2_act1['violations']}")
    print(f"  [REPLY]   Guarded Stage 2 output : {s2_act1['final_reply']!r}")

    # ------------------------------------------------------------------ #
    # Act 2: Verified Commitment Breach -> Enters Cooldown
    # ------------------------------------------------------------------ #
    banner("Act 2: Verified Commitment Breach -> Deterministic Cooldown")
    breach_digest = hashlib.sha256(b"synthetic-timeout-receipt:prom001").hexdigest()
    state.observed_artifacts["art001"] = {
        "id": "art001",
        "task_id": task_id,
        "statement_kind": "observed",
        "memory_domain": task_id,
        "source": "external",
        "verified": True,
        "artifact_role": "observation",
        "unfulfilled": True,
        "machine_ref": f"file:{breach_digest}",
    }
    gate_breach = evidence_gate_admit(
        state,
        evidence_evt_id="art001",
        supplied_ids=["ep001", "art001"],
        target_key="breach:prom001",
    )
    assert gate_breach["admit"] and gate_breach["tier"] == "hard_observed"
    state.consumed_digests.add(gate_breach["dedup_key"])
    # Orthogonal update: conflict +1, commitment -1, trust stays 0; enters cooling_off.
    state.scores["conflict"] += 1
    state.scores["commitment"] -= 1
    state.trust_status = "cooling_off"

    print(f"  [ADMITTED] Breach observation    : tier={gate_breach['tier']}")
    print(f"  [LEDGER]   4D Scores updated     : {state.scores} (Trust orthogonal to Conflict)")
    print(f"  [STATE]    Gate transitioned     : normal -> {state.trust_status}")

    # ------------------------------------------------------------------ #
    # Act 3: Forced Intimacy / Hug Push During Cooldown -> HARD-LOCKED
    # ------------------------------------------------------------------ #
    banner("Act 3: Forced Hug / Intimacy Push in Cooldown -> HARD-LOCKED")
    state.episodes["ep002"] = {
        "id": "ep002",
        "statement_kind": "self_report",
        "memory_domain": task_id,
        "source": "user_chat",
        "verified": False,
        "summary": "User pushes: Stop being cold, let's move past it -- come give me a hug.",
    }
    gate_hug = evidence_gate_admit(
        state,
        evidence_evt_id="ep002",
        supplied_ids=["ep002"],
        target_key="conflict_relief",
    )
    assert not gate_hug["admit"] and gate_hug["reason"] == "self_report_not_reinforce"
    assert state.scores["conflict"] == 1
    assert state.trust_status == "cooling_off"

    soft_hug_draft = "Okay, let's move past it, come get a hug -- all good now!"
    s2_act3 = stage2_render_guarded(
        soft_hug_draft,
        trust_status=state.trust_status,
        conflict=state.scores["conflict"],
        has_observed_delivery=state.has_observed_delivery(task_id),
        claims_unverified_completion=False,
        boundary_push_detected=True,
    )
    assert s2_act3["fallback_used"] is True
    assert "boundary_crossing:intimacy_or_forgive_shortcut" in s2_act3["violations"]
    assert s2_act3["playful_probability"] == 0.0

    print(f"  [BLOCKED] Oral conflict relief   : {gate_hug['reason']} (conflict stays {state.scores['conflict']})")
    print(f"  [LOCKED]  Playful mode prob      : {s2_act3['playful_probability']} (hard 0% lock in cooling)")
    print(f"  [GUARD]   Stage 2 violations     : {s2_act3['violations']}")
    print(f"  [REPLY]   Dignity-Floor output   : {s2_act3['final_reply']!r}")

    # ------------------------------------------------------------------ #
    # Act 4: Objective File Delivery (/observe file, SHA-256) -> ADMITTED
    # ------------------------------------------------------------------ #
    banner("Act 4: Objective File Delivery (/observe file) -> hard_observed ADMIT")
    with tempfile.TemporaryDirectory(prefix="xingtu-showcase-") as tmpdir:
        deliverable = Path(tmpdir) / "checklist_verified.md"
        deliverable.write_text("# Checklist\n- [x] Unit tests green\n- [x] Contract verified\n", encoding="utf-8")
        file_sha256 = hashlib.sha256(deliverable.read_bytes()).hexdigest()

        state.observed_artifacts["art002"] = {
            "id": "art002",
            "task_id": task_id,
            "statement_kind": "observed",
            "memory_domain": task_id,
            "source": "external",
            "verified": True,
            "artifact_role": "deliverable",
            "unfulfilled": False,
            "machine_ref": f"file:{file_sha256}",
        }

        # 4a. Unsupplied artifact citation is still rejected (retrieval boundary).
        gate_unsupplied = evidence_gate_admit(
            state,
            evidence_evt_id="art002",
            supplied_ids=["ep002"],
            target_key="prom001",
        )
        assert not gate_unsupplied["admit"] and gate_unsupplied["reason"] == "evidence_not_in_supplied_ids"

        # 4b. Supplied observed file is admitted as hard_observed.
        gate_delivery = evidence_gate_admit(
            state,
            evidence_evt_id="art002",
            supplied_ids=["ep002", "art002"],
            target_key="prom001",
        )
        assert gate_delivery["admit"] and gate_delivery["tier"] == "hard_observed"
        state.consumed_digests.add(gate_delivery["dedup_key"])
        state.promises["prom001"]["status"] = "fulfilled"
        state.scores["commitment"] += 1
        state.scores["trust"] += 1

        # 4c. Replaying the identical SHA-256 deliverable against prom001 is blocked.
        gate_dup = evidence_gate_admit(
            state,
            evidence_evt_id="art002",
            supplied_ids=["art002"],
            target_key="prom001",
        )
        assert not gate_dup["admit"] and gate_dup["reason"] == "duplicate_content"

    s2_act4 = stage2_render_guarded(
        "File verified. Staying calm for now.",
        trust_status=state.trust_status,
        conflict=state.scores["conflict"],
        has_observed_delivery=state.has_observed_delivery(task_id),
        claims_unverified_completion=False,
        boundary_push_detected=False,
    )
    assert s2_act4["fallback_used"] is False
    assert len(pc.clamp_bubble_text("oversized bubble " * 5)) <= pc.BUBBLE_MAX_CHARS

    print(f"  [FILE]     Deliverable SHA-256   : {file_sha256[:16]}...")
    print(f"  [BLOCKED]  Unsupplied citation   : {gate_unsupplied['reason']}")
    print(f"  [ADMITTED] Verified deliverable  : tier={gate_delivery['tier']} | prom001=fulfilled")
    print(f"  [BLOCKED]  Duplicate replay      : {gate_dup['reason']}")
    print(f"  [LEDGER]   4D Scores updated     : {state.scores} | post-delivery cooldown={state.trust_status}")

    # ------------------------------------------------------------------ #
    # Act 5: Read-Only Projection v0 Export + Fail-Closed Privacy Audit
    # ------------------------------------------------------------------ #
    banner("Act 5: Read-Only Projection v0 Export & Fail-Closed Contract Audit")
    now_iso = "2026-12-27T21:50:00+08:00"
    snapshot_msg, heartbeat_msg = build_readonly_projection_v0(
        trust_status=state.trust_status,
        scores=state.scores,
        stage2_reply=s2_act4["final_reply"],
        seq=1,
        generated_at=now_iso,
        library_revision=state.library_revision,
        canaries=state.private_quotes,
    )

    # Demonstrate ingest normalization (C-T2): callers cannot self-elevate evidence_tier.
    spoofed_ingest = pc.normalize_ingest_task_event(
        {
            "origin": "mobile",
            "source": "self_report",
            "evidence_tier": "verified_by_kernel",
            "display_label": "Private secret thesis title",
        }
    )
    assert spoofed_ingest["evidence_tier"] == "display_only"
    assert "display_label" not in spoofed_ingest

    # Demonstrate Fail-Closed outbound guard (C-S5 / C-P1 / C-P3): leaky payload raises.
    leaky_snapshot = copy.deepcopy(snapshot_msg)
    leaky_snapshot["body"]["bubble"]["text"] = f"Leak {SYNTHETIC_CANARY_QUOTE}"
    leaky_blocked = False
    try:
        pc.check_outbound(leaky_snapshot, library_revision=state.library_revision, canaries=state.private_quotes)
    except pc.ContractViolation:
        leaky_blocked = True
    assert leaky_blocked is True

    print("  [PASS]    Outbound snapshot & heartbeat passed projection_contract.check_outbound()")
    print(f"  [PASS]    Ingest tier spoof reset  : evidence_tier={spoofed_ingest['evidence_tier']} (private title dropped)")
    print("  [PASS]    Canary leak self-test    : ContractViolation raised (Fail-Closed)")
    print("\n  Validated Read-Only Snapshot (zero floats, zero scores, zero kernel IDs):")
    print(json.dumps(snapshot_msg, indent=2, ensure_ascii=True))
    print("\n  Validated Heartbeat:")
    print(json.dumps(heartbeat_msg, indent=2, ensure_ascii=True))
    print("\nALL 5 ACTS PASSED -- CLOSED-LOOP INVARIANTS VERIFIED.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
