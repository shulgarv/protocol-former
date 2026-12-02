# PF-13 — native protocol picker

**Bounded native PASS: 9 scenarios, no plugin code change. PF-13 overall remains OPEN.** Date: 2026-12-02 MSK. Baseline `f040419656f2002e3f5f4c41e1047a8643060fa5`, clean local `main`. Dedicated follow-up to the [first native pass](2026-12-01_pf13-native-acceptance.md), which saw Create but did not exercise actual persistence, and [PF-06](2026-11-30_protocol-picker-pf06.md), which exercised methods and wiring rather than native key handling.

## Native scope

Official Obsidian **1.15.1 ARM64**, Electron **43.8.9**, Chromium **150.0.7871.250**, EN, default light theme. The driver rehashed the official archive against the previously recorded release digest, verified each copied asset against the safe build, and verified the live vault path, app version and single local `radiprotocol` plugin. Fresh synthetic vault, separate HOME/XDG/user-data, private Xvfb, loopback-only CDP, no sandbox bypass. The Library registry setting pointed to an inert loopback address; no Library network or production flow was exercised. Application profile isolation is not OS-level filesystem/network confinement.

## Accepted run `ffbz1q`

| Scenario | Live assertion |
| --- | --- |
| Run partial → Escape | Case-insensitive partial match, two same-name rows with distinct visible vault-relative paths, ArrowDown actually changes selection; Escape opens nothing. |
| Run duplicate selection | ArrowDown → ArrowUp → ArrowDown → Enter starts the correct second path in the floating Runner, with its distinct synthetic question and the intended target note. |
| Run name-only no results | Query matching only a folder segment yields no selectable rows; Enter starts nothing; Escape closes. |
| Editor empty | Existing rows only, no Create; Escape leaves no editor open. |
| Editor whitespace Enter | Existing rows only; default Enter opens the first existing file, not a new file. |
| Editor exact match Enter | Exact name with surrounding spaces and case differences shows both duplicates without Create; ArrowDown → Enter opens the second document ID/path. |
| Editor partial default Enter | Both existing rows precede Create; Enter on the default opens the first existing file. |
| Editor no results: cancel and create | Create is the only selectable row. Escape leaves vault and editor unchanged. Reopen and Enter creates and opens the exact trimmed `.rp.json`. |
| Editor mixed explicit create | With matches present, ArrowDown twice highlights the separate last Create row and Enter creates and opens the exact trimmed `.rp.json`. |

Keystrokes were Chromium `isTrusted` native actions. Playwright drove the UI (menu button clicks and real key delivery); native vault APIs only seeded the fixture. Byte/SHA readback confirms two newly created valid protocol documents (Start node, no edges) and all four originals unchanged, including the target Markdown. Final file inventory is identical after graceful quit. A genuine screenshot visually confirms duplicate labels with different paths and a separately highlighted Create row. The AX snapshots contain both paths and the Create text where expected; no claim about speech or complete modal accessibility.

The first driver attempt observed the live row moving and Escape closing the prompt, but its document-capture listener missed the ArrowDown event consumed by the host. It stopped without recording a PASS. A passive window-capture listener observed the same real input earlier, with no change to Obsidian or plugin behavior. A fresh vault produced the single accepted run. The separate first-attempt log and DOM state remain in `diagnostics/`.

## Verification and limits

- **38 focused tests passed / 3 suites**, and safe `npm run check:release` **2028 passed, 2 opt-in skipped; exit 0**. Both used `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. The full gate is not publication preflight or native acceptance.
- [Evidence and read-only verifier](2026-12-02_pf13-picker-native/README.md). Host exited 0, private Xvfb and app PIDs gone, port 9233 no longer listening.
- The dedicated run covers Run and Editor commands in EN on one host. Start from specific node and Export share the picker but were not rerun here. Not exact 1.7.2, audible screen reader, physical sync, native stock ToggleComponent checked-state remediation, or full RU/theme/narrow-window picker acceptance. The creation checks are for the observed names/paths, not a global concurrent no-overwrite audit.
- No real-vault access, production, push/tag/bump/release/catalogue work; source minimum/history and keep-all-stable/no-overwrite unchanged.
