# PF-13 — isolate native ToggleComponent checked-state

Date: 2026-12-02. Baseline `b685893a141185395e483b12d7f9cebf188729fc`, clean main at entry. Owner requested the next step: minimal synthetic stock ToggleComponent reproduction before any workaround.

## Scope

- Reuse the pinned verified official 1.15.1 ARM64 host, new separate scratch HOME/config/cache/profile/vault/private Xvfb; loopback CDP9233. No real vault or production Library transport.
- Load only a minimal synthetic probe plugin; no Protocol Former source/bundle/CSS in the reproducer. Compare public Setting.addToggle, direct ToggleComponent, with/without aria-label, and plain HTML checkbox.
- Read public getValue, visible class, native input.checked and actual AX checked; record callback events. Exercise public setValue separately from real Space/Enter/mouse events, in both Settings modes. Preserve raw evidence, count observations in code.
- Inspect the actual runtime implementation for causal evidence. Do not patch host internals. No production fix without a demonstrated plugin-owned cause; any consequential workaround requires a separate decision.
- Verify exact target and loaded plugins, save durable fixture/drivers/raw snapshots and a new handoff, quit the scoped host and verify the socket is gone. Documentation-only closure does not require rerunning unrelated full build/tests.

## Preserved boundaries

Local only: no push/tag/bump/release/catalogue, real-vault install/access, backend/web/production, system/Hermes/other-profile changes. Retain all stable releases/no asset overwrite. No clinical autosave/new persistence. Ordinary build/test overrides remain `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. Exact minimum, actual screen reader, physical sync and remaining PF-13 matrix stay open.
