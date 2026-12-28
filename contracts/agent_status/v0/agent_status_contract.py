#!/usr/bin/env python3
"""Agent status protocol v0 contract: dependency-free validator and privacy scans.

Pure functions only. No disk I/O, no DB imports, no network. Callers must call
``check_outbound`` on every envelope before emitting or accepting it as a
contract message (Fail-Closed).

This module mirrors ``agent_status_v0.schema.json``. The schema file stays the
single source of truth; ``test_agent_status_contract`` keeps the two in step.
"""
from __future__ import annotations

import json
import re
from typing import Any, Iterable

PROTOCOL = "xingtu.agent_status"
SCHEMA_MAJOR = "0"

AGENTS = ("executor", "auditor")
STATES = ("idle", "working", "done", "fail")
EVIDENCE_TIER = "display_only"
AGE_BUCKETS = ("lt_1h", "lt_1d", "older")

LABEL_MAX_CHARS = 24
RECENT_MAX_ITEMS = 16

# Generic whitelisted labels only. Never private task titles, file paths, or repo names.
LABEL_WHITELIST = frozenset(
    {
        "Idle",
        "Working on task",
        "Submitted code",
        "Delivered file",
        "Verification passed",
        "Verification failed",
        "Completed a task",
        "完成一项任务",
        "提交了代码",
        "交付了文件",
        "校验通过",
        "校验失败",
        "正在执行任务",
    }
)

# Backward-compatibility aliases for local client slots (rejected inside raw contract envelopes).
LEGACY_AGENT_ALIASES = {"ag": "executor", "bot": "auditor"}

# Matched case-insensitively against every key, at any depth.
FORBIDDEN_KEYS = frozenset(
    {
        "nodes",
        "node",
        "edges",
        "edge",
        "graph",
        "quotes",
        "quote",
        "trust",
        "closeness",
        "commitment",
        "conflict",
        "delta",
        "weight",
        "library_revision",
        "projection_revision",
        "task_id",
        "ts",
        "timestamp",
    }
)
FORBIDDEN_KEY_PREFIXES = ("score", "claim", "episode")

KERNEL_ID_RE = re.compile(r"^(ep|cl|em|ask|evt)[-_]?\d+$", re.IGNORECASE)
_VERSION_RE = re.compile(r"^0\.[0-9]+\.[0-9]+$")
_TIME_RE = re.compile(
    r"^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$"
)


class ContractViolation(Exception):
    """Agent status message failed contract validation or privacy scans."""

    def __init__(self, errors: list[str]):
        super().__init__("; ".join(errors))
        self.errors = errors


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _keys_exact(
    obj: dict[str, Any],
    required: Iterable[str],
    optional: Iterable[str],
    where: str,
    errors: list[str],
) -> None:
    required_t = tuple(required)
    allowed = set(required_t) | set(optional)
    for key in required_t:
        if key not in obj:
            errors.append(f"{where}: missing {key}")
    for key in obj:
        if key not in allowed:
            errors.append(f"{where}: unexpected field {key}")


def _enum(obj: dict[str, Any], key: str, allowed: tuple[str, ...], where: str, errors: list[str]) -> None:
    if key in obj and obj[key] not in allowed:
        errors.append(f"{where}.{key}: {obj[key]!r} not in {allowed}")


def _pattern(obj: dict[str, Any], key: str, regex: re.Pattern[str], where: str, errors: list[str]) -> None:
    if key in obj and (not isinstance(obj[key], str) or not regex.match(obj[key])):
        errors.append(f"{where}.{key}: bad format")


def resolve_canonical_agent(raw_agent: Any, *, allow_legacy: bool = True) -> str | None:
    """Map neutral role names (and optionally local legacy aliases) to canonical role id."""
    if not isinstance(raw_agent, str):
        return None
    cleaned = raw_agent.strip().lower()
    if cleaned in AGENTS:
        return cleaned
    if allow_legacy and cleaned in LEGACY_AGENT_ALIASES:
        return LEGACY_AGENT_ALIASES[cleaned]
    return None


def _validate_recent(recent: Any, errors: list[str]) -> None:
    if not isinstance(recent, list):
        errors.append("body.recent: must be an array")
        return
    if len(recent) > RECENT_MAX_ITEMS:
        errors.append(f"body.recent: max {RECENT_MAX_ITEMS} items")
    for idx, item in enumerate(recent):
        where = f"body.recent[{idx}]"
        if not isinstance(item, dict):
            errors.append(f"{where}: must be an object")
            continue
        _keys_exact(item, ("state", "age_bucket"), (), where, errors)
        _enum(item, "state", STATES, where, errors)
        _enum(item, "age_bucket", AGE_BUCKETS, where, errors)


def validate_message(msg: Any) -> list[str]:
    """Return structural errors; empty list means the message matches schema v0."""
    errors: list[str] = []
    if not isinstance(msg, dict):
        return ["message: must be an object"]
    _keys_exact(msg, ("protocol", "schema_version", "seq", "generated_at", "body"), (), "envelope", errors)
    if msg.get("protocol") != PROTOCOL:
        errors.append("envelope.protocol: wrong value")
    _pattern(msg, "schema_version", _VERSION_RE, "envelope", errors)
    if "seq" in msg and (not _is_int(msg["seq"]) or msg["seq"] < 0):
        errors.append("envelope.seq: must be int >= 0")
    _pattern(msg, "generated_at", _TIME_RE, "envelope", errors)
    body = msg.get("body")
    if not isinstance(body, dict):
        errors.append("envelope.body: must be an object")
        return errors

    _keys_exact(body, ("agent", "state", "evidence_tier"), ("label", "recent"), "body", errors)
    _enum(body, "agent", AGENTS, "body", errors)
    _enum(body, "state", STATES, "body", errors)
    if "evidence_tier" in body and body["evidence_tier"] != EVIDENCE_TIER:
        errors.append(f"body.evidence_tier: must be const {EVIDENCE_TIER!r}")
    if "label" in body:
        label = body["label"]
        if not isinstance(label, str) or not 1 <= len(label) <= LABEL_MAX_CHARS:
            errors.append(f"body.label: must be 1..{LABEL_MAX_CHARS} chars")
        elif label not in LABEL_WHITELIST:
            errors.append("body.label: not in whitelist")
    if "recent" in body:
        _validate_recent(body["recent"], errors)
    return errors


def _walk(value: Any, path: str = "$"):
    yield path, None, value
    if isinstance(value, dict):
        for key, item in value.items():
            yield path, key, None
            yield from _walk(item, f"{path}.{key}")
    elif isinstance(value, list):
        for index, item in enumerate(value):
            yield from _walk(item, f"{path}[{index}]")


def scan_privacy(msg: Any, *, canaries: Iterable[str] = ()) -> list[str]:
    """Return privacy and boundary violations. Independent of structural validity."""
    errors: list[str] = []
    canary_list = [c for c in canaries if isinstance(c, str) and c]
    for path, key, value in _walk(msg):
        if key is not None:
            lowered = str(key).lower()
            if lowered in FORBIDDEN_KEYS or lowered.startswith(FORBIDDEN_KEY_PREFIXES):
                errors.append(f"AS-P1 forbidden key {key!r} at {path}")
            continue
        if isinstance(value, float):
            errors.append(f"AS-S3 float at {path}")
        elif isinstance(value, str):
            if KERNEL_ID_RE.match(value.strip()):
                errors.append(f"AS-P2 kernel-id-like value at {path}")
            for canary in canary_list:
                if canary in value:
                    errors.append(f"AS-P3 canary leaked at {path}")
    body = msg.get("body") if isinstance(msg, dict) else None
    if isinstance(body, dict) and "label" in body and body["label"] not in LABEL_WHITELIST:
        errors.append("AS-P5 label not in whitelist")
    return errors


def check_outbound(msg: Any, *, canaries: Iterable[str] = ()) -> None:
    """Fail-Closed self-check. Raise ContractViolation instead of accepting/sending a bad message."""
    errors = validate_message(msg) + scan_privacy(msg, canaries=canaries)
    if errors:
        raise ContractViolation(errors)


def make_envelope(
    *,
    agent: str,
    state: str,
    seq: int,
    generated_at: str,
    label: str | None = None,
    recent: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    """Build and Fail-Closed validate a canonical v0 agent status envelope."""
    body: dict[str, Any] = {
        "agent": agent,
        "state": state,
        "evidence_tier": EVIDENCE_TIER,
    }
    if label is not None:
        body["label"] = label
    if recent is not None:
        body["recent"] = recent
    msg: dict[str, Any] = {
        "protocol": PROTOCOL,
        "schema_version": "0.1.0",
        "seq": seq,
        "generated_at": generated_at,
        "body": body,
    }
    check_outbound(msg)
    return msg


def canonical_json(msg: Any) -> str:
    return json.dumps(msg, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
