# PF-12 — local release readiness and submission preparation

Date: 2026-12-01 MSK. Baseline `9a41e489d49280d34a465acde4eca03eaed3c044`, `main`, clean before new research artifacts.

[Original UX plan](2026-11-30_protocol-former-ux-community-readiness.md), [PF-11 handoff](../handoffs/2026-12-01_ux-community-readiness-pf11.md).

## Authorized scope

Local scripts/tests/docs/commits only. No push, tags, release, install, catalogue/account action, real vault, production transport, backend/web, retention, dependencies or system/Hermes changes. All build/test commands use `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. Do not read `.env`. Preserve version 3.7.2, source minimum 1.7.2, all historical mappings and existing release workflow bytes. No persistent clinical drafts.

## Implementation

1. Read-only public release/tag audit with complete pagination and one row per versions.json mapping. Save durable timestamped evidence; public asset metadata is not downloaded-byte verification. Evaluate declared compatibility thresholds, not native certification. Propose keep-all-stable retention; do not implement it.
2. Add read-only `check:readiness` for source metadata, nonempty regular release assets and their hashes, existing real notices verifier, minimum-API evidence and EN/RU disclosure/checklist presence. Add it after existing checks in `check:release`.
3. Add distinct `check:publication` using the same CLI in strict mode. It must reject the source-only version/minimum transition and unresolved retention. Pin the reviewed unsafe workflow bytes: unchanged policy is blocked, unknown changed policy also requires explicit review rather than auto-approval. This is a local preflight, not a remote trigger interlock; do not claim the unchanged GitHub workflow is wired to it. Native acceptance, authorization, fresh public-artifact verification and catalogue review remain separate even if future technical checks pass.
4. Extend both READMEs with concise network/privacy disclosures and links to a reusable root-level `RELEASE_READINESS.md` and unsubmitted `COMMUNITY_LISTING_DRAFT.md`. Root-level placement preserves the existing consistency gate's prohibition of README docs/ references; do not broaden that unrelated gate. Re-read official submission route/policies; stable x.y.z exact tag required by catalogue, despite lifecycle support for prereleases elsewhere. No account login, submission or uniqueness assertion.
5. TDD: actual CLI in disposable scratch fixtures, real minified build once per suite setup, immutable shared dependencies, no production transport. Cover read-only success/failure, missing/empty/directory/symlink assets, notices drift, metadata drift, incomplete docs/evidence, unknown flags, prerelease rejection in publication mode, known/unknown workflow blocks and command wiring. Existing notices suite remains authority for the full licence matrix.
6. Run focused baseline, RED then GREEN tests, full safe check:release, expected strict/preflight failures, independent read-only review, protected-byte comparison and git diff --check. Save validation/handoff and scoped local commits only.

## Acceptance limits

Local technical prerequisites and documentation may pass while publication remains BLOCKED. PF-13 native minimum/current host, real keyboard/focus/SuggestModal/screen-reader/themes/narrow/multi-editor/sync testing is OPEN and requires separate scoped synthetic-host permission. No catalogue readiness claim. Missing historical releases are not permission to repair history or restore/delete anything. Official rules and public evidence are dated, not permanent live truth.
