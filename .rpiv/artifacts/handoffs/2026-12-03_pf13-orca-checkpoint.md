---
date: 2026-12-03
author: Hermes
branch: main
repository: protocol-former
topic: "PF-13 native screen-reader acceptance, Orca on 1.15.1"
status: PF13-partial-orca-sidebar-verified
---

# Protocol Former — Orca speech checkpoint

Start here after [public minimum 1.7.4](2026-12-03_pf13-public-minimum-checkpoint.md). [Validation and remaining scope](../validation/2026-12-03_pf13-orca.md), [frozen evidence, real audio and verifier](../validation/2026-12-03_pf13-orca/README.md), [release readiness](../../../RELEASE_READINESS.md).

- Isolated native **Obsidian 1.15.1 / Orca 48.1 / Linux ARM64**, English/light, sidebar Runner, five observations from only `n.p4wtTJ`. Actual X11 keyboard drove focus and submission; recorded Speech Dispatcher/eSpeak NG audio at the private PulseAudio sink. Separate GTK positive and idle-silence calibration. The field, blank submission message, completion, self-check label and checked state were all confirmed. Exact synthetic note, unchanged protocol/settings and process teardown checked; CDP 9233 free.
- The exploratory apparent silent error/checkbox were buffered Orca logs, not reproduced defects. Read the finalized Orca FILE after clean exit; don't equate live log absence with missing speech. Do not equate the Runner's plain checklist checkbox with Obsidian's stock Settings toggle. No runtime source, public history or retention changes; no new publication preflight claim.

## Next

PF-01–PF-12 remain locally prepared; PF-13 remains OPEN. Don't replay current-host sidebar speeches without a relevant regression. The next local accessibility cell can reuse the scratch-only stack for an isolated **minimum-host 1.7.4** speech check (adjust installer/window/trust readiness to actual 1.7.4; do not assume 1.15.1 internals) or a bounded check of spoken editor dialog titles, errors and focus return. Keep the 1.15.1 stock `ToggleComponent` checked-state workaround for a separate decision and physical external sync dependent on an actual second endpoint with synthetic data. Full matrix remains in `RELEASE_READINESS.md`.

Only synthetic vaults; safe builds/tests use `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. No real vault, production transport, external support messages, system/Hermes/other-profile changes, or push/tag/bump/release/catalogue. Keep-all-stable/no-overwrite unchanged.
