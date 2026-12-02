---
date: 2026-12-02
author: Hermes
branch: main
repository: protocol-former
topic: "PF-13 stock ToggleComponent checked-state cause isolated"
status: PF13-partial-stock-host-state-cause-isolated-no-workaround
---

# Protocol Former — stock ToggleComponent isolation checkpoint

**Historical checkpoint; next step completed in [node-editor native checkpoint](2026-12-02_pf13-node-editor-native-checkpoint.md).** [Validation](../validation/2026-12-02_pf13-toggle-state-isolation.md), [durable evidence/reproduction notes](../validation/2026-12-02_pf13-toggle-state-isolation/README.md), [plan](../plans/2026-12-02_pf13-toggle-state-isolation.md), [previous name milestone](2026-12-02_pf13-settings-accessible-names-checkpoint.md), [readiness](../../../RELEASE_READINESS.md).

## Completed requested next step

- Entry baseline `b685893a141185395e483b12d7f9cebf188729fc`, clean main. This milestone is diagnostics/docs only; latest runtime code remains **`7743ff199b9b55e50fba9156969394b082c23e54`**. Discover final docs HEAD/status live; no automatic pull/reset.
- Pinned real Obsidian1.15.1 ARM64 in a new isolated synthetic vault, only tiny `pf13-toggle-probe` loaded. No Protocol Former source/bundle/CSS in the reproducer. Cached official archive digest verified; exact executable/asar hashes retained.
- Cause isolated: stock ToggleComponent setValue changes this.on/is-enabled/callback, not the wrapping label's internal input.checked; Space/Enter prevent default and invoke the same value toggle. Mouse changes the native checkbox independently and can invert DOM/AX relative to public/visual value. Same result through public Setting.addToggle/direct component, with/without aria-label, both native Settings modes. Plain HTML checkbox DOM/AX responds normally.
- Actual final native driver **exit0**, **78 unique OBSERVED** (39 per mode), **390 raw AX checkbox nodes**,31 callbacks per mode,0 observed pageerrors. All78 snapshots have at least one stock mismatch;286 public/native discrepancies across captured states. Counts independently reviewed and parent verified with standard-library evidence verifier. **Not accessibility PASS or screen-reader acceptance.**
- No production fix/workaround applied; no plugin source/assets/metadata/dependency change. A host-prototype patch/input-sync/ARIA shim is not an incidental correction; discuss any proposed scoped workaround separately. Known host limitation remains open, not waived. Previous names and recovery fixes remain intact; folder suggestions did not require a plugin patch.

## Verification and scope

- Durable bundle includes executed fixture/drivers/runtime method inspection/ledger/logs/screenshots and ZIP with all78 raw AX snapshots. Manifest hashes21 copied evidence files; read-only verifier checks hashes/CRC/AX/DOM/callbacks/identity/lifecycle. See reproduction notes for pinned-cache/Playwright/trust prerequisites; never run from evidence directory or against a real vault.
- Full check:release **not rerun** (no runtime edit); earlier2010PASS/2opt-in skipped is historical. Local docs/evidence verification is a separate checkpoint. Do not equate this diagnostic exit0 with release readiness.
- Synthetic host gracefully quit, tracked wrapper `proc_33114d3bc5da` exit0; host297023/Xvfb297019 absent and port9233 free at10:25:05MSK. No running native continuation. Cached scratch retained.
- Local only: **no push/tag/bump/release/catalogue, real-vault install/access, production Library transport, backend/web/production, system/Hermes/other-profile changes**. Keep-all-stable/no-overwrite unchanged. No clinical autosave/new persistence. Normal build/test overrides remain `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`.

## Next work

The diagnostic question is answered; do not repeat it or silently patch the host. Resume the remaining PF-13 synthetic-native matrix, preferably a bounded **node-editor lifecycle/accessibility subset**: readonly package, child-picker Escape/backdrop priority, Save/Discard/Cancel, injected save failure, focus return/Tab handling. Read existing source/tests/previous native coverage first and do not claim unexercised scenarios.

Overall PF-13 remains OPEN: exact minimum1.7.2 unavailable/untested, actual screen reader/native checked-state limitation, physical sync, remaining editor/picker/output/close/storage namespace-persist-rebuild failure/target-delete/fake-Library reconciliation scenarios. Keep root readiness and per-scenario evidence honest; diagnosing this host limitation does not close the whole matrix or authorize publication.
