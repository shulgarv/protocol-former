# PF-13 — Native storage Apply failures and package namespaces

Date: 2026-12-02 (MSK). Clean entry `58e91c7ef418d2b1e0db99286e56473088d33608`; unchanged runtime source `6cda4ce9cf19d15f99468db4a12c9ef7b4274250`. No runtime patch was needed for this subset.

## Real host, bounded scope

Official Obsidian **1.15.1 ARM64**, Electron **43.8.9**, separate freshly seeded synthetic HOME/config/cache/profile/vault/Xvfb and loopback CDP. Only the local byte-verified `radiprotocol` build was loaded. Both Settings drivers used the real EN same-window UI. Package installation was through the real local-import service, not the Library UI or registry transport. The interrupted fixture used the actual validated install plan and journal writer, with no committed marker; this was not a crash or app-restart test. No production transport, real vault, external publication or configuration change.

## Final measured subset — 12 unique PASS

- **Seven Settings observations** (`apply1`, exit 0). Prewrite rejection keeps previous bytes, previous in-memory roots and services, and the draft; keyboard Apply retries successfully. Postwrite acknowledgment rejection uses the same honest unknown-outcome message even though the exact persisted file already contains the new values; in-memory roots and both service identities stay old. Re-applying the old in-memory pair still writes and reconciles the disk. An injected error *inside* the actual rebuild before service publication leaves new persisted/in-memory roots and both old service identities; retry replaces the pair without another write. A held save disables the rerendered Apply button, accepts only the captured snapshot, and keeps a newer draft for a separate Apply. Error status text is present in two native AX snapshots; no screen-reader speech was tested.
- **Five installer/namespace observations** (`namespace1`, exit 0). A real local release commit produced a protocol, snippet and installed marker at the original roots. For protocol-only, snippet-only and both-root changes, Apply made no vault adapter list calls and changed no non-settings file. With the new roots active, uninstall of the old installed release was refused with a namespace mismatch; duplicate import was refused as already installed. An explicit installer recovery call quarantined the separate interrupted journal, enumerated only the transaction directory, did not run orphan cleanup and made zero removal/rename attempts. The original, adjacent and uncommitted fixture files were byte-identical across each case. A different local release then committed only its expected protocol/snippet/marker at the new roots. This does not certify old-package Runner/editor usability under reconfigured roots.

The simulated pre/post-write rejection and rebuild dependency failure are injected boundaries on the real host, not physical filesystem failures. Restore checks passed for all hooks. No new runtime behavior or release readiness was inferred from the automated suite.

## Verification and close

- Scoped Vitest: 5 suites, **141 passed**, exit 0. `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH= npm run check:release`: **2016 passed, 2 opt-in skipped; 114 suites passed, 1 skipped**, exit 0. Full gate executed on unchanged runtime before the documentation update.
- Built and installed main.js: **624669 bytes**, SHA-256 `d1ec77ec4fd8658c0a0348946c2aa3cb011c49790851c968e4915fde534b0429`; styles and manifest match the build. [Frozen evidence and read-only verifier](2026-12-02_pf13-storage-native/README.md).
- Graceful isolated host exit 0. Host PID `358391`, Xvfb PID `358386` absent; CDP port `9233` free; final settings bytes unchanged after exit. No background continuation.

PF-13 remains OPEN. This adds the storage subset, not an exact-minimum/alternate-host matrix, full locales/themes, audible screen reader, physical sync, or catalogue readiness. Next bounded native work: Runner output after target deletion; then explicit GET reconciliation against a fake/local Library transport (no production endpoint or POST).
