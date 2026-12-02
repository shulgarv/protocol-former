---
date: 2026-12-01
author: Hermes
branch: main
repository: protocol-former
topic: "PF-13 first native pass; recovery visibility fixed"
status: PF13-partial-current-native-recovery-fixed-local
---

# Protocol Former — PF-13 native checkpoint

**Historical checkpoint; superseded by [2026-12-02 Settings-focus checkpoint](2026-12-02_pf13-settings-focus-checkpoint.md).** The missing-suggestions observation below is preserved as history, not a currently established production defect. Previous [PF-12 retention close](2026-12-01_ux-community-readiness-pf12-retention-close.md) remains authoritative for approved **keep-all-stable/no-overwrite**. Do not reopen that decision. [Scoped PF-13 plan](../plans/2026-12-01_pf13-native-acceptance.md), [detailed native validation, evidence and limits](../validation/2026-12-01_pf13-native-acceptance.md), [root readiness checklist](../../../RELEASE_READINESS.md).

## Live milestone / implementation

- Code commit **`2a4c9bb6f43b484dc3ac5a442aad81b3ddfaa940`** (`fix(runner): keep recovery actions visible after write failures`) on local `main`. This handoff/evidence/checklist are subsequent documentation; inspect final HEAD/status live, no automatic pull/reset.
- Real Obsidian **1.15.1 ARM64**, Electron43.8.9/Chromium150.0.7871.250, stock light/dark, private Xvfb, isolated profile/HOME and synthetic vault. Official tarball hash matched GitHub asset digest. Native host and its Xvfb wrapper exited **0**; port9233 free. No background continuation.
- Actual post-save fault revealed **Retry saving / Copy protocol result hidden by stale content-only CSS class**. Two production lines clear `rp-state-content-only` when enabling output/conclusion recovery actions. No write algorithm/CSS/metadata/dependency changes.
- Both new tests **RED before fix → GREEN**, focused **77 PASS**. Full safe `check:release` **2007 PASS / 2 opt-in skipped; 114 passed suites / 1 skipped**, exit0. Independent read-only review reran77/77 and found no concrete blocker. Native fixed output and completed-conclusion recovery: controls visible, real isolated clipboard readback correct, actual Retry does not repeat insertion.
- Build main.js SHA-256 **`0ebadea23b7352628f7a6d0fa1454842f7ca35f2f4e9d6089c3411ed79ee7bee`**,624130bytes. Source/runtime fixed locally, not released. `check:publication` actual expected **exit1** for unchanged 3.7.2/history1.5.7 vs source minimum1.7.2 transition.

## Owner scope in this session

Роман explicitly answered **«Да, разрешаю синтетическую native-проверку»** to isolated Obsidian download/run and local plugin install into separate synthetic vaults. That was exercised only within this scope; it is not permission for real-vault installs, system changes or publication.

No push/tag/release/bump/catalogue/account action; no real working/personal vaults, production Library transport, backend/web sibling changes, system/Hermes config or other profiles. All ordinary builds/tests retain `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`; explicit install copy is scoped only to synthetic hosts. No clinical autosave/draft persistence added.

## Actual native coverage, not full acceptance

The validation links an observation ledger and genuine screenshots. Current-host subsets cover empty-vault/demo/no-overwrite, duplicate-name picker and real Enter/Arrow/Escape, normal/start-free-text-node runs, loop/snippet Shift+Enter, cursor conclusion + later append, two local editor buffers, different active note and target rename, dirty close/self-check retention, real sidebar middle-click cancellation, gated in-flight close protection, forced plugin unload, node-editor Tab/Save/Discard/Cancel, draft storage Apply, and narrow Russian light/dark after actual header drag. Some scenarios precede the two-line patch; only affected recovery scenarios were rechecked after rebuilding/reinstalling.

**Do not turn this into “PF-13 complete” or catalogue readiness.** The current CLI correctly still reports native acceptance OPEN.

## Concrete next work

1. **Current 1.15.1 Settings popout folder suggestions: reproducible OPEN_DEFECT.** In default separate Settings window, typing `Proto`/`Protocols` yields no suggestion DOM despite existing folders and no pageerror. In the native same-window Settings mode, the same plugin/vault shows suggestions and native ArrowDown+Enter selects a draft. Manual paths + Apply in the popout work (no per-keystroke save/rebuild, one Apply save/rebuild, traversal rejected). Cross-window construction/adoption/lifecycle root cause is not yet established. Isolate that first; do not make a speculative global host patch or confuse absent popup with successful selection. Scratch host was stopped, not left ready to attach.
2. **Exact minimum1.7.2 is not run.** Both official public release API and direct asar URL404; official [changelog](https://obsidian.md/changelog/2024-09-19-desktop-v1.7.2/) identifies Catalyst EarlyAccess. No bypass/login attempted. Public1.7.4 was observed, not run; cannot replace exact minimum evidence. Discuss a public-release-floor decision separately if needed; do not silently change min/history.
3. Native Settings AX snapshot has five checkbox and two combobox controls without AX names; path fields are named. This is an observation to investigate, **not an actual screen-reader result**.
4. Exact minimum, real screen reader/physical external sync, readonly package editor, editor child-picker/backdrop/save-failure/focus return, namespace/persist/rebuild failures, target delete and fake Library reconciliation remain OPEN. Native sidebar tab X is hidden by the host; no forced DOM click counted. Existing layout policy deliberately keeps160px of header visible on narrow restore; real drag recovers full panel, not a new whole-panel-clamp contract.

## Evidence / restart

- Durable evidence directory `../validation/2026-12-01_pf13-native/`: raw39 unique observations (33PASS plus historical resolvedFAIL and explicit open/blocked observations), logs, official current release metadata, screenshots, hashes, driver snapshots. These are bounded observations, **not a fully repeated native suite**.
- Driver snapshots are not turnkey: they assume scratch root/installed host/fixture state and refuse fixture overwrite. Copy/review into a fresh scoped scratch workspace; do not execute from the artifact directory or target real vaults. Relevant scratch root: `/home/hermes/.hermes/cache/scratch/pf13-native-20261201`; cache may be pruned. Durable repo evidence survives.
- Source metadata/lock/frozen history/workflow untouched; keep-all stable retention unchanged. No source version selected. No production transport, new persistence or system changes authorized by this milestone.

Continuation: **«Продолжим ProtocolFormer с PF-13: разберём подсказки папок в отдельном окне Settings Obsidian1.15.1. Прочитай последний native-handoff; recovery уже исправлен, retention сохраняем».**
