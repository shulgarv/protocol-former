---
date: 2026-12-02
author: Hermes
branch: main
repository: protocol-former
topic: "PF-13 native sidebar Runner flow"
status: PF13-partial-sidebar-flow-verified
---

# Protocol Former — sidebar Runner flow checkpoint

Start here after [Runner close](2026-12-02_pf13-runner-close-native-checkpoint.md). See the [validation](../validation/2026-12-02_pf13-sidebar-flow-native.md), [frozen evidence](../validation/2026-12-02_pf13-sidebar-flow-native/README.md), and [readiness](../../../RELEASE_READINESS.md).

- Clean entry `78fd41307b04c91c4ce837091996217b23789e5a`. Current-host sidebar native matrix finished on fixed `4990aaffcbab9bbc1c58c54a8eb80bc4ec7089bd`, two fresh synthetic notes / seven observations / 20 live persisted-note snapshots / two exact post-quit note readbacks. Obsidian 1.15.1. Defect: a standalone free-text start that was restored by Back could advertise Redo without rendering its button. Fixed only shared host footer eligibility, keeping Skip restricted to Questions with answers. The test failed on the original code and passes with the fix; real click restores history without rewriting the note. Ordinary start, start-from-node, multiline loop/free answer, exact snippet, and clean/dirty self-check verified. Earlier floating evidence remains earlier scope. No remaining issue identified in this bounded subset.
- Safe focused 177 passed; `check:release` exit 0 with 2029 full passed and 2 opt-in skipped; strict `check:publication` exit 1 for the known source/history delta. Final host quit exit 0, owned PIDs gone, 9233 free. No real vault or publication use.

## Next

Reconcile the remaining current-host matrix against the first native ledger and PF-09 acceptance: take the smallest unverified onboarding/configured-vault subset (wizard versus direct picker and explicit offline/no-overwrite behavior not already evidenced). Do not replay previously accepted Runner, close, picker, Library, target-delete, storage or editor subsets without a relevant regression. Exact minimum **1.7.2**, actual screen-reader interaction, physical external sync and the isolated stock ToggleComponent checked-state discrepancy remain separate open items. Do not treat AX as speech, a second editor as physical sync, or a neighboring app version as exact minimum evidence.

Only synthetic vaults; safe builds/tests use `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. No real vault, production transports, backend/web/production work, push/tag/bump/release/catalogue or system/Hermes/other-profile changes. Keep-all-stable/no-overwrite and source minimum transition unchanged.
