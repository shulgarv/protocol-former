---
date: 2026-12-02
author: Hermes
branch: main
repository: protocol-former
topic: "PF-13 native onboarding and configured direct picker"
status: PF13-partial-onboarding-verified
---

# Protocol Former — first-run acceptance checkpoint

Start here after [sidebar Runner flow](2026-12-02_pf13-sidebar-flow-native-checkpoint.md). [Validation and reconciled scope](../validation/2026-12-02_pf13-onboarding-native.md); [frozen evidence](../validation/2026-12-02_pf13-onboarding-native/README.md); [release readiness](../../../RELEASE_READINESS.md).

- Entry `2be40a2d23fb8adb61638e084d8ec79a1f888b88` clean local `main`. Seven observations on one fresh synthetic Obsidian **1.15.1** profile, including real Escape/Enter on the existing-note picker, missing-folder Settings/Retry, explicit offline output, direct configured picker, and two byte-exact filename collision refusals. No production source changes. Five persisted content files plus exact saved settings matched after quit; owned processes stopped and CDP 9233 released. Focused 38 PASS; full source and publication gate evidence in the bundle.
- The first native ledger still owns its base empty-vault/demo/reuse observations; the later picker pass owns the expanded duplicates/search/creation matrix. Do not replay either, or this subset, without a relevant regression or different host boundary.

## Remaining decisions and evidence

PF-01–PF-12 remain locally prepared; PF-13 stays open. Do not infer publication readiness. The public exact **1.7.2** runtime asset was previously unavailable (Catalyst early access, official public URLs 404). Obtain an authorized exact artifact or discuss a separate public floor with Роман; do not silently substitute a nearby version. Actual screen-reader interaction, the isolated stock ToggleComponent checked-state issue, and physical external sync still need independent evidence; a workaround is a separate decision. The remaining matrix is summarized in `RELEASE_READINESS.md`.

Only synthetic vaults; safe builds/tests use `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. No real vault, production transport, backend/web/production work, push/tag/bump/release/catalogue or system/Hermes/other-profile changes. Keep-all-stable/no-overwrite and source minimum transition unchanged.
