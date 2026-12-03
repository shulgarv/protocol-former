---
date: 2026-12-03
branch: main
repository: protocol-former
topic: PF-13 empty-vault first result on the public minimum
status: PF13-first-result-slice-accepted
---

# Protocol Former — minimum-host first result checkpoint

Start with the [updated matrix](../../../RELEASE_READINESS.md), [native validation](../validation/2026-12-03_pf13-minimum-first-run.md) and [frozen evidence](../validation/2026-12-03_pf13-minimum-first-run/README.md).

- Exact 1.7.4 on Linux ARM64, fresh synthetic vault, offline Chromium, default roots and floating Runner, English/light. Six observations in `pf13-first-run.pKAQba`: Escape without content creation, separate demo-note and demo-protocol opt-ins, real Enter with one persisted line, and both filename collisions refused. All exact file bytes checked after quit, owned processes and port 9233 cleared. Zero guarded registry attempts, renderer HTTP(S) or page errors. Configured-vault minimum-host flow was not rerun.
- `check:release` exited 0 (2030 passed / 2 opt-in skipped). Strict `check:publication` still exits 1 on historical `3.7.2 → 1.5.7` vs source `1.7.4`; no runtime code, version history, retention or remote changes.

## Next

PF-01–PF-12 remain locally prepared; PF-13 is open. The next self-contained candidate is the [already bounded synthetic Library reconciliation slice](../validation/2026-12-02_pf13-library-native.md) on the exact minimum **1.7.4**: interrupted send → loopback GET reconciliation, explicit retry (in-process simulation only; zero HTTP POST), unsafe/rejected URL non-clickability, unchanged frozen payload/endpoint/digest. Do not replay accepted 1.15.1 or 1.7.4 cases without a regression. The rest of the matrix remains as documented; physical external sync needs a real second endpoint and synthetic data.

Screen-reader work remains deferred by the owner; do not schedule it or work around the [stock 1.15.1 state discrepancy](../validation/2026-12-02_pf13-toggle-state-isolation.md). Keyboard and focus remain in scope. Use only synthetic vaults, with `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=` for build/check/test. No real vault, production transport, HTTP POST, system/Hermes/other-profile changes, push/tag/bump/release/catalogue. Keep the 150 historical mappings and keep-all-stable/no-overwrite unchanged.
