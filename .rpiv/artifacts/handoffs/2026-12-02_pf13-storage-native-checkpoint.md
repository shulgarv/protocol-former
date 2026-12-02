---
date: 2026-12-02
author: Hermes
branch: main
repository: protocol-former
topic: "PF-13 native storage Apply and package namespace boundaries"
status: PF13-partial-storage-subset-verified
---

# Protocol Former — native storage checkpoint

Start here after the [node-editor handoff](2026-12-02_pf13-node-editor-native-checkpoint.md). [Storage validation](../validation/2026-12-02_pf13-storage-native.md), [frozen evidence](../validation/2026-12-02_pf13-storage-native/README.md), [release readiness](../../../RELEASE_READINESS.md).

- Resumed clean main at `58e91c7ef418d2b1e0db99286e56473088d33608`. Runtime remains `6cda4ce9cf19d15f99468db4a12c9ef7b4274250`; this milestone updates evidence/docs only. Discover latest Git status rather than assuming these anchors are live HEAD.
- On pinned Obsidian 1.15.1 in a fresh synthetic vault: two actual driver exits 0, **12 unique PASS (7 Apply + 5 namespace)**. Rejection before/after real save, retry with old in-memory roots, actual rebuild prepublication failure, rebuild-only retry, and rerender while saving. For protocol-only, snippet-only and both-root changes, installed/adjacent/interrupted files stay untouched; old uninstall and duplicate import blocked, interrupted journal quarantined on explicit recovery; a different real local import commits only to the new roots. No real disk fault or crash, no old-package runtime compatibility claim. No settings/installer source patch required.
- Fresh safe full `check:release` exit 0: **2016 passed / 2 skipped**. Focused 5 suites / **141 passed**. Host quit 0, PIDs gone and loopback `9233` free, final settings bytes unchanged after quit. Prior 28-observation node-editor subset is separate; don't combine ledgers as if this reran it.

## Next from this checkpoint

The target-delete follow-up was subsequently completed; resume from the [newer Runner checkpoint](2026-12-02_pf13-target-delete-native-checkpoint.md).

Original next step in the planned PF-13 matrix: first Runner target-delete (no implicit retarget/write, compare other open buffers and persisted synthetic files); then explicit GET reconciliation through fake/local Library transport only. Do not repeat completed storage/node-editor/settings-focus checks without new evidence. Exact minimum 1.7.2, actual screen reader/native stock checked-state limitation, physical sync and the rest of the matrix remain open. No version bump chosen; published history transition remains unchanged.

Local only: preserve `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=` for normal gates. Only isolated synthetic native runs/fixtures, no real vault, production Library transport, backend/web/production, push/tag/bump/release/catalogue, retention, system/Hermes/other-profile changes. Keep-all-stable/no-overwrite unchanged.
