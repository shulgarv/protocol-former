# PF-13 — first result in an empty vault on Obsidian 1.7.4

**Bounded native PASS; PF-13 overall stays OPEN.** 2026-12-03 MSK. Tested local source `9c4c9b6b9f4079a88e987783ffe25867ecd09a89`; no runtime source or release changes. [Frozen evidence and rerun instructions](2026-12-03_pf13-minimum-first-run/README.md).

## Host and scope

One fresh run `pf13-first-run.pKAQba`: the actual **Obsidian 1.7.4** ARM64 app, Electron 31.6.0 / Chromium 126.0.6478.234, stock light theme, English, default floating Runner and default `Protocols`/`Snippets` roots. Reused the official installer/extraction and separately published ASAR hash from the [public-minimum milestone](2026-12-03_pf13-public-minimum.md), verifying the cached executable, installer and ASAR bytes again before launch. The safe local build's three assets matched the synthetic install before use and after quit. Fresh HOME/XDG/user-data, private Xvfb, only Protocol Former enabled, updates disabled. Before launch and before the first user action there was no Markdown content, protocol or storage root.

Chromium reported `navigator.onLine === false` before enabling the plugin and throughout the matrix. The deliberate invalid HTTP loopback registry override failed closed with an empty endpoint list; a fail-closed observer additionally guarded that exact registry client during the scenarios. There were zero registry transport attempts, zero renderer HTTP(S) requests after CDP attachment, zero page errors, and no Library view. This is a bounded offline-local check, not OS-level network confinement. No production transport or real vault was used.

## Six observations from the same run

1. **Empty vault / no automatic writes.** Run opened the no-target guidance. Before choosing anything the tree was empty. Trusted Escape dismissed guidance without creating a note, folder or protocol.
2. **Explicit demo note only.** `Create/open demo note` created just the Markdown file with the synthetic marker, opened its matching editor buffer and reached the empty-protocol guidance. The protocol folder still did not exist and no Runner was active.
3. **Separate protocol opt-in.** `Try demo protocol` created one canonical demo `.rp.json` in `Protocols` and opened the Runner on that exact note/protocol pair. The note on disk and in the editor remained byte-identical before answering.
4. **First offline result.** The answer button was focused; a trusted Enter targeting that button performed the action. Its synthetic line appeared exactly once in the bound note and matched the live editor. The original demo protocol was unchanged. No claim is made about Tab order.
5. **Existing protocol at the demo path.** For fixture setup, the driver moved the genuine protocol to a retained synthetic path and seeded a valid unrelated `.rp.json` at the original name. The explicit native demo control reported the no-overwrite error, preserved exact fixture bytes, created nothing and left the guidance usable.
6. **Existing note at the demo path.** The driver likewise preserved the worked demo under a retained filename, detached only its synthetic Markdown leaf, and seeded an unrelated note at the original name. The native demo-note control refused to overwrite it, without activating a note or launching a Runner. These fixture changes are not UI or lifecycle acceptance observations.

After graceful quit, all four non-settings files matched the last live snapshot: two preserved original demos (including exact first-result bytes) and both unrelated collision fixtures. The isolation-only settings file and all three plugin asset hashes also matched. Obsidian exited 0; Xvfb and the owning process group were gone; CDP port 9233 was free.

## Gates and remaining coverage

Safe `check:release` exited **0** on the tested source/build: **2030 passed, 2 opt-in skipped**. Strict `check:publication` exited **1** on the already documented `3.7.2 → 1.5.7` historical association versus source minimum `1.7.4`. It was not changed. The 150 historical mappings and keep-all-stable/no-overwrite workflow are unchanged. No version, push, tag, release or catalogue action.

This completes the empty-vault/default-root/English/floating first-result slice on the exact minimum host. The previously accepted ordinary configured 1.7.4 launch was not rerun. It does not cover the separately exercised current-host missing-root Settings/Retry path on 1.7.4, both Runner presentations/locales, physical sync, or the whole [PF-13 matrix](../../../RELEASE_READINESS.md#native-acceptance-matrix-overall-open-current-host-subsets-exercised). Screen-reader work remains deferred by the owner; raw AX snapshots here are evidence of the UI, not speech.
