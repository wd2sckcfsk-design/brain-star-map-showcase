#!/usr/bin/env python3
"""Projection protocol v0 contract: dependency-free validator and privacy scans.

Pure functions only. No disk I/O, no DB imports, no network. The projection
builder must call ``check_outbound`` on every message before sending it
(Fail-Closed self-check, contract C-S5). A failed check means "do not send".

This module mirrors ``projection_v0.schema.json``. The schema file stays the
single source of truth; ``test_projection_contract`` keeps the two in step.
"""
from __future__ import annotations

import hashlib
import json
import re
import secrets
from typing import Any, Iterable

PROTOCOL = "xingtu.projection"
SCHEMA_MAJOR = "0"

MSG_TYPES = ("snapshot", "task_event", "heartbeat")
EXPRESSION_STATES = ("relaxed", "calm", "restrained", "alert", "isolated")
INTENSITIES = ("low", "mid", "high")
GATE_STATES = ("open", "cooling", "hidden")
SENSITIVITIES = ("neutral", "personal")
ORIGINS = ("pc", "mobile", "cloud")
SOURCES = ("self_report", "app_sync", "machine_receipt")
EVIDENCE_TIERS = ("display_only", "pending_verification", "verified_by_kernel")
CELEBRATIONS = ("none", "small", "medium")

DEFAULT_SOURCE = "self_report"
DEFAULT_EVIDENCE_TIER = "display_only"
UNVERIFIABLE_SOURCES = frozenset({"self_report", "app_sync"})

BUBBLE_MAX_CHARS = 40
LABEL_MAX_CHARS = 24
TTL_RANGE = (3, 60)
STALE_RANGE = (10, 3600)

# Generic labels only. Never a private task title (contract C-P5).
LABEL_WHITELIST = frozenset(
    {
        "完成一项任务",
        "提交了代码",
        "交付了文件",
        "完成了学习",
        "完成了练习",
    }
)

# Contract C-P1. Matched case-insensitively against every key, at any depth.
FORBIDDEN_KEYS = frozenset(
    {
        "quotes",
        "quote",
        "trust",
        "closeness",
        "commitment",
        "conflict",
        "delta",
        "weight",
        "library_revision",
        "task_id",
    }
)
FORBIDDEN_KEY_PREFIXES = ("score", "claim", "episode")

# Contract C-P2. Align prefixes with the kernel's real id scheme before adoption.
KERNEL_ID_RE = re.compile(r"^(ep|cl|em|ask|evt)[-_]?\d+$", re.IGNORECASE)

_REVISION_RE = re.compile(r"^pr-[0-9a-f]{16}$")
_EVENT_KEY_RE = re.compile(r"^te-[A-Za-z0-9]{12}$")
_VERSION_RE = re.compile(r"^0\.[0-9]+\.[0-9]+$")
_KERNEL_TAG_RE = re.compile(r"^v[0-9]+\.[0-9]+(\.[0-9]+)?(-[a-z0-9]+)?$")
_TIME_RE = re.compile(
    r"^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$"
)
_EVENT_KEY_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"


class ContractViolation(Exception):
    """Outbound message failed the contract. Caller must not send it."""

    def __init__(self, errors: list[str]):
        super().__init__("; ".join(errors))
        self.errors = errors


# --------------------------------------------------------------------------- #
# Structural validation (mirrors the JSON Schema)
# --------------------------------------------------------------------------- #

def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _keys_exact(obj: dict, required: Iterable[str], optional: Iterable[str], where: str, errors: list[str]) -> None:
    required = tuple(required)
    allowed = set(required) | set(optional)
    for key in required:
        if key not in obj:
            errors.append(f"{where}: missing {key}")
    for key in obj:
        if key not in allowed:
            errors.append(f"{where}: unexpected field {key}")


def _enum(obj: dict, key: str, allowed: tuple, where: str, errors: list[str]) -> None:
    if key in obj and obj[key] not in allowed:
        errors.append(f"{where}.{key}: {obj[key]!r} not in {allowed}")


def _int_range(obj: dict, key: str, lo: int, hi: int, where: str, errors: list[str]) -> None:
    if key not in obj:
        return
    value = obj[key]
    if not _is_int(value) or not lo <= value <= hi:
        errors.append(f"{where}.{key}: must be int in [{lo}, {hi}]")


def _pattern(obj: dict, key: str, regex: re.Pattern, where: str, errors: list[str]) -> None:
    if key in obj and (not isinstance(obj[key], str) or not regex.match(obj[key])):
        errors.append(f"{where}.{key}: bad format")


def _validate_snapshot(body: dict, errors: list[str]) -> None:
    w = "snapshot"
    _keys_exact(
        body,
        ("projection_revision", "expression_state", "intensity", "gate_state", "bubble", "stale_after_s"),
        (),
        w,
        errors,
    )
    _pattern(body, "projection_revision", _REVISION_RE, w, errors)
    _enum(body, "expression_state", EXPRESSION_STATES, w, errors)
    _enum(body, "intensity", INTENSITIES, w, errors)
    _enum(body, "gate_state", GATE_STATES, w, errors)
    _int_range(body, "stale_after_s", *STALE_RANGE, w, errors)
    if body.get("gate_state") == "hidden" and body.get("expression_state") != "isolated":
        errors.append("snapshot: hidden gate_state requires expression_state=isolated")
    if "bubble" in body and body["bubble"] is not None:
        bubble = body["bubble"]
        if not isinstance(bubble, dict):
            errors.append("snapshot.bubble: must be null or object")
            return
        _keys_exact(bubble, ("text", "sensitivity", "ttl_s"), (), "bubble", errors)
        text = bubble.get("text")
        if not isinstance(text, str) or not 1 <= len(text) <= BUBBLE_MAX_CHARS:
            errors.append(f"bubble.text: must be 1..{BUBBLE_MAX_CHARS} chars")
        _enum(bubble, "sensitivity", SENSITIVITIES, "bubble", errors)
        _int_range(bubble, "ttl_s", *TTL_RANGE, "bubble", errors)


def _validate_task_event(body: dict, errors: list[str]) -> None:
    w = "task_event"
    _keys_exact(
        body,
        ("event_key", "origin", "source", "evidence_tier", "celebration"),
        ("display_label",),
        w,
        errors,
    )
    _pattern(body, "event_key", _EVENT_KEY_RE, w, errors)
    _enum(body, "origin", ORIGINS, w, errors)
    _enum(body, "source", SOURCES, w, errors)
    _enum(body, "evidence_tier", EVIDENCE_TIERS, w, errors)
    _enum(body, "celebration", CELEBRATIONS, w, errors)
    if "display_label" in body:
        label = body["display_label"]
        if not isinstance(label, str) or not 1 <= len(label) <= LABEL_MAX_CHARS:
            errors.append(f"task_event.display_label: must be 1..{LABEL_MAX_CHARS} chars")
    if body.get("source") in UNVERIFIABLE_SOURCES and body.get("evidence_tier") != DEFAULT_EVIDENCE_TIER:
        errors.append("task_event: self_report/app_sync can only be display_only")


def _validate_heartbeat(body: dict, errors: list[str]) -> None:
    w = "heartbeat"
    _keys_exact(body, ("kernel_tag", "projection_revision"), (), w, errors)
    _pattern(body, "kernel_tag", _KERNEL_TAG_RE, w, errors)
    _pattern(body, "projection_revision", _REVISION_RE, w, errors)


def validate_message(msg: Any) -> list[str]:
    """Return structural errors; empty list means the message matches schema v0."""
    errors: list[str] = []
    if not isinstance(msg, dict):
        return ["message: must be an object"]
    _keys_exact(msg, ("protocol", "schema_version", "msg_type", "seq", "generated_at", "body"), (), "envelope", errors)
    if msg.get("protocol") != PROTOCOL:
        errors.append("envelope.protocol: wrong value")
    _pattern(msg, "schema_version", _VERSION_RE, "envelope", errors)
    _enum(msg, "msg_type", MSG_TYPES, "envelope", errors)
    if "seq" in msg and (not _is_int(msg["seq"]) or msg["seq"] < 0):
        errors.append("envelope.seq: must be int >= 0")
    _pattern(msg, "generated_at", _TIME_RE, "envelope", errors)
    body = msg.get("body")
    if not isinstance(body, dict):
        errors.append("envelope.body: must be an object")
        return errors
    kind = msg.get("msg_type")
    if kind == "snapshot":
        _validate_snapshot(body, errors)
    elif kind == "task_event":
        _validate_task_event(body, errors)
    elif kind == "heartbeat":
        _validate_heartbeat(body, errors)
    return errors


# --------------------------------------------------------------------------- #
# Privacy scans (C-S3, C-P1..C-P5)
# --------------------------------------------------------------------------- #

def _walk(value: Any, path: str = "$"):
    yield path, None, value
    if isinstance(value, dict):
        for key, item in value.items():
            yield path, key, None
            yield from _walk(item, f"{path}.{key}")
    elif isinstance(value, list):
        for index, item in enumerate(value):
            yield from _walk(item, f"{path}[{index}]")


def scan_privacy(
    msg: Any,
    *,
    library_revision: str | None = None,
    canaries: Iterable[str] = (),
) -> list[str]:
    """Return privacy violations. Independent of structural validity."""
    errors: list[str] = []
    canary_list = [c for c in canaries if isinstance(c, str) and c]
    for path, key, value in _walk(msg):
        if key is not None:
            lowered = str(key).lower()
            if lowered in FORBIDDEN_KEYS or lowered.startswith(FORBIDDEN_KEY_PREFIXES):
                errors.append(f"C-P1 forbidden key {key!r} at {path}")
            continue
        if isinstance(value, float):
            errors.append(f"C-S3 float at {path}")
        elif isinstance(value, str):
            if KERNEL_ID_RE.match(value.strip()):
                errors.append(f"C-P2 kernel-id-like value at {path}")
            for canary in canary_list:
                if canary in value:
                    errors.append(f"C-P3 canary leaked at {path}")
            if library_revision and len(library_revision) >= 8:
                for start in range(len(library_revision) - 7):
                    if library_revision[start : start + 8] in value:
                        errors.append(f"C-P4 library_revision fragment at {path}")
                        break
    body = msg.get("body") if isinstance(msg, dict) else None
    if isinstance(body, dict) and "display_label" in body and body["display_label"] not in LABEL_WHITELIST:
        errors.append("C-P5 display_label not in whitelist")
    return errors


def check_outbound(
    msg: Any,
    *,
    library_revision: str | None = None,
    canaries: Iterable[str] = (),
) -> None:
    """Fail-Closed self-check (C-S5). Raise instead of sending a bad message."""
    errors = validate_message(msg) + scan_privacy(msg, library_revision=library_revision, canaries=canaries)
    if errors:
        raise ContractViolation(errors)


# --------------------------------------------------------------------------- #
# Builder helpers (C-S4, C-C3)
# --------------------------------------------------------------------------- #

def clamp_bubble_text(text: str) -> str:
    """Trim whitespace and cut to the protocol limit. Builder-side only."""
    cleaned = " ".join(str(text).split())
    return cleaned[:BUBBLE_MAX_CHARS]


def derive_projection_revision(kernel_tag: str, snapshot_body: dict) -> str:
    """One-way digest over projected discrete content only. Never fed library_revision."""
    body = {k: v for k, v in snapshot_body.items() if k != "projection_revision"}
    canonical = json.dumps(body, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    digest = hashlib.sha256(f"xingtu.projection.v0|{kernel_tag}|{canonical}".encode("utf-8")).hexdigest()
    return "pr-" + digest[:16]


# --------------------------------------------------------------------------- #
# Ingest normalization for three-end task events (C-T1, C-T2)
# --------------------------------------------------------------------------- #

def mint_event_key() -> str:
    return "te-" + "".join(secrets.choice(_EVENT_KEY_ALPHABET) for _ in range(12))


def normalize_ingest_task_event(raw: dict) -> dict:
    """Ingest layer: callers can never set evidence_tier. Always reset to display_only.

    Only the kernel, after evidence_gate.admit(), may later emit a higher tier.
    Unknown sources degrade to self_report. Private titles are dropped.
    """
    raw = raw if isinstance(raw, dict) else {}
    source = raw.get("source")
    if source not in SOURCES:
        source = DEFAULT_SOURCE
    origin = raw.get("origin") if raw.get("origin") in ORIGINS else "pc"
    key = raw.get("event_key")
    if not isinstance(key, str) or not _EVENT_KEY_RE.match(key):
        key = mint_event_key()
    celebration = raw.get("celebration") if raw.get("celebration") in CELEBRATIONS else "small"
    event = {
        "event_key": key,
        "origin": origin,
        "source": source,
        "evidence_tier": DEFAULT_EVIDENCE_TIER,
        "celebration": celebration,
    }
    label = raw.get("display_label")
    if label in LABEL_WHITELIST:
        event["display_label"] = label
    return event
