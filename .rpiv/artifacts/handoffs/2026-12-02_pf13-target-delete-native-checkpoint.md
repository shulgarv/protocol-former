---
date: 2026-12-02
author: Hermes
branch: main
repository: protocol-former
topic: "PF-13 native Runner target deletion"
status: PF13-partial-target-delete-verified
---

# Protocol Former — Runner target-delete checkpoint

Start here after the [storage handoff](2026-12-02_pf13-storage-native-checkpoint.md). See [validation](../validation/2026-12-02_pf13-target-delete-native.md), [frozen evidence](../validation/2026-12-02_pf13-target-delete-native/README.md), [readiness](../../../RELEASE_READINESS.md).

- Clean entry `ee5f4d3f58b3d33935006cd828b1c8950f939f16`; unchanged runtime `6cda4ce9cf19d15f99468db4a12c9ef7b4274250`. This is a docs/evidence milestone; inspect live Git before resuming.
- Obsidian 1.15.1, isolated synthetic vault, only local `radiprotocol`: **4 PASS** on final `accepted` driver, floating/sidebar × ready/queued. Native local trash emits a delete event for the original bound file. Both presentations close and unregister, with unrelated active editor/file and already committed trash bytes intact. A queued answer was suppressed even when a distinct target was recreated at the same path before mutex release. Stock `onUnloadFile` invoked save on the target without a write; classify it separately. Does not cover cancellation once physical write begins, target deletion from external sync, or preserving pending text after the session closes.
- **116 focused / 2016 full passed**, 2 opt-in skipped in the full gate. Driver and host exit 0, owned PIDs gone, port `9233` free, 14 scoped persisted file hashes unchanged after quit. Do not combine failed probes or prior other subsets into this run.

## Next

Continue with **native Library status reconciliation using a fake/local transport**: interrupted `sending` observed on reload as unknown, explicit GET and terminal/negative outcomes, retry lock released only by a definitive GET, rejected URL remains inert. Discuss the exact cases against the live handoff/source; use no production endpoints and do not send a real POST. Keep the remaining exact minimum, actual screen reader/native stock checked-state limitation, physical sync and full matrix OPEN.

Local-only scope; normal gates use `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. No real-vault access, production Library transport, backend/web/production, push/tag/bump/release/catalogue, retention, system/Hermes/other-profile changes. Keep-all-stable/no-overwrite unchanged.
