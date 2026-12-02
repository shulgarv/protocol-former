---
date: 2026-12-02
author: Hermes
branch: main
repository: protocol-former
topic: "PF-13 native protocol picker"
status: PF13-partial-picker-verified
---

# Protocol Former — native picker checkpoint

Start here after [Library reconciliation](2026-12-02_pf13-library-native-checkpoint.md). See [picker report](../validation/2026-12-02_pf13-picker-native.md), [frozen evidence](../validation/2026-12-02_pf13-picker-native/README.md), and [readiness](../../../RELEASE_READINESS.md).

- Clean entry `f040419656f2002e3f5f4c41e1047a8643060fa5`; this milestone adds verification, documentation and evidence only. No plugin source/dependency/release change. Verify live Git before resuming; not deployed.
- **9/9 native scenarios** on official isolated Obsidian 1.15.1, EN, with real ArrowDown/ArrowUp/Enter/Escape. Partial and exact behavior, duplicate relative paths, name-only Run search, Escape, empty/whitespace guards, existing-first Enter, explicit Create in mixed/no-result cases. Two new synthetic `.rp.json` read back; four originals unchanged; four raw AX captures. Safe gate **38 focused / 2028 full passed**, 2 opt-in skipped. Native host and private display closed; CDP 9233 free.
- Do not repeat accepted picker, Library, target-delete, storage or editor subsets absent relevant regression. PF-13 remains OPEN, including exact minimum 1.7.2, actual screen reader/native stock checked-state discrepancy, physical sync and other unchecked matrix rows.

## Next

Reconcile the remaining current-host Runner lifecycle coverage against the first native ledger and [readiness matrix](../../../RELEASE_READINESS.md). Take a bounded close/output subset for actual command/menu close and graceful app exit with unsent answer or dirty conclusion, and cross-presentation gaps where not already verified. Record output/retention/disposal separately; do not infer session persistence or promise recovery on forced exit. Keep physical sync and the exact minimum separate from local/native tests; do not silently substitute a nearby host version.

Use synthetic vaults only; safe builds use `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. No real vault, production transports, backend/web/production work, push/tag/bump/release/catalogue, retention, system/Hermes/other-profile changes. Keep-all-stable/no-overwrite and source minimum transition unchanged.
