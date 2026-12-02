---
date: 2026-12-02
author: Hermes
branch: main
repository: protocol-former
topic: "PF-13 Settings accessible names implemented and native verified"
status: PF13-partial-settings-names-fixed-checked-state-open
---

# Protocol Former — Settings accessible names checkpoint

**Historical checkpoint; next step completed in [ToggleComponent isolation checkpoint](2026-12-02_pf13-toggle-state-isolation-checkpoint.md).** [Validation and raw evidence](../validation/2026-12-02_pf13-settings-accessible-names.md), [plan](../plans/2026-12-02_pf13-settings-accessible-names.md), [previous focus checkpoint](2026-12-02_pf13-settings-focus-checkpoint.md), [root readiness](../../../RELEASE_READINESS.md).

## Implemented / verified

- Code commit **`7743ff199b9b55e50fba9156969394b082c23e54`**, local main. This handoff/evidence are subsequent documentation; discover final HEAD/status live, no automatic pull/reset.
- Exactly seven localized aria-label assignments in `src/settings.ts`: five public toggle wrappers, two public dropdown selects. Existing visible-name translations reused, callbacks/defaults/options/persistence unchanged. No tooltip/CSS/metadata/dependency changes.
- Baseline56 focusedPASS; three new tests RED on original source; focused **59PASS** after fix. Independent reviewer reported59/59 and no source blocker. Full safe `check:release` **2010PASS /2opt-in skipped;114passed suites/1skipped**, actualexit0. `check:publication` actual expectedexit1 on existing min/history transition; no bump selected.
- Real pinned Obsidian1.15.1 ARM64: four before combinations show5unnamed checkboxes+2unnamed comboboxes; four after combinations show all seven correct localized AX names, popout/same-window ×EN/RU. Rendering-only matrix did not save plugin settings.
- Native keyboard final **29uniquePASS**, across all four combinations: actual Tab/Space toggles with saved/visible state readback, dropdown keys and language rerender with fresh AX names. Independent scenarios reset initial focus; no whole-window Tab-wrap or focus-return claim. Four AX-name checks +29 keyboard observations =33 finalPASS observations, not fullPF13/screen-reader acceptance.
- Final main.js **624627bytes**, SHA-256 **`60fc639f1fb9017c042ade1380c1c7b1c32743aadd3030a99707de50fefaab9f`**. Built/installed bytes compared after the full rebuild and native checks. Styles/manifest unchanged.

## New concrete open finding / next work

**Native checkbox checked-state discrepancy:** internal `input.checked` / AX `checked` can stayfalse although host `is-enabled` and persisted plugin setting aretrue. Controlled actual old-vs-fixed bundle comparison found four mismatches on both builds with identical visible states; this is not introduced by accessible-name assignments. Exact host/component cause and behavior on other versions are not established. No host-internal patch applied.

Next continuation should inspect the actual public ToggleComponent behavior and its state/AX association in a minimal synthetic control, compare before choosing any workaround, add focused regressions only for an evidence-based plugin-owned fix. Do not equate proper names or working persistence with correct state announcement. The keyboard verifier explicitly validates visible/persisted value, **not** native/AX checked state. Actual screen-reader interaction remains OPEN.

A broader whole-window forward Tab-wrap assumption also failed in a partial diagnostic run; retained as a limitation, not fixed/certified by this labels milestone. Initial startup/hidden-measuring-select driver assumptions were corrected and final native matrix actually rerun. Failed/partial evidence is retained, not counted as extra coverage.

Exact minimum1.7.2, physical sync, actual screen reader, readonly editor and editor child-picker/backdrop/save-failure/focus return, namespace/persist/rebuild failures, target delete and fake Library reconciliation remain OPEN. No catalogue readiness claim or silent min/history change.

## Scope and host closure

Local only: **no push/tag/bump/release/catalogue, real-vault install/access, production Library transport, backend/web, system/Hermes/other-profile changes**. Native run/install retained the separate authorized synthetic-only scope. Ordinary checks/build use `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. No clinical autosave/new persistence.

Keep-all-stable/no-overwrite approved and unchanged; recovery visibility already fixed2a4c9bb; folder suggestions verified earlier under valid native host-focus, no picker patch required. Do not reopen these decisions.

Host scratch `/home/hermes/.hermes/cache/scratch/pf13-a11y-20261202`: separate HOME/config/cache/profile/vault, private Xvfb, loopback9233. No WM/system configuration change. Host wrapper **exit0** after graceful quit; port9233 free/no scoped processes at09:40:18MSK. No running test continuation.

Durable subset drivers/logs/raw AX and checked-state comparison in `../validation/2026-12-02_pf13-settings-accessible-names/`. They assume synthetic fixtures and a verified old cached bundle; not a turnkey full rerunner. Never run from evidence directory or against real vaults. For popouts validate host `isActiveElement()` and plugin Settings-tab registration before diagnosing UI.
