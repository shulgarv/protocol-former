---
date: 2026-12-02
author: Hermes
branch: main
repository: protocol-former
topic: "PF-13 native Library status reconciliation"
status: PF13-partial-library-status-verified
---

# Protocol Former — Library status checkpoint

Start here after [target deletion](2026-12-02_pf13-target-delete-native-checkpoint.md). See [validation](../validation/2026-12-02_pf13-library-native.md), [frozen evidence](../validation/2026-12-02_pf13-library-native/README.md), [readiness](../../../RELEASE_READINESS.md).

- Clean entry `f884c49ade34e51e50792dfeb9111d182d3fb15b`; this milestone changes only the GET status adapter/parser and targeted tests, plus evidence/docs. Verify actual Git before resuming; not deployed.
- Old native bundle reproduced two defects: an HTTP 404 was swallowed by stock `requestUrl`, and remote JSON `null` looked like a local storage failure. On the fixed bundle, **15 accepted observations** on isolated Obsidian 1.15.1: reload leaves interrupted `sending` retry-locked, explicit GET can resolve it, definitive absence alone enables Retry, malformed/degraded/HTTP failures remain locked, unsafe receipt links inert and repairable by safe GET, terminal states protected. **20 loopback status GET, 0 HTTP POST, 1 in-memory Retry, 5 AX captures, 7 final record readbacks**. The build hashes match; host closed, CDP 9233 free. **277 focused / 2028 full passed**, 2 opt-in skipped in the full gate.
- No repeat of prior bounded target-delete, storage or editor matrices is needed absent regression. Native acceptance remains open for minimum 1.7.2, actual screen reader/native stock checked-state discrepancy, physical sync and other explicitly unchecked matrix rows.

## Next

Continue the **native protocol picker** matrix on the isolated current host: partial-name matches, duplicate names with visible paths, actual Arrow/Enter/Escape, explicit create action versus empty/no results and exact-match protection. Earlier Runner flows used the picker but do not cover this dedicated subset. Check the live plan/source and existing native evidence before running.

Use only synthetic vaults; safe builds use `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. No real-vault access, production transports, backend/web/production work, push/tag/bump/release/catalogue, retention, system/Hermes/other-profile changes. Keep-all-stable/no-overwrite and source minimum transition unchanged.
