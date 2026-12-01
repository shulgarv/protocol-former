# PF-11 — bundled third-party notices

Baseline: `main` / `cfd2d08076c5a7ef3d597688e4810e7bf314f2a7`, clean; source version 3.7.2, API minimum 1.7.2. Continues [PF-10](../handoffs/2026-12-01_ux-community-readiness-pf10.md) and [original plan](2026-11-30_protocol-former-ux-community-readiness.md#pf-11-лицензии-в-распространяемых-assets).

## Scope

- Local source, tests, documentation and commits only. No push/tag/release/install/catalog; no real vaults, production/backend/web, retention, system/Hermes changes.
- Every build/test uses `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`; do not read `.env`.
- Preserve metadata/history and all PF01–PF10 contracts. Strict publication metadata must remain blocked until a separately authorized version bump. Native runtime acceptance remains OPEN.

## Discovery / baseline

- Safe `npm run build`: exit 0.
- Safe focused `build-safety.test.ts` + `plugin-metadata.test.ts`: 2 suites / 47 PASS. An earlier guessed `build-environment.test.ts` filter did not exist and is not counted as coverage.
- Preliminary production esbuild probe: lodash 4.18.1, graphlib 2.1.8, dagre 0.8.5, async-mutex 0.5.0 actually contribute bytes. Host imports are external. Verify again using the real config's metafile after wiring.
- Read original LICENSE files. async-mutex's selected index.mjs already embeds TypeScript __awaiter helpers; include Microsoft notice from installed tslib 2.4.0 even though no separate tslib input survives resolution. Keep attribution conservative and state provenance, not a fictional separate bundled module.

## Implementation / acceptance

1. Add failing real-artifact test for absent original notices in current production main.js, then focused tests for generation/validation CLI.
2. Maintain a small reviewed inventory with exact package versions, bundled roots, license files and byte hashes. Reject unknown bundled package roots, unreviewed version/license changes, and stale readable notices. Do not mass-update dependencies.
3. Generate readable THIRD-PARTY-NOTICES.md deterministically from the original installed texts (only line-ending normalization), preserving all attribution and special terms. Embed the same text in a guaranteed banner; reject unsafe comment terminators rather than rewriting license content.
4. Check the real esbuild metafile after each successful build; retain a generated local report tied to the exact main.js bytes. Gate verifies the final on-disk bundle's banner, manifest/hash/inventory, plus readable source copy. Integrate gate into check:release; existing workflow already invokes it before publication, no workflow/retention edits.
5. Regression tests: positive production/minified and development builds, removed/partial/tampered notices, stale/missing artifact report, unknown package/nested package version/license drift, no-copy control flow retained. Build failure must not copy unvalidated output.
6. Independent review, full safe check:release, repeated production build comparison, exact negative artifact tamper test on synthetic copies. Record actual results and open runtime/publication gates in validation/handoff.
