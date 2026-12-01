# PF-13 — scoped native acceptance and recovery-state correction

Date: 2026-12-01. Baseline `9c9c9d16bd41015c74dd09240497518769cc8134`, main, clean at entry.

## Authorization

Роман explicitly authorized downloading/running isolated Obsidian instances and installing the local Protocol Former build only into separate synthetic vaults. No real vault, system settings, production transport, push/tag/version/release/catalogue action. Keep approved keep-all-stable/no-overwrite unchanged. All normal build/test commands retain `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`; installation is a separate explicit copy only to the scoped synthetic vault.

## Native setup and limitations

- Work root `/home/hermes/.hermes/cache/scratch/pf13-native-20261201`; isolated HOME, XDG config/cache and user-data-dir, Xvfb private display, loopback CDP. No `--no-sandbox` or system configuration changes.
- Current official desktop feed returns 1.15.1. Official arm64 tarball SHA-256 `acc219e57e2630c4936e7655126572b62167ea02c2e66f8c25c948ad072b4e70`, verified against GitHub asset digest. Native window reports 1.15.1, Electron 43.8.9, Chromium 150.0.7871.250.
- Exact minimum 1.7.2 public GitHub release API and direct asar URL return 404. Official changelog identifies 1.7.2 as Catalyst early access: https://obsidian.md/changelog/2024-09-19-desktop-v1.7.2/. Do not bypass access restrictions, call 1.7.4 equivalent, or silently change the minimum.
- Playwright installed in a scratch-only venv attaches to the real Electron renderer; this is native host automation, not the repository's DOM mock. Vault API calls prepare synthetic state; UI checks use actual keyboard/mouse actions. Injected save faults must be labeled as injection, not physical disk failure.

## Confirmed defect / minimal fix

Real native sidebar post-save rejection leaves root classes `rp-state-content-only rp-state-actions`. CSS hides `.rp-runner-session-actions` under content-only, so Retry saving and Copy protocol result have zero layout boxes. DOM existence checks missed visibility. The same stale class affects uncertain conclusion insertion after content-only completion.

Add two behavioral regressions: writing-only → recoverable output → completion; completed runner → uncertain conclusion insertion → recovery. Verify state classes are mutually exclusive and retry does not repeat editor mutation. Both tests fail on the original code at content-only=false assertions. Change only the two recovery branches to clear content-only when enabling actions; keep writing-only behavior, write safety, contracts and styles unchanged.

## Verification

Focused RED → focused GREEN → safe build → reinstall built assets only into synthetic vault → native repro for output and conclusion recovery including visible Retry/Copy and single insertion. Then safe full release gate, diff check and independent bounded review. Record passed scenarios and remaining native matrix separately; no catalogue readiness claim.
