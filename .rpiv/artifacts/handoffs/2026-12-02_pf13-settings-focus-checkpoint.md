---
date: 2026-12-02
author: Hermes
branch: main
repository: protocol-former
topic: "PF-13 Settings folder suggestions verified; no production patch"
status: PF13-partial-settings-focus-guarded-current-host
---

# Protocol Former — PF-13 Settings focus checkpoint

**Historical focus checkpoint; superseded by [accessible-names checkpoint](2026-12-02_pf13-settings-accessible-names-checkpoint.md).** [Detailed validation, causality limits and evidence](../validation/2026-12-02_pf13-settings-focus.md); [previous native checkpoint](2026-12-01_pf13-native-checkpoint.md); [root readiness](../../../RELEASE_READINESS.md).

## Current milestone

- Entered clean local `main` at **`b96f0edfdac24b72c8e852cdb78a6b43b4c47f1f`**. This milestone changes only documentation/evidence, no production source. Discover final HEAD/status live; no automatic pull/reset.
- **Previous Settings popout missing-suggestions finding is not established as a plugin defect.** Initially native DOM focus disagreed with Obsidian host `activeWindow`, causing `isActiveElement()` to fail and host `AbstractInputSuggest` to return early. Once valid host focus was ensured, the unchanged build worked. Exact origin of the initial mismatch is not established.
- Openbox on private Xvfb was one effective lifecycle intervention, **not a necessary prerequisite**: reopened and fresh restarted no-WM hosts worked too. A later negative-control hypothesis failed to reproduce the mismatch; its exit1/log are preserved rather than counted as PASS.
- Native final verifier **13 unique PASS observations, exit0**, real Obsidian1.15.1: both Settings modes, both folder fields, visible suggestions, actual ArrowDown/Enter and open-popup Escape, draft-only changes, no matches/traversal, one real save/rebuild-method call per changed Apply, persisted settings readback, repeated Apply no-op, reopening. Runtime installed-asset equality checked. Final run used no WM and passed the host-focus guard.
- Safe full `check:release` **exit0**, **2007 PASS / 2 opt-in skipped;114 passed suites/1skipped**. Rebuild reproduces unchanged main.js hash `0ebadea23b7352628f7a6d0fa1454842f7ca35f2f4e9d6089c3411ed79ee7bee`. `check:publication` expected actualexit1 on existing min/history transition. No version selected.
- Independent read-only review found no basis for a production picker patch; concrete verifier limitations were addressed and the final verifier was really rerun. Screenshot capture/layout evidence is not a successful visual review: image-analysis provider returned405.

## Next concrete work

1. **Settings accessibility:** native AX recapture again has **5 unnamed checkboxes +2 unnamed comboboxes**; folder fields are named. Investigate existing Setting/Toggle/Dropdown APIs, add targeted RED tests and minimal localized labels if the missing association is confirmed. Native AX readback in both Settings modes afterwards; do not claim actual screen-reader testing from AX alone.
2. Remaining PF-13 scenarios stay OPEN: exact minimum1.7.2, actual screen reader, physical sync, readonly editor and editor child-picker/backdrop/save-failure/focus return, namespace/persist/rebuild failures, target delete, fake Library reconciliation. Follow prior scoped plan/matrix; do not call current bounded checks full acceptance.
3. Exact-minimum public asset/changelog access issue is unchanged historical evidence; a public-release-floor decision remains separate. No silent minimum/history changes or access-control workaround.

## Preserve scope

Local only: **no push/tag/bump/release/catalogue, real-vault install/access, production Library transport, backend/web sibling or system/Hermes/other-profile changes**. Prior explicit synthetic-only native run/install scope was retained for this continuation; it is not broader authorization. Ordinary commands keep `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. No clinical draft autosave/persistence.

Recovery visibility fix **`2a4c9bb`** is already implemented; do not redo it. Keep-all-stable/no-overwrite is approved and locally implemented; do not reopen the retention choice. Source metadata/lock/frozen150history/workflow remained untouched.

## Shutdown / restart evidence

Fresh root `/home/hermes/.hermes/cache/scratch/pf13-popout-20261202`, only synthetic `vault`, separate HOME/config/cache/profile and loopback9233. Both host runs exited0; temporary private-display Openbox intentionally terminated. Port9233 free and no scoped host/WM/Xvfb remained at09:21:16MSK. No background continuation.

Durable subset drivers/results/logs/screenshots under `../validation/2026-12-02_pf13-settings-focus/`. Drivers assume synthetic fixture/host state, not a turnkey full rerunner; do not execute in the evidence directory or target real vaults. When automating popouts verify the input's **host** `isActiveElement()` before treating missing suggestions as a plugin defect. Scratch can expire; use repository evidence.
