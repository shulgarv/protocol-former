---
date: 2026-12-03
author: Hermes
branch: main
repository: protocol-former
topic: "PF-13 native public minimum Obsidian 1.7.4"
status: PF13-partial-public-minimum-verified
---

# Protocol Former — public minimum checkpoint

Start here after [native onboarding](2026-12-02_pf13-onboarding-native-checkpoint.md). [Validation and remaining scope](../validation/2026-12-03_pf13-public-minimum.md), [frozen evidence](../validation/2026-12-03_pf13-public-minimum/README.md), [release readiness](../../../RELEASE_READINESS.md).

- Роман approved 1.7.4 as the local minimum if the bounded native run succeeded. Exact 1.7.2 is still untested (Catalyst Early Access, official public release/ASAR 404), not treated as equivalent.
- Real Linux ARM64 Obsidian 1.7.4 ran twice in independent synthetic vaults. Final `pf13-floor-run.LyudGs` used the updated manifest and matched runtime JS/CSS bytes from the candidate. Ten final observations cover sidebar and floating launch/completion/output, start-from-node/free-text/loop/snippet/history, editor opening and keyboard Settings Apply. Final exact three note texts, snippet and settings read back after quit; only documented viewport/updatedAt changed in the protocol. No runtime source fix, no page error or renderer HTTP(S) request. Owned host/Xvfb stopped; CDP 9233 free.
- Source metadata/readmes now 1.7.4. No package bump, frozen history rewrite or retention/workflow changes. Source and strict publication checks and exact exits are in the evidence directory. `3.7.2 → 1.5.7` is still historical; strict publication must fail on the new unversioned source state.

## Next

PF-01–PF-12 remain locally prepared; PF-13 remains OPEN. Do not replay accepted subsets unless a change affects them. Take the next bounded native accessibility item: actual screen-reader interaction on an isolated synthetic host. Check the available runner/environment first; Chromium AX inspection is not speech. The independently diagnosed stock 1.15.1 ToggleComponent checked-state mismatch remains open; implementation of a workaround is a separate decision. Physical external sync still needs a second real endpoint on synthetic content, not a local second editor. Other untested cells remain in the readiness matrix.

Only synthetic vaults; safe builds/tests use `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. No real vault, production transport, external support messages, system/Hermes/other-profile changes, or push/tag/bump/release/catalogue. Keep-all-stable/no-overwrite unchanged.
