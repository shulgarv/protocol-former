# Stock ToggleComponent 1.15.1: durable diagnostic evidence

This bundle records a real synthetic Obsidian run, not mocks, a production patch or complete accessibility acceptance. The fixture loads **only `pf13-toggle-probe`**. Protocol Former is absent. See [validation](../2026-12-02_pf13-toggle-state-isolation.md).

## Verify without launching anything

```bash
python3 verify_evidence.py
```

The standard-library-only verifier checks SHA-256/size of the 21 manifest-listed evidence files, ZIP CRC, 78 unique observations (39 per mode), the 390 raw AX checkbox nodes, DOM/AX checked agreement, public-value/visible-class agreement, callback histories, exact host/plugin identity and recorded lifecycle closure. It does not certify screen-reader speech or re-run the host. The manifest covers copied evidence/fixture/scripts; this explanatory README is not in that frozen manifest.

## Files

- `fixture/main.js`, `fixture/manifest.json`: exact installed tiny plugin. Public `Setting.addToggle()` false/true, named toggle, direct `new ToggleComponent()`, and plain HTML checkbox.
- `initial-inspection.json`: actual runtime constructor/method text and initial native DOM. `setValue` has no native checked synchronization.
- `reproduce_state.py`: actual successful driver. Programmatic fixture setup/public setValue is distinct from native Space/Enter/mouse input. AX checked is mapped through backend DOM identities, not array order.
- `state-results.jsonl`, `state-run.log`, `summary.json`: 78 **OBSERVED**, not accessibility PASS. All snapshots contain at least one mismatched stock control, not necessarily every control in every snapshot.
- `raw-ax.zip`: all 78 full raw AX snapshots, named by mode/phase; no data omitted from the original snapshots.
- `*-synthetic-probe.png`: genuine screenshots from the native synthetic windows. The optional image-analysis provider returned HTTP405, so no successful separate image-model review is claimed; conclusions use actual DOM/AX/value/event evidence.
- `host-identity.json`, `launch.json`, `probe-install.json`: runtime/asset identity and isolation parameters.
- `lifecycle.json`, `exit.json`, logs: graceful host exit0, owned host/Xvfb PIDs absent. Port9233 absence was checked separately in terminal.

## Reproduction prerequisites and limits

Do **not** run launch/install/driver scripts from this evidence directory. They resolve their fixture root relative to `__file__` and write there. Copy them to a new scratch root first; never select a real vault. The launcher refuses an existing profile, installer refuses an existing fixture-plugin directory, and driver refuses existing results.

These are snapshots of the executed procedure, not a fully portable one-command runner:

1. `launch_host.py` assumes the sibling cache `pf13-native-20261201` still has the official 1.15.1 ARM64 tar and extracted host. It checks the archive against the official published digest `acc219e57e2630c4936e7655126572b62167ea02c2e66f8c25c948ad072b4e70`. Cached scratch can expire. If missing, use the official asset, verify it, and adapt only the scratch cache path; do not silently substitute another host. Actual executable/asar hashes are in `host-identity.json`.
2. Launch it as a tracked process with separate HOME/config/cache/profile/vault/private Xvfb and loopback9233. No `--no-sandbox` or host-global change. DNS resolver flags are not a firewall; profile separation is not OS-level filesystem/network confinement.
3. Run `install_probe.py` in that new fixture root. Attach using the already installed scratch Playwright environment (recorded original: `pf13-native-20261201/venv/bin/python`). Assert actual `app.vault.adapter.basePath` before any action.
4. Discover manifests, open native Settings → Community plugins → **Exit Restricted mode** only in the synthetic vault; enable only the local probe. The successful run used `app.plugins.loadManifests()` and `app.plugins.enablePlugin('pf13-toggle-probe')` for fixture loading, with the Restricted-mode consent performed through the actual button. Wait for the registered probe Settings tab. Global renderer `require('obsidian')` is not available; the fixture imports it through the ordinary plugin loader.
5. Run `reproduce_state.py`; it verifies exact vault/plugin/version, focuses the actual window and checks host `isActiveElement()` before native keyboard scenarios. It opens both supported Settings modes. It does not exercise real screen readers or save Protocol Former settings.
6. Record identity/closure and quit **only** the isolated host; wait for its tracked wrapper, check owned PID exit and loopback socket absence. The copied driver closes Settings, not the application; graceful app quit was a separate verified step.

The exploratory setup errors (global require unavailable; loader blocked by Restricted mode; duplicate Community plugins text selector; serializing the object returned by openTabById) were resolved before this final matrix. None are counted as passed observations. No host prototypes, internal input state, ARIA checked values or globals were patched to manufacture success.
