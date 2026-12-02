# Native node-editor evidence — read-only verification and rerun limits

This bundle contains genuine synthetic Obsidian1.15.1 observations, not generated UI, mocks or production installation. See [validation](../2026-12-02_pf13-node-editor-native.md).

## Verify saved evidence without a host

```bash
python3 verify_evidence.py
```

Standard-library-only verifier checks81 frozen evidence files against manifest size/SHA-256; ZIP CRC and21 raw AX snapshots; fixed3 ledger/log identity;28 unique final PASS observations; the before/after focus defect; gated writes; managed-file bytes;126 focused/2016 full test log evidence; final asset readback and recorded host closure. This README is explanatory and outside the frozen copied-evidence manifest. A successful verifier proves consistency of saved evidence, not that it re-exercised Obsidian or certified screen-reader/whole-PF13 acceptance. The bundle-local `.gitattributes` disables whitespace lint only for these raw `*.log` data files so captured trailing blank lines are preserved byte-for-byte; source/docs whitespace checks remain active.

## Authoritative final run

- **`fixed3-summary.json`, `fixed3-run.log`, `fixed3-editor-results.jsonl`, five `fixed3-check_editor_*.log`**: all five steps actualexit0,28 unique PASS (question16/snippet8/managed4) on the fixed build. Earlier `accepted` is the old-build28 subset; exploratory ledger30 and partial fixed/fixed2 logs are NOT extra final coverage.
- `backdrop-cancel-focus-before.json` / `-after.json`: actual old generic-backdrop focus versus fixed Close-button focus inside dialog, with draft retained. Raw AX in ZIP agrees. After also exercises actual Tab→Question field and Shift+Tab→Close.
- `fixed3-backdrop-content-comparison.json`: exact before/after comparison. Only existing viewport/updatedAt metadata is permitted to differ, no other protocol changes; final run records no changed keys. This is separate from unchanged-byte assertions in other scenarios.
- `fixed3-gated-write-classification.json`: real store/adapter instrumentation, restored after the scenario. Exactly one node-edit mutation and one successful write in this run. Other possible viewport-only writes are not silently counted as duplicate node Save.
- `final-protocol.json` / `final-managed-protocol.json`, `host-final.json`, `fixed-install.json`: exact readbacks, built/installed asset identity, hook removal, only local `radiprotocol` loaded. Managed protocol matches the original hash; this is a synthetic managed-path guard, **not an installed-package E2E**. Form/Save/Delete remain visually enabled; writes are denied with a notice.
- `focus-red.log`, `focus-green.log`, `check-release.log`, `check-release-final.log`:4RED/122PASS before source fix →126GREEN, and full2016PASS/2opt-in skipped after the targeted lint-artifact exclusion. The earlier failed lint gate is preserved.
- `raw-ax.zip`: all21 snapshots across exploration/baseline/regression/final phases, not21 final scenarios. Genuine synthetic screenshots include fixed3 save rejection and readonly notice; no separate image-model review is claimed.
- `launch.json`, `exit.json`, `lifecycle.json`, host logs: graceful host303094 exit0, owned Xvfb303090 gone, port9233 independently verified free. Final protocol hash also unchanged after quit.

## Native rerun prerequisites — never run here

Copy the driver snapshots into a **new scratch root**, not this artifact directory, and use only a newly seeded synthetic vault. Paths resolve from `__file__`; launching/installing from this directory would write evidence/fixtures here. Do not select real vaults. The scripts are snapshots of a working procedure with prerequisites, not a fully portable one-command runner.

1. `launch_host.py` assumes the sibling cache `pf13-native-20261201` still contains the official Obsidian1.15.1 ARM64 tar and extracted host; it verifies the official recorded digest `acc219e57e2630c4936e7655126572b62167ea02c2e66f8c25c948ad072b4e70`. Scratch may expire. Obtain/reverify the official pinned asset if absent; don't silently replace it with a different version.
2. Launch under tracked process management with separate HOME/config/cache/profile/vault/private Xvfb and loopback9233. No sandbox bypass. These are isolated app data, not OS-level filesystem/network confinement; resolver flags are not a firewall. Native Playwright environment originally used `pf13-native-20261201/venv/bin/python`.
3. Run `seed_editor.py` only in the fresh fixture. It copies exact local baseline assets and refuses overwrite. Its baseline main.js hash is the previous verified build; `install_fixed.py` explicitly swaps to the built focus-fixed bundle later. Reusing these hash-pinned scripts with a future build requires conscious update/review, not an assertion bypass.
4. Open native Settings→Community plugins→Exit Restricted mode in that synthetic vault only, discover/enable local `radiprotocol`, wait for its Settings-tab registration, create/open one actual editor leaf and load the synthetic protocol. APIs are fixture setup; keyboard/mouse actions are scenario evidence.
5. Startup recovery legitimately cleans uncommitted `library/<package>/<version>` namespaces with no installed marker. For readonly-path checks, recreate **only the exact known managed fixture after startup recovery** via public vault APIs and compare it to its original seed hash. `managed-post-startup-seed.json` records this; `install_fixed.py` repeats it after reload. Do not disable recovery or fabricate a marker.
6. Plugin reload may leave more than one editor leaf, including hidden restored tabs. Inspect exact IDs/paths/visibility. In this disposable fixture, only one known extra synthetic editor tab was closed (`reload-leaf-setup.json`), without deleting files. `editor_host.host()` now requires exactly one editor leaf; preserve unrelated leaves and never diagnose a hidden global selector match as a plugin defect.
7. On a clean current fixed host with that one editor leaf and managed fixture, `run_final_matrix.py` uses a new document and unique output prefix. The final successful command was:

```bash
PF13_EDITOR_FINAL_RUN=fixed3 \
PF13_EDITOR_FINAL_PATH=Protocols/Editor-fixed3.rp.json \
/path/to/scratch-playwright-python run_final_matrix.py
```

It launches five bounded drivers, verifies exits/counts, and never overwrites an existing final document/ledger. Driver environment uses `PF13_EDITOR_RUN` and `PF13_EDITOR_PROTOCOL` to select this synthetic document. Final driver versions include the focus regression assertion; earlier old-build logs were captured before that assertion was added.

8. `check_backdrop_cancel_focus.py before|after` needs the appropriate old/fixed installed build and unique `PF13_EDITOR_RUN`; it preserves the draft/file and checks actual DOM/AX focus. It must not be used to relabel an untested build as before/after.
9. All injected adapters/store wrappers must be restored in finally. `close_host.py` readbacks assets/final documents, scans only enumerated synthetic settings/workspace JSON for unsaved sentinels, then quits the isolated app. Afterwards wait for the wrapper and verify the exact owned PIDs/socket. A bounded scan is not an exhaustive persistence audit or session-recovery guarantee.

No patient data, real-vault access, production Library transport, push/tag/bump/release/catalogue or host-global change is authorized by this bundle.
