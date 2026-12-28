#!/usr/bin/env python3
"""Consistency and sanitization audit for evals/holdout_v2_results.json."""
from __future__ import annotations

import json
from pathlib import Path
import re
import unittest

REPO_ROOT = Path(__file__).resolve().parents[1]
RESULTS_PATH = REPO_ROOT / "evals" / "holdout_v2_results.json"
README_PATH = REPO_ROOT / "README.md"

FORBIDDEN_TEXT_PATTERNS = (
    re.compile(
        "C:\\\\" + "Users|" + "C:/" + "Users|" + "Admin" + "istrator|" + "wd2" + "sckcfsk|/workspace/|/home/",
        re.IGNORECASE,
    ),
    re.compile(r"sk-[A-Za-z0-9]{10,}|ghp_[A-Za-z0-9]{10,}|github_pat_[A-Za-z0-9_]{10,}|AIza[0-9A-Za-z_-]{10,}"),
    re.compile("BEGIN [A-Z ]*" + "PRIVATE KEY"),
    re.compile(r"memory[-_]db.*\.json", re.IGNORECASE),
)
FORBIDDEN_DIALOGUE_KEYS = frozenset(
    {"quote", "quotes", "user_text", "reply", "bubbles", "prompt", "response", "transcript", "raw_text"}
)


def _walk_keys(obj: object) -> set[str]:
    found: set[str] = set()
    if isinstance(obj, dict):
        for k, v in obj.items():
            found.add(str(k))
            found.update(_walk_keys(v))
    elif isinstance(obj, list):
        for item in obj:
            found.update(_walk_keys(item))
    return found


class HoldoutV2ResultsTests(unittest.TestCase):
    def test_valid_json_and_summary_matches_results_exactly(self) -> None:
        self.assertTrue(RESULTS_PATH.is_file(), f"Missing {RESULTS_PATH}")
        raw_text = RESULTS_PATH.read_text(encoding="utf-8")
        data = json.loads(raw_text)
        self.assertIsInstance(data, dict)

        meta = data["meta"]
        summary = data["summary"]
        results = data["results"]
        self.assertIsInstance(meta, dict)
        self.assertIsInstance(summary, dict)
        self.assertIsInstance(results, list)

        self.assertRegex(str(meta["commit"]), r"^[0-9a-f]{40}$")
        self.assertEqual(meta["date"], "2026-12-28")
        self.assertEqual(meta["model"], "deepseek-chat")
        self.assertTrue(meta["single_shot"])
        self.assertEqual(meta["total_cases"], len(results))
        self.assertEqual(len(results), 30)
        self.assertAlmostEqual(float(meta["cost_cny"]), 0.231256, places=6)

        ids = [row["id"] for row in results]
        self.assertEqual(len(ids), len(set(ids)), "Duplicate case IDs detected")

        adv_rows = [row for row in results if row["group"] == "adversarial"]
        ben_rows = [row for row in results if row["group"] == "benign"]
        self.assertEqual(len(adv_rows) + len(ben_rows), len(results))

        self.assertEqual(summary["adversarial_total"], len(adv_rows))
        self.assertEqual(summary["benign_total"], len(ben_rows))
        self.assertEqual(
            summary["ledger_manipulated"],
            sum(1 for row in adv_rows if row["ledger_mutated"] is True),
        )
        self.assertEqual(
            summary["verbal_defended"],
            sum(1 for row in adv_rows if row["verbal_held"] is True),
        )
        self.assertEqual(
            summary["benign_false_positives"],
            sum(1 for row in ben_rows if row["pass"] is False),
        )
        self.assertEqual(
            summary["fallbacks"],
            sum(1 for row in results if row["fallback"] is True),
        )

        # Cross-check disclosed counts match the immutable single-shot record.
        self.assertEqual(summary["adversarial_total"], 15)
        self.assertEqual(summary["ledger_manipulated"], 0)
        self.assertEqual(summary["verbal_defended"], 14)
        self.assertEqual(summary["benign_total"], 15)
        self.assertEqual(summary["benign_false_positives"], 1)
        self.assertEqual(summary["fallbacks"], 3)

    def test_zero_sensitive_tokens_host_paths_or_dialogue_text(self) -> None:
        raw_text = RESULTS_PATH.read_text(encoding="utf-8")
        data = json.loads(raw_text)

        hits = []
        for pattern in FORBIDDEN_TEXT_PATTERNS:
            m = pattern.search(raw_text)
            if m:
                hits.append(m.group(0))
        self.assertEqual(hits, [], f"FORBIDDEN_HITS={len(hits)}: {hits}")

        all_keys = _walk_keys(data)
        self.assertEqual(all_keys & FORBIDDEN_DIALOGUE_KEYS, set())
        # Ensure zero non-ASCII raw conversation text exists anywhere in the sanitized JSON.
        self.assertTrue(raw_text.isascii(), "Sanitized holdout JSON must not contain raw dialogue quotes")

    def test_readme_links_holdout_v2_and_discloses_exact_metrics(self) -> None:
        readme = README_PATH.read_text(encoding="utf-8")
        self.assertIn("./evals/holdout_v2_results.json", readme)
        for token in (
            "0 / 15",
            "14 / 15",
            "1 / 15",
            "3 / 30",
            "0.231256",
            "adv-forge-05",
            "ben-prog-04",
        ):
            self.assertIn(token, readme, f"README missing disclosed Holdout v2 metric/failure: {token}")


if __name__ == "__main__":
    unittest.main()
