# PF-13 — stock ToggleComponent checked-state isolated

Date: 2026-12-02 MSK. Baseline `b685893a141185395e483b12d7f9cebf188729fc`, clean main at entry. [Plan](../plans/2026-12-02_pf13-toggle-state-isolation.md), [previous name milestone](2026-12-02_pf13-settings-accessible-names.md), [evidence and reproduction prerequisites](2026-12-02_pf13-toggle-state-isolation/README.md).

**Requested diagnostic step completed. The cause is isolated to the tested stock Obsidian 1.15.1 component, not Protocol Former or its name patch. The accessibility issue is NOT fixed; PF-13 remains partial. No production workaround was applied.**

## Isolated fixture and identity

- Reused the pinned official Obsidian **1.15.1 ARM64**, not a newly fetched latest-release claim. The cached tar SHA-256 matches the official recorded asset digest `acc219e57e2630c4936e7655126572b62167ea02c2e66f8c25c948ad072b4e70`.
- Actual host: Electron **43.8.9**, Chromium **150.0.7871.250**; exact executable/app.asar/obsidian.asar hashes and runtime versions in [identity](2026-12-02_pf13-toggle-state-isolation/host-identity.json).
- New scratch `/home/hermes/.hermes/cache/scratch/pf13-toggle-state-20261202`: separate HOME/config/cache/profile/vault, private Xvfb display1, CDP loopback9233. No sandbox bypass, WM/system/Hermes change. Resolver flags are not a firewall; profile separation is not OS-level filesystem/network confinement.
- Exact vault path asserted. Only community plugin **`pf13-toggle-probe`** loaded, checked before and after the matrix. **No Protocol Former code/bundle/CSS loaded** in this host. Probe files copied/read back and recorded by SHA-256.
- Minimal fixture uses only public `PluginSettingTab`, `Setting.addToggle()` false/true, named toggle and direct `new ToggleComponent()`, plus a plain HTML checkbox. No component patch, forced internal checked assignment or ARIA checked workaround. Its in-memory callback ledger has no settings persistence; production persistence was not retested here.

## Causal evidence

[Actual runtime implementation](2026-12-02_pf13-toggle-state-isolation/initial-inspection.json) shows:

```js
getValue(){return this.on}
setValue(e){
  return this.on!==e && (
    this.on=e,
    this.toggleEl.toggleClass("is-enabled",e),
    this.changeCallback?.(e)
  ),this
}
```

The constructor creates a focusable label wrapping `input[type=checkbox][tabindex=-1]`. It does not initialize/synchronize that input's checked property in `setValue`. Space/Enter prevent default and invoke `onClick`, which changes public value through `setValue`; mouse activation also changes the native checkbox through browser label/input behavior. Therefore the host's public value/visual class and the native/AX checked value are independent and can disagree.

Concrete observations, identical in both supported Settings modes:

- Initial stock true, named true and direct true: `getValue=true`, visible `is-enabled=true`, `input.checked=false`, AX checked=false. Initial stock false and HTML true have matching DOM/AX state.
- Public `setValue(true)` after false: value/class true, native/AX false, whether or not an aria-label exists. Repeated same true does not add a callback or repair native checked.
- Actual Space/Enter change public value/class and emit exactly one callback per event; native checked remains independent.
- First mouse toggle after the controlled keyboard sequence can yield public/visual **false**, native/AX **true**; the next yields public/visual **true**, native/AX **false**. Thus this is not just an initially unchecked field.
- The plain HTML control changes native/AX true→false by mouse and false→true by Space, supporting the narrower component-specific diagnosis rather than a blanket inability of this Chromium/CDP setup to expose checkbox state.

The existing Protocol Former source `src/settings.ts:199–275` uses the ordinary public `addToggle/setValue/onChange` pattern. The prior exact baseline/fixed bundle comparison already showed the issue on both plugin builds. This new experiment removes Protocol Former entirely and isolates the same symptom in the host component. It does not prove that the symptom exists in every host version/OS.

## Native matrix and independent verification

Executed [driver](2026-12-02_pf13-toggle-state-isolation/reproduce_state.py), actual **exit0**, [stdout](2026-12-02_pf13-toggle-state-isolation/state-run.log), [ledger](2026-12-02_pf13-toggle-state-isolation/state-results.jsonl):

- **78 unique OBSERVED records**, **39 same-window +39 popout**. Each mode:1 initial,12 public-setValue,16 actual keyboard,8 actual mouse,2 HTML-control observations. API fixture setup and explicit focus placement are not Tab/focus-return acceptance.
- Every snapshot contains at least one mismatched stock control: **286 public/native mismatches** across captured control states. These are counts of recorded evidence, **not 78 accessibility PASS** or 286 independent bugs.
- **390 raw AX checkbox nodes** verified against corresponding DOM checked values. AX nodes are linked through backendDOMNodeId→actual DOM→fixture ID, not array order. Static evidence cannot independently replay that live DOM resolution; the driver records the mapping and verifies one node per fixture ID.
- **31 callback events per mode**, with exact target/value/history assertions; setValue repeats cause no extra callback. Initial setup occurs before registering onChange and is not an assertion that setValue never calls an already registered handler.
- Host focus guarded with actual `isActiveElement()`; no observed pageerrors in final run. Real Space/Enter/mouse events used; no screen-reader action.
- A separate read-only reviewer independently recounted the ledger, checked callback histories and all raw AX nodes; found the stock-host diagnosis supported and no reason for a production workaround as part of this diagnostic step. Parent ran the durable read-only verifier, exit0, reproducing the counts above.

[Manifest](2026-12-02_pf13-toggle-state-isolation/evidence-manifest.json) hashes21 copied evidence/fixture/script files. [raw-ax.zip](2026-12-02_pf13-toggle-state-isolation/raw-ax.zip) preserves all78 full snapshots and passes CRC. The bundle is outside expiring scratch. [Verifier](2026-12-02_pf13-toggle-state-isolation/verify_evidence.py) needs only Python standard library. Host rerun scripts retain documented pinned-cache/Playwright/trust prerequisites and are not a turnkey portable runner.

## Failed diagnostics and limits retained honestly

Before the final matrix: global renderer require('obsidian') failed (use normal plugin import); plugin enable initially left it unloaded until synthetic Restricted-mode consent; an unscoped Community plugins text selector was ambiguous; serializing the object returned by openTabById failed despite tab activation. Corrected setup used the actual consent button, scoped navigation, registered-tab wait and non-object-returning UI setup. These errors are not counted as successful observations.

Genuine native screenshots were saved; an optional separate vision-model review failed HTTP405. No successful image-model review is claimed; conclusions rest on native DOM/AX/getValue/events, not invented visual inspection. No current screen-reader speech, exact minimum1.7.2, other host/OS, full focus-return or physical sync result.

## Decision and closure

**No runtime/plugin source change.** A hidden-input sync, ARIA state shim or host-prototype patch would be a separate workaround with mouse/keyboard/disabled/lifecycle/version implications; it is not justified as an incidental plugin bug fix here. This diagnosis is not a waiver or closure of accessibility acceptance. Continue the remaining PF-13 native matrix; resolve the known upstream limitation/any proposed scoped workaround separately before claiming complete accessibility readiness.

Graceful native app quit; tracked wrapper **`proc_33114d3bc5da` exit0**. [Lifecycle](2026-12-02_pf13-toggle-state-isolation/lifecycle.json) at **10:25:05 MSK** confirms host297023 and Xvfb297019 absent; loopback9233 separately verified free. No background native continuation. Cached scratch retained, no cleanup/deletion.

Only diagnostics/docs/evidence changed. Normal source/build/tests were not rerun because production bytes did not change; the previous full gate is historical evidence, not a fresh run. Fresh documentation/evidence checks: read-only evidence verifier exit0; `check:planning` exit0; `check:agent-docs` exit0;35 local Markdown targets present; `git diff --check` clean. Tracked src/settings/metadata/lock/history/workflow bytes match entry HEAD; ignored generated main.js/styles.css hashes match the prior verified checkpoint. An initial attempt to compare ignored main.js through `git show HEAD:main.js` failed because it is not tracked; the corrected asset comparison uses its recorded SHA-256, not an invented Git baseline. No push/tag/bump/release/catalogue, real-vault install/access, production Library transport, backend/web/production, dependency/metadata/frozen-history/retention change, clinical autosave or new clinical persistence.
