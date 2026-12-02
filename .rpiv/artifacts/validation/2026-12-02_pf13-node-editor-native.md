# PF-13 — bounded native node-editor lifecycle and focus correction

Date: 2026-12-02 MSK. Entry clean main **`bbe82b656c967909ce95dc8c80f5db34cb63ef1e`**. Code milestone **`6cda4ce9cf19d15f99468db4a12c9ef7b4274250`**. [Plan](../plans/2026-12-02_pf13-node-editor-native.md), [durable evidence/reproduction notes](2026-12-02_pf13-node-editor-native/README.md).

**Requested bounded node-editor step completed; a native-discovered focus defect was fixed and rechecked. PF-13 as a whole remains OPEN.** No production/real-vault install, release or catalogue action.

## Real host / synthetic scope

Pinned official Obsidian **1.15.1 ARM64**, Electron **43.8.9**, Chromium **150.0.7871.250**. Reused the official cached archive, SHA-256 `acc219e57e2630c4936e7655126572b62167ea02c2e66f8c25c948ad072b4e70`, verified by the launcher against the recorded official asset digest. No claim this is a freshly fetched latest release.

New scratch `/home/hermes/.hermes/cache/scratch/pf13-editor-20261202`: separate HOME/config/cache/profile/vault/private Xvfb display1, loopback9233. Only `radiprotocol` loaded; actual vault path asserted on attachment. Current built assets were explicitly copied/read back only there. No sandbox bypass, real-vault access, production Library transport, backend/web/production, system/Hermes/other-profile change. Profile separation is not OS filesystem/network confinement; resolver flags are not a firewall.

Fixture setup/view loading, explicit initial focus placement and fault hooks use APIs; tested Tab/Shift+Tab/Enter/Escape/Arrow/mouse gestures use actual native events. Faults are injected at the real `adapter.write` boundary before physical I/O, not reported as physical disk faults.

## Native defect and minimal fix

An independent review of the initial old-build matrix noticed that dirty close via a real backdrop click → Cancel restored focus to the generic backdrop, outside the parent `role=dialog`. The original assertion protected the draft but did not check that focus stayed inside the dialog. A targeted [before reproduction](2026-12-02_pf13-node-editor-native/backdrop-cancel-focus-before.json) and raw AX confirmed it, with file/draft preserved. This is a focus/accessibility defect, **not text loss**.

`ProtocolEditorView.openEditModal()` confirmation `dismiss()` now restores `previousFocus` only when connected **and contained by the parent dialog**; otherwise it focuses its safe Close button. Valid field-origin focus return is unchanged. No write algorithm, Save/Discard/Delete meaning, child ownership, protocol schema, CSS, locale, dependency, metadata or clinical persistence change.

Tests add six cases: backdrop/connected field/detached field × Cancel/Escape; assert draft retention, focus target and no writes. The traversable MockEl's previously hardcoded-false `contains()` now walks real mock ancestry. It remains a spy-based headless focus test, not native evidence by itself.

A full-gate prerequisite defect also surfaced: the previously committed raw synthetic probe `fixture/main.js` was treated as project-service source by eslint although outside tsconfig. The gate stopped honestly at lint. Added **one exact-path evidence-file ignore** in project eslint config; no broader source/test exclusions or changes to the frozen raw fixture. Failed and successful gate logs are both retained.

## TDD / automatic verification

- Entry focused baseline: **120 PASS,3 suites,exit0**.
- Six new regressions before production fix: **4 failed /122 passed**, actualexit1; [RED](2026-12-02_pf13-node-editor-native/focus-red.log). Field-origin preservation already passed.
- After minimal fix: **126 PASS,3 suites,exit0**; [GREEN](2026-12-02_pf13-node-editor-native/focus-green.log).
- Independent bounded source/test review found no concrete blocker; it did not independently rerun126. An earlier separate reviewer independently reran the120-test baseline. Do not mix these scopes.
- Safe full **`check:release` exit0**, tests start **10:57:14 MSK**, **2016 PASS /2 opt-in skipped;114 passed suites/1skipped**. Build/typecheck/lint/tests/planning/consistency/agent docs/CSS/i18n/notices/readiness passed; existing Vite future-loader warning only. [Final full log](2026-12-02_pf13-node-editor-native/check-release-final.log), [initial lint failure](2026-12-02_pf13-node-editor-native/check-release.log).
- Safe overrides used: `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. No version/publishing action. Source min/history publication transition remains unchanged, not resolved by a green source gate.

## Final native acceptance actually repeated

[Final fixed3 summary](2026-12-02_pf13-node-editor-native/fixed3-summary.json), [ledger](2026-12-02_pf13-node-editor-native/fixed3-editor-results.jsonl), [run](2026-12-02_pf13-node-editor-native/fixed3-run.log): **28 unique PASS observations**, **16 question +8 snippet +4 managed-path**, all five driver steps actualexit0 on the fixed bundle. This is a bounded **EN/current-host** subset, not a fully repeated PF-13 matrix.

Verified:

- Named node dialog/Question field in actual AX; safe initial Close focus; actual7-control Tab cycle and reverse wrap, confirmation Cancel initial focus and containment.
- Clean Escape/backdrop closes and restores actual host focus to the originating node; dirty Escape/Cancel/Discard retain or discard only the draft as intended. Confirmation Save and footer Save persist exact synthetic values and restore focus after refresh.
- Press inside textarea/release on backdrop does not close; genuine backdrop requests dirty confirmation. Fixed Cancel returns to Close **inside dialog**, not the backdrop; draft/file retained. [Specific after proof](2026-12-02_pf13-node-editor-native/backdrop-cancel-focus-after.json) additionally checks Tab→field/Shift+Tab→Close and actual focused AX button.
- Injected prewrite rejection leaves form/draft/file unchanged, shows the error, remains dirty/cancellable; retry performs one successful write in the measured interval and restores node focus.
- Gated Save rejects duplicate Save/user-close while busy. Confirmed D is persisted/projected; newer E stays visible and dirty. Discarding E leaves confirmed D/file/projection intact. Real instrumented store/adapter records **one node-edit mutation /one successful write** in final run; hooks are restored.
- Child snippet picker has named dialog/target group in AX and actual initial search focus; Tab/Shift+Tab search↔row handoff; Escape closes only child and returns Browse focus. Child pointer-origin guard and genuine backdrop close are separate. Search→ArrowDown→Enter selects Beta only as draft; parent Cancel retains it, Save persists Beta and returns node focus.
- Synthetic managed-path file shows read-only banner. Actual Save/Delete produce a notice with **zero adapter-write attempts**, no deletion/confirmation from Delete; Discard preserves exact original file bytes and returns node focus. **Form and Save/Delete remain visually enabled**, not disabled-field readonly UX. No installed marker/package installation was exercised; this is a path-based guard check.

Final state is saved as exact [protocol](2026-12-02_pf13-node-editor-native/final-protocol.json) and [managed protocol](2026-12-02_pf13-node-editor-native/final-managed-protocol.json). The latter matches its original SHA-256. A bounded scan of **seven enumerated synthetic settings/workspace JSON files** found none of six unsaved draft markers; not an exhaustive persistence audit or session-recovery guarantee.

## Honest partial/setup failures and corrected rechecks

- Initial driver title assumptions (`Edit node`, `Unsaved`) differed from existing locale text (`Edit Node`, `Save changes to this node?`). Corrected from real AX/locale evidence, not by changing production strings.
- Initial broad gated-save total-write assertion failed; existing viewport persistence is separate from node saving. No production change was made to suppress it. The final instrumentation distinguishes node/edge replacements from viewport-only operations and passes; the exact origin of the earlier extra count is not established by that partial log.
- Prestartup uncommitted managed namespace was cleaned by existing startup recovery (`main.ts` recovery before view registration; installer orphan scan). Recreated the exact known synthetic fixture after startup via vault APIs and verified its original hash; no fake installed marker or recovery bypass.
- First post-reload fixed attempt targeted a hidden restored editor leaf among two; no scenario passed. Inspected IDs/paths/visibility and closed only that extra known synthetic editor tab, not files or unrelated work. Helper now requires exactly one editor leaf.
- Fixed2 reached ten observations then a blanket byte comparison after focus/scroll failed. Existing debounced viewport writes are permitted behavior, not clinical draft saves. Final driver saves and compares exact before/after JSON, allowing **only viewport/updatedAt** differences and preserving all protocol content; fixed3 records **no changed keys**. Failed logs remain retained, not counted as final PASS.

Exploratory30, old-build accepted28, fixed/fixed2 partial attempts and the separate before/after focus probe are **not summed into the final28**. Final scripts represent the successful fixed3 procedure; they evolved during diagnostics, and are not byte-identical snapshots of every earlier attempt. Native rerun prerequisites/known cache/trust/leaf/fixture assumptions are explicit in README. Genuine screenshots/raw AX are preserved; no image-model/screen-reader review is claimed.

## Evidence, readback and closure

[Manifest](2026-12-02_pf13-node-editor-native/evidence-manifest.json) hashes **81 copied evidence files**; ZIP preserves all **21 raw AX snapshots** across phases. Parent and a separate independent read-only reviewer ran [stdlib verifier](2026-12-02_pf13-node-editor-native/verify_evidence.py), actualexit0, confirming final counts/log identity/AX names/focus regression/hashes/CRC/readbacks/lifecycle. A verifier rechecks saved evidence, not the live host.

Final built/installed readback:

- main.js **624669bytes**, SHA-256 **`d1ec77ec4fd8658c0a0348946c2aa3cb011c49790851c968e4915fde534b0429`**.
- styles.css **96426bytes**, SHA-256 `274e0dc26b92f74204b36895c0469c729e7c62b5c5bed49a97073671d55cad37` (unchanged).
- manifest.json **274bytes**, SHA-256 `1ed10771a98db178a29054633054288437a4b8475a1f05a87188c10adba4d2ac` (unchanged).

No probe hooks/modal remain in [host-final readback](2026-12-02_pf13-node-editor-native/host-final.json). Graceful quit, tracked wrapper **`proc_01ea3b553e1d` exit0**. [Lifecycle](2026-12-02_pf13-node-editor-native/lifecycle.json) at **11:04:03 MSK** confirms host303094/Xvfb303090 absent and final protocol hash unchanged after quit; loopback9233 independently free. No background native continuation. Scratch retained, no cleanup.

## Remaining limits / next work

Closing docs/evidence checks: current and prior-bundle stdlib verifiers exit0; fresh check:planning and check:agent-docs exit0;42 local Markdown link targets present; diff whitespace clean. Package/manifest/lock/frozen version mappings/release workflow bytes verified unchanged against entry commit. These closing docs do not change the already tested runtime bundle. Raw captured log trailing blank lines are preserved with a bundle-local `*.log -whitespace` attribute; code/docs whitespace checks remain active.

Exact minimum1.7.2, actual screen reader/native stock checked-state limitation, physical sync, full editor node-type/language/theme/narrow/installed-package matrix remain open. No new delete-success/stale-owner/forced-unload native certification from this subset. Remaining PF-13 storage persist/rebuild/namespace failures, target-delete and fake-Library reconciliation remain open; previous checked-state diagnosis and approved retention are unchanged.

Next bounded work can cover native storage-path Apply under persistence/rebuild failures and managed-root namespace boundaries, with synthetic fixtures only. No push/tag/bump/release/catalogue, real-vault install/access, production Library transport, backend/web/production, system/Hermes/other-profile, metadata/lock/frozen-history/retention change, clinical autosave/new clinical persistence. Do not call overall catalogue readiness complete.
