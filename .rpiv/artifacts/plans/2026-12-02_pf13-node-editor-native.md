# PF-13 — bounded native node-editor lifecycle matrix

Date: 2026-12-02. Entry clean main `bbe82b656c967909ce95dc8c80f5db34cb63ef1e`. Owner requested next step after stock ToggleComponent diagnosis.

## Scope and ladder

1. Inspect current editor/owner/picker logic and prior coverage. Baseline focused keyboard/backdrop/document-owner suites:120PASS,3suites,exit0.
2. New isolated synthetic Obsidian1.15.1 ARM64 with verified cached official archive, separate HOME/config/cache/profile/vault/private Xvfb/loopback9233. Explicit install/readback of current local built assets only there. No real vault/production Library/backend/system changes.
3. Native bounded scenarios on EN editable protocol: dialog/field AX names; initial safe focus; Tab/Shift+Tab; clean close and focus return; dirty Escape/Cancel/Discard/Save; footer Save; injected prewrite rejection plus retry; gated save plus newer edits and duplicate-save suppression; guarded pointer-origin backdrop; snippet child picker real Escape/Tab/selection/backdrop and Browse focus return. Synthetic managed-path protocol: real node dialog Save/Delete do not mutate bytes; readonly banner. Any inaccessible gesture or invalid focus precondition is not PASS.
4. Use APIs for fixture setup/opening actual view and explicit fault injection, real mouse/keyboard for tested gestures. Check persisted file bytes/doc values, view projections, focus and actual AX separately. Restore all injected hooks. No clinical autosave/new persistence.
5. On concrete plugin-owned defect: preserve failed evidence, add failing focused regression, minimal source fix, safe build/install native recheck plus appropriate full gate/independent review. If no defect, do not refactor or manufacture a fix. **Native-discovered follow-up:** independent review identified dirty-backdrop→Cancel focus returning to the generic backdrop outside role=dialog; targeted native before reproduction confirmed it. Six regressions (backdrop/field/detached ×Cancel/Escape):4RED/122PASS before fix,126GREEN after. Minimal change: restore connected previous control only if it is inside the parent dialog; otherwise focus its safe Close button. No write algorithm or persistence change.
6. Save durable drivers/ledger/raw AX/screenshots and handoff, verify counts/links/bytes, close scoped host and socket, local commit only. Full PF-13/exact minimum/screen reader/sync/host checked-state remain open. No push/tag/bump/release/catalogue or real-vault install/access; keep stable-release retention unchanged.

Do not reopen stock ToggleComponent diagnosis or change host internals. Ordinary tests/builds: `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`.
