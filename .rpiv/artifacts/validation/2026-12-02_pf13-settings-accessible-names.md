# PF-13 — localized accessible names for Settings controls

Date: 2026-12-02 MSK. Baseline `e7799f0fb8f08c2ada3532a00a5b13aaf8e09b3b`, clean main at entry. Code milestone **`7743ff199b9b55e50fba9156969394b082c23e54`**.

**Requested names item implemented and native-verified. PF-13 overall remains OPEN.** [Scoped plan](../plans/2026-12-02_pf13-settings-accessible-names.md).

## Implementation

`src/settings.ts` adds exactly seven `aria-label` assignments to the public control elements: two `DropdownComponent.selectEl`, five `ToggleComponent.toggleEl`. Each reuses the same existing i18n key as its visible Setting name. Block callbacks were introduced only to attach these labels; defaults, dropdown options, persistence and expansion callbacks are unchanged. No new tooltip, locale key, CSS, dependency or metadata changes.

Installed `obsidian.d.ts` documents both public element properties since0.9.7 (`selectEl` around2181, `toggleEl` around6195); standard DOM `setAttribute` is used. This is API evidence, not execution on exact minimum1.7.2.

Test support exposes mock dropdown/select and toggle element attributes plus awaitable dropdown callbacks. Three new tests use the real I18nService and existing EN/RU JSON: all seven names without saving, and EN→RU→EN name refresh with the existing save count and no Library rebuild. The mock toggle is not a real browser label/input; actual computed names are checked separately in the host.

## TDD and automated gate

- Baseline focused suite: **56 PASS** (live parent tool output).
- New regressions on old production source: **3 failed /56passed**, expected **exit1**. [RED](2026-12-02_pf13-settings-accessible-names/red.log).
- After fix: **59 PASS**, exit0. [GREEN](2026-12-02_pf13-settings-accessible-names/green.log). Safe typecheck/build exit0: [build log](2026-12-02_pf13-settings-accessible-names/build.log).
- Independent read-only reviewer found no blocking source regression, confirmed unchanged callback/default behavior, and independently reported **59/59 PASS, exit0**. Its noted mock-vs-real-label limitation is addressed by the native AX readback below. Reviewer did not touch the native host.
- Safe full `check:release` **exit0**: **2010 PASS /2 opt-in skipped;114 passed suites/1skipped**, start09:35:54 MSK. Build/typecheck/lint/planning/consistency/agent docs/CSS/i18n/notices/readiness passed. Existing Vite native config-loader warning only. [Full log](2026-12-02_pf13-settings-accessible-names/check-release.log).
- Strict publication preflight actual **exit1** for the unchanged source minimum1.7.2 versus published3.7.2 history1.5.7 transition. [Log](2026-12-02_pf13-settings-accessible-names/check-publication.log). No version/publishing action.

## Real host and before/after names

Pinned official **Obsidian1.15.1 ARM64**, Electron43.8.9/Chromium150.0.7871.250; no claim that this is a newly fetched latest release. Reused the previously verified official host. New scratch root `/home/hermes/.hermes/cache/scratch/pf13-a11y-20261202`: separate HOME/config/cache/profile and synthetic `vault`, private Xvfb, loopback9233, no WM/system configuration change. Native trust prompt enabled the local plugin only in that vault. No real vault, production Library transport, backend/web, system/Hermes/other-profile, push/tag/bump/release/catalogue action.

The [actual AX driver](2026-12-02_pf13-settings-accessible-names/ax_matrix.py) records **four combinations before and four after**: popout/same-window ×EN/RU. Fixture locale/open operations use APIs, not claimed as keyboard coverage. Host focus is guarded and installed hashes recorded. Rendering-only passes leave plugin `data.json` bytes unchanged.

Before: each combination has exactly **5 unnamed checkboxes +2 unnamed comboboxes**, on exact old main.js SHA-256 `0ebadea23b7352628f7a6d0fa1454842f7ca35f2f4e9d6089c3411ed79ee7bee`. [Before ledger](2026-12-02_pf13-settings-accessible-names/before-ax-results.jsonl).

After explicit synthetic-only installation/reload: all **seven computed AX names match existing localized visible names** in every combination. [After ledger](2026-12-02_pf13-settings-accessible-names/after-ax-results.jsonl), individual raw `*-ax.json` snapshots, [install receipt](2026-12-02_pf13-settings-accessible-names/fixed-install.json).

Current host ToggleComponent uses a focusable `label.checkbox-container` containing `input[type=checkbox]`. The aria-label on public `toggleEl` names the internal checkbox through its implicit wrapping label. This was observed in actual AX, not inferred only from the wrapper attribute. Host-created measuring select clones (`aria-hidden=true`) are excluded from DOM inventories.

## Native keyboard and settings readback

[Executed final keyboard driver](2026-12-02_pf13-settings-accessible-names/keyboard_check.py), [final ledger](2026-12-02_pf13-settings-accessible-names/keyboard-final-results.jsonl), [stdout](2026-12-02_pf13-settings-accessible-names/keyboard-final-run.log): **29 unique PASS observations, exit0**.

Across both modes and languages:

- Actual Tab reaches all five focusable toggle labels, Space changes each real setting and another Space restores its prior value. The host-visible enabled class and actual persisted `data.json` are checked after each action. Initial focus is setup, not an accepted Tab gesture.
- Real Tab/Shift+Tab reaches the dropdown targets within independent scenarios; Home/End/Enter changes and restores the separator and locale. Language changes rebuild all seven names in actual AX; persisted locale is read back.
- Counter wrappers invoke the original real `saveSettings` and await its completion; they do not mock persistence. No observed pageerrors in the final bounded run. Wrappers are restored afterwards.
- Independent dropdown scenarios reset initial focus. After a language rerender the return-language scenario explicitly focuses the new select. **No whole-window Tab wrap or automatic focus-return acceptance claim.**

Final successful native coverage is **33 PASS observations =4 AX-name combinations +29 keyboard observations**, programmatically counted/deduplicated. Before and partial attempts are not added as extra passed scenarios. This is not a complete native suite or an actual screen-reader result.

## Additional finding: pre-existing checkbox checked-state mismatch remains OPEN

The first keyboard attempt saved the correct setting but failed an assertion on internal `input.checked`. Real native inspection found `is-enabled`/saved values true while internal `input.checked` and AX `checked` remained false.

A controlled [old/fixed build comparison](2026-12-02_pf13-settings-accessible-names/checkbox-state-baseline-comparison.json), [executed driver](2026-12-02_pf13-settings-accessible-names/compare_checkbox_state.py), exit0, swaps only verified synthetic plugin assets and restores the local fixed build in finally. It observes **four enabled-vs-native-checked discrepancies on both builds**, with identical visible states. This establishes that the observed mismatch is not introduced by the name patch; it does not yet isolate the exact upstream cause or prove behavior on other hosts.

The final keyboard driver therefore explicitly checks host-visible value plus persisted settings; it **does not claim correct native/AX checked state**. The mismatch is preserved as a separate open accessibility issue, not silently counted as a pass. No speculative host-internal patch was applied. Actual screen-reader behavior remains untested.

## Preserved diagnostic failures and limitations

- Initial AX attempt exit1: plugin object existed before trust/onload finished registering the Settings tab, so a core tab remained active and the select lookup timed out. Driver now waits for registration and verifies activeTab.
- Second AX attempt exit1: initial DOM inventory counted hidden measuring select clones and assumed role-bearing toggle divs. Actual host DOM was inspected; final inventory uses the public wrappers and excludes hidden clones. Raw AX before already showed the correct5+2 count.
- First keyboard attempt exit1: native checked-state assertion uncovered the separate baseline-confirmed limitation above.
- Next partial keyboard run exit1 after five PASS observations: an assumed whole-window forward Tab wrap did not reach the separator within64keys. That host-wide wrap behavior was outside this names task and is not certified. Final independent dropdown scenarios are explicit about initial focus/reset; failed log and partial ledger remain preserved.

These failed diagnostics are included under descriptive `*-failure.log`, `keyboard-run.log` and partial `keyboard-results.jsonl`. None are relabeled as passing tests.

## Build identity, shutdown and remaining work

Final build, explicit installed bytes and post-test readback match:

- main.js **624627bytes**, SHA-256 `60fc639f1fb9017c042ade1380c1c7b1c32743aadd3030a99707de50fefaab9f`.
- styles.css unchanged, SHA-256 `274e0dc26b92f74204b36895c0469c729e7c62b5c5bed49a97073671d55cad37`.
- manifest.json unchanged, SHA-256 `1ed10771a98db178a29054633054288437a4b8475a1f05a87188c10adba4d2ac`.

[Final host receipt](2026-12-02_pf13-settings-accessible-names/host-final.json) confirms no counter probe remains and only `radiprotocol` is loaded. Graceful app quit; host/Xvfb wrapper `proc_a739add0cc1b` exited0. Port9233 free and no scoped host processes remained at09:40:18MSK. [Lifecycle receipt](2026-12-02_pf13-settings-accessible-names/lifecycle.json).

No dependency/metadata/frozen history/retention change; ordinary commands retain safe environment overrides. No new clinical-text persistence. Source implementation is local, not released or installed into real vaults.

Next: isolate native checkbox checked-state behavior before choosing any workaround; do not conflate names with state. Exact minimum, real screen reader, physical sync and other PF-13 scenarios remain OPEN. Keep the approved retention and all previous authorization/privacy boundaries.

[Evidence manifest](2026-12-02_pf13-settings-accessible-names/evidence-manifest.json) hashes durable copied logs/drivers/raw snapshots. Drivers assume this synthetic fixture and old verified baseline asset cache; they are not a turnkey full-suite runner, must not execute from the evidence directory or target real vaults. Scratch cache may expire.
