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

Роман deferred **all further screen-reader setup and checks** for this milestone on 2026-12-03, including the previously proposed 1.7.4 run. Keep the completed audio evidence and existing labels/semantics, but do not schedule new speech work or treat the untested cases as passed. The stock `ToggleComponent` checked-state mismatch remains documented; no workaround is authorized.

PF-01–PF-12 remain locally prepared; PF-13 remains OPEN for the in-scope functional matrix. Resume with **first run in a fresh offline synthetic vault on the minimum host (1.7.4)**: explicit demo opt-in, no-overwrite behavior, and the first persisted result. The ordinary configured-vault minimum-host flow was already tested; do not replay it without relevant regression. Keyboard and focus remain in scope. Physical external sync still needs an actual second endpoint with synthetic data. See `RELEASE_READINESS.md`.

Only synthetic vaults; safe builds/tests use `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. No real vault, production transport, external support messages, system/Hermes/other-profile changes, or push/tag/bump/release/catalogue. Keep-all-stable/no-overwrite unchanged.
