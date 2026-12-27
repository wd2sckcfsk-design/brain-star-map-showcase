# contracts/projection/v0 — handoff to Line A

Approved 2026-12-21 (user final say). Spec: `projection_protocol_v0.md` (outside this folder).

## Drop-in
Copy this folder verbatim into the Line A repo at `contracts/projection/v0/` on a working branch
(never `main`). The C1 repo pins it by commit and must not edit it.

## Run
```
python -m unittest discover -s contracts/projection/v0 -p "test_*.py"
```
Stdlib only. No DB, no network, no live library. 20 tests, 0 skip.
Verified locally on Python 3.14.7 (Windows), with and without `jsonschema` installed.

## What is covered here vs. still owed by Line A

| Covered here (pure contract) | Still owed in Line A kernel tests |
| --- | --- |
| C-S1 C-S3 C-S4 C-S5 | C-S2 (property test over sandbox states) |
| C-P1 C-P2 C-P3 C-P4 C-P5 | C-P6 C-P7 (client side, C1 repo) |
| C-T1 C-T2 (ingest normalization) | C-R1..C-R6, C-T3..C-T8 |
| C-C1 C-C3, schema/validator drift guard | C-C2 (stance vs Stage 1), C-C4, C-D*, C-L* |

## Adoption checklist for 主程
1. Align `KERNEL_ID_RE` prefixes in `projection_contract.py` with the kernel's real id scheme (C-P2).
2. Projection builder must call `check_outbound(msg, library_revision=..., canaries=...)` before every send;
   on `ContractViolation` do not send and log (C-S5).
3. Feed the sandbox canary quote fixture into `canaries` in kernel-side tests (C-P3).
4. Do not touch frozen files (`auto_review.py`, `evidence_ledger.py`, `confession_lifecycle.py`).

## SHA-256 at handoff
```
f68e6a1a2f4172ebbfe1292c41b2392ef1e3a24a9c17abe06ab0a1f685e5b093  examples.json
966c932d89bd67b008c3c642de31fa7c66e58bc0541047be5bcc8e11e89ffeb7  projection_contract.py
a770dffb08add8319df31f26046c6deedf2638fb4089131df644e8471e351eaa  projection_v0.schema.json
01f03317e01280ffdcd16eb41aff68166382fd3f3ca741d4aecc4552e1c89bba  test_projection_contract.py
```
