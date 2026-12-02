---
date: 2026-12-02
author: Hermes
branch: main
repository: protocol-former
topic: "PF-13 native Runner close, quit and restart"
status: PF13-partial-runner-close-verified
---

# Protocol Former — Runner close checkpoint

Start here after [picker](2026-12-02_pf13-picker-native-checkpoint.md). See [validation](../validation/2026-12-02_pf13-runner-close-native.md), [frozen evidence](../validation/2026-12-02_pf13-runner-close-native/README.md), [readiness](../../../RELEASE_READINESS.md).

- Clean entry `0d575735caafa47216dd4f0822937a94bfcd0635`. Docs/evidence only. Six bounded Obsidian 1.15.1 native scenarios: Runner-button Cancel/Discard in both presentations; two explicitly unguarded stock sidebar routes (`Close current tab` and context-menu `Close`); actual dirty desktop window close and restart in both presentations. Six already saved note snapshots remained exact; the dirty session never returned. The old sidebar workspace had one **empty** type placeholder immediately after exit, not draft data. Four app boots/exits clean, port 9233 free. 52 archived raw file readbacks, six raw AX trees. 136 focused and 2028 full passed, 2 opt-in skipped; full gate first hit an unrelated notice-test timeout, final used `VITEST_MAX_WORKERS=2` unchanged code.
- The no-warning stock command/context-menu and app exit are documented limitations, not confirmation acceptance. No host API interception and no new autosave or recovery storage introduced. This does not cover forced shutdown while an output operation is in flight.

## Next

Take a bounded **sidebar Runner flow parity** subset of the remaining [native matrix](../../../RELEASE_READINESS.md): compare the earlier floating-run evidence with sidebar start-from-node, loop free-text, snippet fill, Back/Redo, completion/self-check and exact note readback. Avoid repeating verified close, picker, Library, target-delete, storage or editor subsets absent relevant regression. Exact minimum 1.7.2, actual screen reader, physical sync and the isolated stock checked-state discrepancy are still open; do not substitute nearby versions or a local editor buffer.

Only synthetic vaults; safe builds/tests use `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. No real vault, production transports, backend/web/production work, push/tag/bump/release/catalogue or system/Hermes/other-profile changes. Keep-all-stable/no-overwrite and source minimum transition unchanged.
