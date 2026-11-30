# PF-07 — Storage paths: validation

Date: 2026-11-30, MSK. Repository: `/home/hermes/projects/protocol-former`, branch `main`.
Baseline: `7019d009e83762a19ae419dc10e7cf0b3e25985a` (clean).
Code commit: `e04dc79288406487aece29310807339c051fb022`.

## Implemented contract

- Both storage fields are tab-local drafts. Typing, input Enter, blur and FolderSuggest selection do not persist or rebuild services. The shared standard **Apply paths** button commits both completed fields together; keyboard activation belongs to the native button. This is the explicit-Apply fallback allowed by the original PF-07 plan, not the preferred automatic blur/Enter contract. FolderSuggest itself and its other consumers are unchanged.
- Existing normalizer and `assertNoTraversal` preserve slash/backslash normalization, empty protocol path, snippet fallback `Snippets`, and nonexistent future folders. Reject traversal, UNC/network paths, drive/URI colon, control characters and cross-platform reserved filename characters. No vault existence check or implicit directory creation.
- `saveStoragePaths` and ordinary `saveSettings` share the existing WriteMutex implementation with one settings key. Save the completed override snapshot before publishing roots to shared settings, preventing provisional roots leaking into a concurrent registry rebuild. Later unrelated edits are captured by queued ordinary saves.
- One confirmed changed pair → one persistence then one service rebuild. Duplicate clicks are guarded before awaits; normalized-equivalent paths are no-ops. Rerendered controls reflect the in-flight guard; later draft edits survive completion.
- Save rejection keeps previous roots in memory and reports **unknown disk result**, not a proven rollback. A later explicit Apply forces persistence even if the draft returns to the previous roots. Errors never expose raw adapter text.
- Rebuild rejection retains confirmed saved settings, leaves the old runtime service/client intact, and offers rebuild-only retry. The UI explicitly describes this partial state; no compensating settings rollback is attempted.
- Main constructs client/service locally before publishing either reference. Rebuild performs no recovery, migration, network or vault I/O. The constructor-based test uses actual services and a synthetic injected constructor failure.
- EN/RU explain that changing roots does not move files or installed packages. No new CSS/dependencies or identifiers/schema/version changes.

## Review findings resolved

1. Initial independent review identified provisional roots exposed during an awaited save. A concurrent registry callback could rebuild from those roots before the original save rejected. Resolved with shared serialized persistence and publish-after-confirmation; deferred-save tests cover rejection + registry rebuild and successful roots + unrelated queued edits.
2. Pre-existing installer defect reproduced: with no committed marker and only one root changed, rollback quarantined the mismatched journal but the subsequent orphan scan deleted the unchanged-root files. Three realistic synthetic cases (protocol-only, snippet-only, both) initially produced **2 failed / 13 passed** in the hardening suite. Fix: skip the whole orphan pass whenever rollback/quarantine failures remain. Existing rollback reports/journals are preserved, cleanup is not reported successful. Legitimate orphan cleanup remains available on clean recovery passes. No new old-root scans or destructive migrations were added.

## Executed verification

All test/build invocations used:

```sh
OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=
```

No `.env` content, real vaults or production submissions were read/exercised.

- Baseline: settings-tab, folder-suggest, installer-hardening — **3 suites / 52 passed**, exit 0.
- Initial UI RED: settings-tab — **19 failed / 35 passed**, exit 1. Previous async input handlers also emitted two unhandled synthetic failure rejections; final tests have none.
- Atomic rebuild RED after correcting the test spy to the real `recoverInterrupted` method: **1 failed / 1 passed**, exit 1. Current test passes.
- Settings queue RED: **2 failed / 2 passed** before introducing `saveStoragePaths`, exit 1.
- Single-root interrupted recovery RED: **2 failed / 13 passed**, exit 1; actual orphan cleanup of the unchanged namespace was observed in the in-memory fixture.
- Final focused: settings-tab, settings-storage-rebuild, folder-suggest, installer-hardening, library-installer, library-service — **6 suites / 144 passed**, exit 0.
- Separate final focused build and lint: exit 0 each.
- Final safe `npm run check:release`: **exit 0**; test start **18:24:18 MSK**, **1832 passed / 2 opt-in skipped**, **108 suites passed / 1 skipped**. Build/TypeScript, lint, planning, consistency, agent guidance, knip, CSS and i18n audits passed; **526 EN/RU keys**. No code changes after this gate.
- Independent final read-only review found no material issues and independently ran all six focused suites successfully. Initial review findings above are not left outstanding.
- `git diff --check` and staged diff checks passed. Code committed locally, with clean worktree before docs-only checkpoint.
- One direct `tsc` command was blocked by the environment scan-size guard before execution. No guard bypass was attempted; the supported project `npm run build` and complete check:release subsequently ran TypeScript successfully.
- Existing Vite config future-loader warning remains non-blocking.
- A correction to the stale uninstall comment in `src/library/CLAUDE.md` was blocked by the protected-agent-file approval timeout; no retry/bypass was attempted and that file was not changed. Its installed-record-derived deletion comment conflicts with actual identity/current-root verification; implementation and focused tests are authoritative. The reusable skill reference was updated through the supported skill tool.

## Limits

Automated-pass is not real Obsidian acceptance. Native button keyboard behavior, actual FolderSuggest pointer/keyboard event order, visible layout/focus, current/minimum host versions, themes/narrow windows and screen-reader behavior remain open. No install or synthetic Obsidian runtime was authorized/executed. Previous PF-01—PF-06 runtime and multi-editor/sync limits remain open.

Version remains `3.7.2`, minimum `1.5.7`. Local commits only; no push/tag/release/install/catalog submission, retention/config changes, backend/web/production actions. Original UX plan unchanged. Full catalog readiness is not claimed.
