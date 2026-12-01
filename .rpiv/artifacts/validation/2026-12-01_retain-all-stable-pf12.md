# PF-12 follow-up — retain-all-stable validation

Date: 2026-12-01 MSK. Repo `/home/hermes/projects/protocol-former`, `main`.
Baseline `7563f256e4b4365e965d01aa1eab19123081b6e6`, clean. Implementation **`4611e328cf7578ea7f8832cd5249701dfa656f79`** (`fix(release): retain all stable releases tags and assets`).

[Scoped plan](../plans/2026-12-01_pf12-retain-all-stable.md); [earlier PF-12 validation](2026-12-01_release-readiness-pf12.md) remains historical and is superseded on retention only.

## Authorization / result

Роман explicitly approved preservation of all stable releases, tags and assets without deletion, then requested session close. **Implemented/tested locally; not pushed or executed on GitHub.** No release, tag, bump, install, catalogue/account action, external deletion/restoration, real-vault access, production transport, backend/web/dependency/system/Hermes-configuration change. No PF-13 native execution. Every build/test/commit uses `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`; `.env` not read. No clinical persistence introduced.

## Changes

- Entire keep-three prune block removed, including `gh release delete --cleanup-tag` and fallback remote ref deletion. No replacement cleanup step introduced.
- `overwrite_files: false` explicitly protects existing assets from publisher deletion/reupload on reruns. Standard three assets and existing checks/triggers/permissions unchanged.
- Parent and independent reviewer inspected current primary upstream `softprops/action-gh-release` v2 action.yml and src/github.ts. False skips matching assets and disables destructive race-overwrite retry. This is source verification, not hosted execution. Upstream may clean transient empty duplicate drafts; it does not justify a claim that no draft can ever be deleted.
- Readiness now pins the semantically reviewed safe workflow SHA-256 **`71e4409088baa38d36e61d35b6b16d8152b550ab49938f2dc85a2dfa5e867574`**. Missing/unknown/changed bytes fail BOTH source and strict modes. Existing check:release runs before publisher, thus retention drift fails its source gate. A fingerprint is accidental-drift evidence, not an adversarial security guarantee or a pin of the moving external action ref.
- Current READMEs/checklist/guidance describe the approved policy and local-only status. Earlier dated handoff/audit/proposal preserved as pre-change evidence. Any future deletion, overwrite, retag or historical restoration still requires separate permission.

## Actual tests / checks

- RED: targeted real workflow test failed exit1 because pruning was still present. No external mutation was used to demonstrate it.
- Parent focused readiness+metadata: **2 suites / 93 PASS**, exit0, start **18:56:14 MSK**.
- Independent bounded read-only review: no concrete blocker. Its readiness suite **50 PASS** with safety env and no-cache; real builds remained scratch-only. No edits or hosted workflow execution.
- Parent parsed real workflow with YAML: **7 steps**, publisher overwrite false, exact three assets and no prune step.
- Final safe **check:release exit0**, suite start **18:58:42 MSK**: **2005 PASS / 2 opt-in skipped**, **114 passed / 1 skipped suites**. Build/tsc, lint, planning/consistency/agent-docs, knip, CSS/i18n/notices/readiness passed. **539** matching locale keys, **11** documented commands. Ephemeral full log `/home/hermes/.hermes/cache/scratch/protocol-former-pf12-retain-all-check-release.log`.
- Real checkout `check:readiness` exit0 and prints approved retention verified; `check:publication` expected exit1 with exactly **one** Publication BLOCKED item: current version/minimum mismatch. Strict metadata expected exit1. Retention is no longer unresolved; native acceptance still separately OPEN.
- Tests reject restored pruning/tag deletion, overwrite true and arbitrary comment drift, in both modes and without changing fixture bytes/entry types/symlink targets. Synthetic aligned future metadata can pass technical preflight while native/owner authorization remain separate.
- `node --check scripts/check-release-readiness.mjs`, staged/unstaged `git diff --check`: exit0. Existing non-failing Vite future-loader warning only.

## Protected state / limits

Byte comparison to baseline confirms **package-lock.json, manifest.json, versions.json, frozen historical snapshot unchanged**. Version **3.7.2**, source minimum **1.7.2** and all **150** historical mappings preserved. Runtime production code/bundle unchanged.

- main.js **623997 bytes**, SHA-256 `b7794a9e10666a8eb681474504fa761d7129ef7df36c87d6511bb3062e4072d2`.
- styles.css **96426 bytes**, SHA-256 `274e0dc26b92f74204b36895c0469c729e7c62b5c5bed49a97073671d55cad37`.
- manifest.json **274 bytes**, SHA-256 `1ed10771a98db178a29054633054288437a4b8475a1f05a87188c10adba4d2ac`.

No push means no remote policy activation by this session; no new public availability snapshot is asserted. Earlier GET audit (3 stable releases / 147 missing mappings) remains dated evidence, not a reason to synthesize or restore history. No hosted release/rerun or public-byte test performed. Skipping an existing asset is not byte equality; public readback remains required for future authorized releases. No immutable-repository setting, external-action supply-chain pin, administrator-proof retention or backup guarantee introduced.

Source unchanged after the final full gate. Closing docs checks are not a new runtime test. Native minimum/current host, UI/keyboard/focus/SuggestModal/screen reader/themes/narrow/multi-editor/sync remain OPEN and require separate synthetic-host authorization.
