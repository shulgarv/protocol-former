# PF-13 — native sidebar Runner flow and history controls

2026-12-02 MSK. Baseline `78fd41307b04c91c4ce837091996217b23789e5a`; focused fix `4990aaffcbab9bbc1c58c54a8eb80bc4ec7089bd`. **Bounded sidebar flow PASS on 1.15.1; overall PF-13 remains OPEN.** Earlier [floating flow evidence](2026-12-01_pf13-native-acceptance.md#current-host-scenarios-actually-exercised) is unchanged, not mixed into this run.

## Native defect and correction

After returning to an explicit free-text Answer start with Back, the Runner advertised Redo in its keyboard hints but had no Redo button. The first Back from an initial loop entry legitimately returns to its own B2 boundary; the second returns to the standalone answer. On the baseline, the real driver reached that answer with `canRedo` true, preserved the already-written note bytes, and then timed out waiting for the button. See [baseline screenshot](2026-12-02_pf13-sidebar-flow-native/diagnostics/fresh-failure.png), [DOM](2026-12-02_pf13-sidebar-flow-native/diagnostics/fresh-failure-dom.json) and [driver log](2026-12-02_pf13-sidebar-flow-native/diagnostics/native-run.log). Earlier separate harness probes (wrong state field, CSS-numbered button name, incorrect one-step history assumption, completed-state probe) are diagnostic only. They are not plugin defects and not part of the final counts.

The shared host rendered its history footer only for Question nodes even when the ordinary `at-node` screen rendered a standalone free-text Answer. It now renders Back/Redo for successfully rendered `at-node` screens, with Skip still restricted to Questions with answer branches. No state machine, note writes, eligibility rules, draft persistence, locale, metadata, or dependencies changed. A new focused test failed on the exact missing `.rp-step-redo-btn` assertion before the fix, then clicked both redo steps without any second note write after the fix. On the [native recheck](2026-12-02_pf13-sidebar-flow-native/history-back.png) the button was visible, named in Chromium AX, and actually clicked; no Skip appeared at the standalone Answer.

## Final native run (`pf13-sidebar-flow.OaNKKN`)

Official verified ARM64 Obsidian **1.15.1** on Linux, Electron **43.8.9**, Chromium **150.0.7871.250**, English stock light UI on private 1280×900 Xvfb. Separate application HOME/XDG/user-data-dir/vault, updates disabled, loopback-only CDP, only the explicitly enabled local plugin. As in the original setup, this is profile isolation, not an OS filesystem/network sandbox. Build and install hashes match; `main.js` SHA-256 `ba1ee5fe7e48e0aff4244d316cd563c471e546686555276b1b399263506300b1`. No real vault or production Library request exercised.

Two fresh synthetic notes and **seven** named observations on the committed fixed build:

1. Ordinary menu/picker launch opens a single sidebar session on the intended note and first question, with zero initial write.
2. A preset answer persists once. One self-check checkbox keeps the clean session open; Space on the other closes it and clears the leaf/registry without changing note bytes.
3. Start-from-node uses actual ArrowDown/Enter on two custom-label choices. It halts at the intended standalone free-text Answer with focus; neither the skipped question nor authored answer prompt is written.
4. Plain Enter adds a newline without writing; Shift+Enter writes the answer once. Two Back and two Redo clicks cross the loop boundary, restore the active loop frame, and keep the independent draft line and pending input. The saved note is byte-identical across navigation.
5. Empty loop submission exposes the named invalid input, visible alert and restored focus without a write. Plain Enter stays multiline; Shift+Enter appends exactly one loop item and returns to the loop.
6. Actual loop exit opens a file-bound snippet fill modal. The named placeholder has focus; a live preview changes before any note write. Shift+Enter saves exactly the rendered snippet, then reaches the final question.
7. Two checked self-check items do not close a run with an uninserted draft. The line and pending input remain. Clearing the draft through its UI preserves the checked items; unchecking and rechecking the last item closes the session without writing draft text.

At **20 live checkpoints**, actual file bytes and a vault-adapter read match the expected synthetic text and all open target editor buffers. After graceful quit, both notes still match exactly, and the original protocol/snippet hashes are unchanged. The final ledger includes zero page errors, five raw AX trees and five native screenshots. The owned host and Xvfb exited and the CDP port was free. See [evidence and verifier](2026-12-02_pf13-sidebar-flow-native/README.md).

## Automated gates and remaining work

- Safe focused gate: **177 passed, nine suites**. Safe `npm run check:release`: **exit 0; 2029 passed, two opt-in skipped** plus build/lint/repository/CSS/i18n/notices/readiness checks. Both used `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`; `VITEST_MAX_WORKERS=2` used to keep the gate bounded on this host.
- `npm run check:publication`: **exit 1 as expected**, because published `3.7.2` remains at historical `1.5.7` and unreleased source minimum is `1.7.2`. No version bump, release, tag, catalogue action or push. Retention and historical mappings unchanged.
- Not a new native floating pass, an exact-minimum run, a comprehensive locale/snippet-kind/finish-mode matrix, actual screen-reader speech, physical sync, or a fix of the stock Settings ToggleComponent checked-state. No first-run or other previously tested subsystem rerun here. See [readiness](../../../RELEASE_READINESS.md#native-acceptance-matrix-overall-open-current-host-subsets-exercised) for the open broader checklist.
