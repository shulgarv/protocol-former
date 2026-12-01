# PF-12 follow-up — retain all stable releases

Date: 2026-12-01 MSK. Baseline `7563f256e4b4365e965d01aa1eab19123081b6e6`, `main`, clean.

## Owner decision and limits

Роман explicitly requested: preserve all stable releases, tags and assets without deletion, then save everything and end the session. This authorizes local retention workflow/preflight/tests/docs changes, not push/tag/release/installation, external deletion/restoration, version bump or PF-13 native execution. Preserve all earlier privacy/compatibility/no-clinical-autosave constraints. Every build/test uses `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`; do not read `.env`.

## Minimal implementation

1. Remove the entire keep-three prune step, including release deletion, tag-cleanup and fallback ref deletion. Do not introduce any other retention cleanup.
2. Set publisher `overwrite_files: false` explicitly: upstream softprops/action-gh-release v2 action.yml defaults this to true; its actual upload code deletes existing assets when overwriting, but returns without replacing them when false. Its race-condition replacement also requires overwrite not false. Stable assets must survive reruns; never treat a skipped existing asset as proof it matches the new local build.
3. Replace PF-12 unresolved-workflow fingerprint with the reviewed retain-all workflow fingerprint, after semantic inspection and negative tests. Unknown/missing/changed workflow fails source readiness AND publication preflight, so existing check:release protects the retention contract before publication. This does not grant authorization or prove hosted execution; metadata and native acceptance remain separate.
4. Add RED/GREEN regression coverage for no pruning/ref deletion, explicit no-overwrite, three assets, strict-before-publication wiring, old destructive workflow rejection and drift rejection. Future fully aligned metadata may pass technical publication preflight in scratch without native acceptance being implied.
5. Update current README/checklist/guidance; preserve dated earlier handoff/validation/audit as history and create a new closing handoff superseding their unresolved-retention state.
6. Run focused tests, independent read-only review and full safe check:release; strict current metadata/publication must still exit1 solely for the version/minimum transition. Verify lock/manifest/history/runtime output unchanged. Commit locally, record final HEAD and closing state, stop all work until a new request.

## Evidence / limits

Upstream primary sources reread on 2026-12-01: https://raw.githubusercontent.com/softprops/action-gh-release/v2/action.yml and https://raw.githubusercontent.com/softprops/action-gh-release/v2/src/github.ts . No hosted action or real upload/rerun will be executed. The existing external action may clean empty duplicate draft releases during draft canonicalization; that is not pruning published stable releases/tags/assets. No repository settings/immutability changes or external backup guarantee is implied. Local-only changes do not alter the currently remote workflow until a separately authorized push.
