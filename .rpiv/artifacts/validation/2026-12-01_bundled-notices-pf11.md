# PF-11 — bundled third-party notices: validation

Date: 2026-12-01 MSK. Repository `/home/hermes/projects/protocol-former`, branch `main`.
Baseline `cfd2d08076c5a7ef3d597688e4810e7bf314f2a7`, clean. Implementation commit **`e7d1c177ffd6fc6b9a3307724317b139a7420849`** (`fix(build): preserve bundled third-party license notices`).

[Scoped plan](../plans/2026-12-01_pf11-bundled-notices.md); [original UX plan](../plans/2026-11-30_protocol-former-ux-community-readiness.md); [PF-10 handoff](../handoffs/2026-12-01_ux-community-readiness-pf10.md).

## Result / scope

PF-11 **source/automated PASS**. Full original notices now ship inside the actual main.js; a matching readable [THIRD-PARTY-NOTICES.md](../../../THIRD-PARTY-NOTICES.md) is committed. This verifies explicit notice preservation, not legal/catalogue approval or native Obsidian behavior.

Only local code/docs/tests/commits. No push, tag, release, install, catalogue submission, real-vault access, production transport, dependency update, backend/web/retention/system/Hermes change. Every build/test was run with `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. Copy ordering's opt-in branch was simulated with module-bound fakes; no `.env` or real configured path was loaded.

## Actual input inventory / primary evidence

The **real build configuration's metafile** (ignored `.bundle-notices.json`) confirms positive output contributions:

- lodash **4.18.1** — **240** contributing input files, **42609** bytes; full package LICENSE includes OpenJS and Underscore/Jeremy Ashkenas/DocumentCloud/Investigative Reporters & Editors attribution and its remaining terms.
- graphlib **2.1.8** — **20** inputs, **13507** bytes. Both root MIT LICENSE **and additional BSD-3-Clause header from bundled index.js** are preserved. Package metadata alone does not reveal the latter.
- dagre **0.8.5** — **30** inputs, **30110** bytes; original MIT LICENSE.
- async-mutex **0.5.0** — **1** input (`index.mjs`), **3261** bytes; original MIT LICENSE.
- Microsoft TypeScript `__awaiter` helper is already embedded in async-mutex/index.mjs and matches installed tslib's helper implementation. Include tslib **2.4.0** original **0BSD** LICENSE.txt; **not** counted as a separate esbuild input.
- Host Obsidian/CodeMirror imports remain external; dev tooling is not included in the notices inventory.

An independent read-only audit scanned actual contributing inputs and identified the extra graphlib BSD header; parent verified `node_modules/graphlib/index.js:1–29` and included all terms. No other concrete attribution omission was found in that scope.

## Implementation

- Reviewed `scripts/third-party-notices.json`: explicit roots/versions/package license declarations, original notice source paths and SHA-256 values; graphlib header pinned by its source file hash.
- Shared generator/checker preserves original terms; only CRLF, end whitespace, and header comment syntax/decoration normalized. Unsupported comment terminators fail rather than rewrite terms.
- A deterministic esbuild banner includes the complete same readable notices, in production/minified and development/watch outputs. Standard installed assets remain main.js/styles.css/manifest.json; no fourth installed file or workflow edit required.
- Every successful build validates actual positive-byte package roots, fresh installed versions/license texts and readable copy **before** CSS/dev-copy post-build work. Nested/scoped roots are distinct and require review. Startup-cached notices cannot approve changed watch dependencies or banners.
- Ignored local report ties the real metafile to exact main.js SHA-256. `npm run check:notices` is read-only and rejects missing/altered notices, missing/stale report, wrong hash and unreviewed inputs. It is included in existing `check:release`.
- The report is local accidental-drift evidence, not an adversarial signature or proof that arbitrary source edits after a build have been rebuilt. `check:release` builds first. A failed onEnd may leave local esbuild output on disk; build exits failure, no new report/copy approval is issued.
- `npm run notices:generate` regenerates only readable documentation from already reviewed package sources. Dependency or license-source changes require explicit review/update of the inventory, not blind regeneration. No dependency/lockfile update in this stage.

## RED → GREEN / independent review

1. Baseline safe build passed; build-safety + metadata baseline **2 suites / 47 PASS**.
2. New real-production-build test in a disposable scratch fixture **FAILED** on missing Chris Pettitt notice before implementation (exit 1). Generated output was not hand-edited.
3. Focused integration tests now cover actual minified and real bounded watch builds, JS parseability, byte-for-byte regeneration/rebuild, removed/partial notices, changed body, missing files/report, stale readable copy, unknown/nested/scoped/missing/unsafe inputs, version/package-license/lock/source/header drift, actual unknown-package build rejection and cached-watch revalidation. Fixtures physically copy runtime packages, avoiding mutation through node_modules symlinks.
4. Independent implementation review reproduced startup-cached version-drift acceptance. Fixed by fresh loading in every onEnd, fresh inventory/banner checks and explicit banner-change restart. Added regression tests for cached version/license-text/banner changes and unchanged report on rejection.
5. Final independent remediation review: **2 suites / 32 PASS**, no remaining concrete blocker within its bounded scope. Parent source was not modified by reviewers.
6. Initial full gate exposed one new knip advisory (unnecessary exported internal helper). Removed that export; final knip and full gate clean.

## Final executed checks

- Safe **`npm run check:release`: exit 0**. Final suite start **18:14:20 MSK**:
  - **1955 passed / 2 opt-in skipped** tests; **113 passed / 1 skipped** suites.
  - Build/tsc, ESLint, Stylelint, planning, consistency, agent guidance, knip, CSS and i18n all pass.
  - **539** matching EN/RU keys; **11** commands documented in both READMEs.
  - New **check:notices** validates the on-disk bundle and exact report.
  - Full log at validation time: `/home/hermes/.hermes/cache/scratch/protocol-former-pf11-check-release-final.log` (ephemeral; this committed summary is durable).
- Parent final focused safe command: `vitest run src/__tests__/third-party-notices.test.ts src/__tests__/build-safety.test.ts src/__tests__/plugin-metadata.test.ts --reporter=dot`: **3 suites / 75 PASS**, exit 0, start **18:15:24 MSK**.
- `npm run knip`: exit 0; `node --check main.js` and new build/check MJS files: exit 0.
- Source metadata CLI: **exit 0**. Strict metadata CLI: **expected exit 1** because unchanged published 3.7.2 maps to 1.5.7 while current source minimum is 1.7.2. This must not be bypassed by rewriting history or inventing a version bump.
- `git diff --check`: exit 0.
- Byte comparison against baseline confirms **package-lock.json, manifest.json, versions.json, frozen history snapshot and release.yml unchanged**. All **150** historical mappings remain intact; version **3.7.2**, source minimum **1.7.2**.

Final generated main.js: **623997 bytes**, SHA-256 **`b7794a9e10666a8eb681474504fa761d7129ef7df36c87d6511bb3062e4072d2`**. Repeated real production builds matched byte-for-byte, as did readable notices and local report. Existing non-failing Vite warning about future native config-loader behavior remains; no config migration attempted.

## Limits / next stage

- PF-12 local readiness/checklist and retention decision still ahead; no workflow trigger or policy change.
- PF-13 actual native acceptance remains OPEN: minimum/current Obsidian, keyboard/focus/SuggestModal ordering, screen reader, themes/narrow UI, multi-editor/sync, native closure paths. Automated/mocked behavior is not native verification.
- Preserve all PF01–PF10 contracts, especially bound-note output safety, unsent/dirty close protection, frozen Library identity, no clinical autosave, no real-vault/API patient data.
- Source unchanged after final full gate; this validation/handoff is a docs-only checkpoint, not a new runtime test.
