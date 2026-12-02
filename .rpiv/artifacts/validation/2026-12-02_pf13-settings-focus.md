# PF-13 — Settings suggestions, host-focus precondition and bounded native recheck

Date: 2026-12-02 MSK. Baseline **`b96f0edfdac24b72c8e852cdb78a6b43b4c47f1f`**, main, clean at entry. **No production source change. PF-13 remains OPEN.**

**Later 2026-12-02 milestone:** the unnamed Settings control labels were implemented and verified in both modes/languages; see [accessible-names validation](2026-12-02_pf13-settings-accessible-names.md). A separate pre-existing native checkbox checked-state discrepancy remains open. Historical observations below are retained.

## Result

The previous Settings-popout `OPEN_DEFECT` is **not established as a plugin defect**. The unchanged installed build displays and selects folder suggestions in both native Settings modes when the host focus precondition is satisfied. Do not patch global host behavior or the folder picker based on the earlier missing popup.

This supersedes only that finding in the [previous native report](2026-12-01_pf13-native-acceptance.md); it does not erase its original observation or close the wider acceptance matrix.

## Scope and host

Continuation retained the previously authorized isolated synthetic native-test scope. Reused the official Obsidian **1.15.1 ARM64** tarball/host; rechecked tarball SHA-256 `acc219e57e2630c4936e7655126572b62167ea02c2e66f8c25c948ad072b4e70` against the previously captured official digest. This is a pinned reproduction host, not a fresh claim that it is the latest public release.

Fresh scratch root `/home/hermes/.hermes/cache/scratch/pf13-popout-20261202`: separate HOME/config/cache/profile and synthetic `vault`; private Xvfb; loopback-only CDP9233. Enabled Protocol Former only in that vault after the native trust prompt. A temporary synthetic diagnostics plugin exposed the actual host API for inspection in the first process; it was unloaded, never enabled persistently, and was absent in the final restarted host. No real vault, production Library transport, backend/web, system/Hermes config, push/tag/bump/release/catalogue action. No clinical content or new persistence.

Openbox was run temporarily **only on that private Xvfb display**, with scratch HOME/XDG directories and existing read-only `/etc/xdg/openbox/rc.xml`; no window manager was installed and no system configuration was changed. Its missing Debian menu warning did not block the tests. Separate application profiles are not an OS filesystem/network sandbox.

Native final host reports Electron43.8.9/Chromium150.0.7871.250; see [host metadata](2026-12-02_pf13-settings-focus/host-final.json). Ordinary full checks retained `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. Built assets were copied explicitly only to the scoped synthetic install.

## Investigation and limits of causality

1. Initial fresh-host typing `Proto` reproduced no suggestion DOM in either window, with no pageerror; see [diagnostics](2026-12-02_pf13-settings-focus/diagnose.log) and [capture](2026-12-02_pf13-settings-focus/before-popout.png).
2. A subsequent live focus probe printed `input.isActiveElement() = false`, while its Settings owner document held the focused field and `document.hasFocus()` was true. Main-renderer `activeWindow.document.title` remained the main window title. Native `BrowserWindow.isFocused()` separately reported Settings focused. **This initial negative focus snapshot was observed in tool output, not saved as a standalone machine JSON; this paragraph is a transcription, not a claimed raw file.**
3. The inspected host implementation of `AbstractInputSuggest.onInputChange()` returns before `getSuggestions()` when `!textInputEl.isActiveElement()`. The real `isActiveElement()` also checks the input window against the host `activeWindow`, not only DOM focus. The raw host implementation appears in the diagnostics log and subsequent focus JSON.
4. After adding the private-display WM and activating the native main/Settings windows, host focus became valid and the same plugin assets displayed `Protocols`, `Protocols/A`, `Protocols/B`. The actual selection/save verifier then passed with no production patch.
5. **No-WM is not a proven necessary cause.** After stopping Openbox, reopening Settings worked. After quitting and restarting Obsidian without a WM, both basic bring-to-front and explicit native-window focus also worked: [basic](2026-12-02_pf13-settings-focus/fresh-no-wm-basic-focus.json), [explicit](2026-12-02_pf13-settings-focus/fresh-no-wm-explicit-focus.json), [earlier post-WM observation](2026-12-02_pf13-settings-focus/without-wm-focus.json). The exact origin of the initial host-focus mismatch remains unknown; do not turn this into a universal WM requirement or a proven first-run lifecycle bug.
6. A later attempted inactive-window negative control **failed its hypothesis assertion, exit1**: direct automated input again ended with valid Settings host-focus and suggestions. It did not reproduce the earlier mismatch. Preserve [driver](2026-12-02_pf13-settings-focus/negative_control.py) and [actual failure](2026-12-02_pf13-settings-focus/negative-control.log); this is a failed diagnostic assumption, not a plugin failure or passing scenario.

**Practical correction:** native automation must verify `input.isActiveElement()` and the expected owner window before diagnosing suggestions. DOM focus, `document.hasFocus()`, a CDP action or the native window-focus flag alone do not prove this precondition. Do not monkey-patch host focus globals to manufacture a pass.

## Actual final native checks

[Final executed driver](2026-12-02_pf13-settings-focus/verify_settings.py), [final results](2026-12-02_pf13-settings-focus/settings-final-results.jsonl), [stdout](2026-12-02_pf13-settings-focus/settings-final-run.log). **Exit0, 13 unique PASS observations**, counted in Python; this is a bounded settings subset, not thirteen independent complete suites or full PF-13. The earlier 13-row run is preserved but not added to final coverage totals.

Final run was in the fresh restarted host **without Openbox**, with a valid host-focus guard:

- Popout and same-window: three expected visible protocol suggestions; nonzero layout boxes within the Settings viewport.
- Both folder fields: actual Escape while suggestions are open preserves typed text; actual ArrowDown+Enter picks a folder. No direct suggestion callback substitutes for keyboard events.
- Typing and selection do not change persisted plugin settings or call save/rebuild. Protocol and snippet draft paths remain independent until Apply.
- No-match query closes suggestions. Traversal Apply is rejected without changing settings or calling save/rebuild.
- Apply changes both paths: exactly one invocation of the real `saveStoragePaths` and `rebuildLibraryServices` per changed Apply; wrappers delegate to original methods. Readback of synthetic `data.json` proves the expected saved values. A second unchanged Apply adds no calls. These counts do not claim a unique low-level filesystem write or completion of all unrelated background work.
- Reopened Settings restores saved values and supports suggestions/Escape again. No observed pageerrors during the final run; no claim about every startup console message.
- Driver checks byte equality between all three installed assets and local build, then records actual hashes. Final full rebuild reproduces identical bytes.

Captures are genuine native screenshots. Automated visibility/layout and keyboard behavior were exercised; the image-analysis provider returned405, so no successful visual-review or screen-reader result is claimed.

## Source gate and unchanged build

Safe `npm run check:release` **exit0**: **2007 PASS / 2 opt-in skipped; 114 passed suites / 1 skipped**, test start09:19:26 MSK. Build/typecheck/lint/planning/consistency/agent-docs/CSS/i18n/notices/readiness passed. Existing Vite config-loader warning only. [Full log](2026-12-02_pf13-settings-focus/check-release.log).

Strict `check:publication` actual **exit1**, captured explicitly: unchanged source minimum1.7.2 versus frozen published3.7.2 history1.5.7. [Log](2026-12-02_pf13-settings-focus/check-publication.log). It was not invoked as a publication action.

- main.js SHA-256 `0ebadea23b7352628f7a6d0fa1454842f7ca35f2f4e9d6089c3411ed79ee7bee`,624130bytes.
- styles.css SHA-256 `274e0dc26b92f74204b36895c0469c729e7c62b5c5bed49a97073671d55cad37`,96426bytes.
- manifest.json SHA-256 `1ed10771a98db178a29054633054288437a4b8475a1f05a87188c10adba4d2ac`,274bytes.

Independent read-only review agreed that the evidence does not justify a production picker patch. Its concrete limitations were addressed in the final verifier: removed universal WM requirement, Escape while popup is open for both fields, runtime asset hashes rather than a constant build label. Reviewer did not execute the verifier or visually inspect screenshots; final execution and asset comparison were performed by the parent.

## Remaining findings / next work

Native AX recapture still shows **five unnamed checkboxes and two unnamed comboboxes**, while both folder fields are named: [AX observation](2026-12-02_pf13-settings-focus/settings-ax-observation.json). This is the next concrete Settings accessibility investigation; it is not an actual screen-reader result and has not been fixed here.

Exact minimum1.7.2, actual screen reader, physical external sync and the remaining native matrix are still OPEN. Prior exact-minimum access findings were not re-fetched or bypassed; no minimum/history decision was made. Recovery fix2a4c9bb and approved keep-all-stable/no-overwrite retention stay unchanged. No catalogue readiness claim.

## Lifecycle and durability

First native host/Xvfb wrapper `proc_941cd42c828f` exited0. Temporary WM `proc_7259b817fdce` was intentionally stopped, exit-15. Restarted native host/Xvfb wrapper `proc_a8a2c5227cb4` exited0 after graceful isolated app quit. At09:21:16 MSK port9233 was free and no scoped host/WM/Xvfb remained. [Lifecycle receipt](2026-12-02_pf13-settings-focus/lifecycle.json).

[Evidence manifest](2026-12-02_pf13-settings-focus/evidence-manifest.json) hashes copied snapshots/logs/captures. Drivers depend on this synthetic fixture/host setup, refuse overwriting result ledgers and are not a turnkey full-suite runner. Do not run them from the artifact directory or against real vaults. Scratch cache may expire; durable repository evidence is the continuation source.
