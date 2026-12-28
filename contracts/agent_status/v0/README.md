# contracts/agent_status/v0

Self-reported, unverified runtime status protocol (`display_only`) for neutral companion roles: **`executor`** and **`auditor`**.

Strictly separate from kernel-backed `contracts/projection/v0/` (`xingtu.projection/0.1.0`):
- `agent` enum allows **only** `["executor", "auditor"]` (local clients may map legacy aliases `ag -> executor`, `bot -> auditor` outside the wire envelope).
- `evidence_tier` is locked to `const "display_only"` and can never be elevated.
- Graph topology fields (`nodes`, `edges`, `graph`), floats, raw timestamps (`ts`, `timestamp`), ledger fields, and private task titles are forbidden.
- `recent` history items allow only discrete `state` + `age_bucket` (`lt_1h` / `lt_1d` / `older`).
- `label` allows only generic whitelisted phrases.

## Run
```
python -m unittest discover -s contracts/agent_status/v0 -p "test_*.py"
```
Stdlib only. No DB, no network, no live library.

## SHA-256 (LF)
```
f531db01952c09f09f2714d20f4310f2da778ed6745a569abc5eca37caad3e28  agent_status_contract.py
fcc9df275ca8ce88d78d97608a4d0393a20eb5abe55ba2c8630ead996e10573b  agent_status_v0.schema.json
ca9c0ba5b141f3605e756370a222956d33df04990876778bbeb991abfc61728b  examples.json
63c879e5d1846aa654309c05a60d69ebaacb67f180cf6309b773fb8528305cb7  test_agent_status_contract.py
```
