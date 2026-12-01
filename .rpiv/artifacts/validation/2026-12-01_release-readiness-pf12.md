# PF-12 — local release readiness: validation

Date: 2026-12-01 MSK. Repository `/home/hermes/projects/protocol-former`, `main`.
Baseline `9a41e489d49280d34a465acde4eca03eaed3c044`, clean. Implementation commit **`fa4c1bc0a07ac4779e039d1c825c2ce25e1b1a1b`** (`feat(build): add local release-readiness preflight and checklist`).

[Scoped plan](../plans/2026-12-01_pf12-release-readiness.md), [original UX plan](../plans/2026-11-30_protocol-former-ux-community-readiness.md), [PF-11 handoff](../handoffs/2026-12-01_ux-community-readiness-pf11.md).

## Result

**PF-12 local/source/automated scope PASS. Publication BLOCKED. PF-13 native acceptance OPEN.**

No push, tag, release, install, catalogue/account action, real-vault access, production Library transport, backend/web/retention/dependency/system/Hermes change. Every build/test/commit invocation carried `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. `.env` not read. No clinical persistence introduced; production runtime code under src/ unchanged except new tests.

## Implemented

- `scripts/check-release-readiness.mjs`: offline/read-only source metadata agreement; nonempty regular three assets and SHA-256; actual PF-11 notices/inventory/report verifier; LICENSE/minimum-evidence/checklist and EN/RU disclosure-presence checks. These are bounded checks, not complete natural-language/legal/native acceptance or proof that arbitrary source edits after a build were rebuilt.
- `check:readiness` is integrated **after** existing check:release notices check; success says **NOT publication readiness**, reporting version/retention blockers and native acceptance OPEN.
- Separate `check:publication` adds strict metadata and catalogue stable `x.y.z` rules. It exits 1 on current source minimum/history transition and unresolved retention. The reviewed **unsafe** workflow fingerprint remains blocked; changed/unknown workflow bytes require a policy decision and review, not auto-approval. This is a local preflight, **not a remote trigger interlock**. Release workflow is unchanged and retains destructive pruning after future successful publication.
- Root-level [RELEASE_READINESS.md](../../../RELEASE_READINESS.md) contains publication blockers, full native matrix, recommended retention proposal, separately authorized release and submission checklists. [COMMUNITY_LISTING_DRAFT.md](../../../COMMUNITY_LISTING_DRAFT.md) is unsubmitted EN/RU card text; no manifest description/version edit.
- READMEs disclose optional registry endpoints, package POST/public GitHub PR, GET status, local offline functions and patient-data warning without asserting unknown external-service privacy guarantees. Guidance mirrors new commands; no unrelated consistency-rule rewrite.

## Read-only public history

[Markdown audit/proposal](../research/2026-12-01_pf12-release-history.md), [JSON evidence](../research/2026-12-01_pf12-release-availability.json).

- Public unauthenticated GET window **2026-12-01T15:27:50.159938+00:00 → 15:27:51.431167+00:00**. Complete releases/tags pagination: each endpoint one HTTP200 page, no next Link. Raw batches saved under scratch, summarized durably in JSON.
- Parent independently read raw batches and verified **150/150** ordered mapping rows, exact tags/releases and per-asset metadata. **3** public exact tags/stable releases (`3.7.0`, `3.7.1`, `3.7.2`), each with nonempty uploaded main.js/styles.css/manifest.json. **147** mappings lack public exact tags/releases. No inference about disappearance cause; nothing restored/deleted.
- All historical declarations are 1.5.7; newest declaration-eligible public stable complete mapping **3.7.2**, not runtime certification. API asset metadata does not prove downloadable/valid bytes; no release assets downloaded in this audit.
- Recommendation only: preserve all stable releases/tags/assets, no automatic deletions, append-only historical mappings. **Not implemented or authorized.** Current keep-three workflow risks include truncated listing, mixed channels and tag-deletion fallback.
- Four official Obsidian submission/policy/guideline pages were reread on 2026-12-01. Current route is community.obsidian.md with linked Obsidian/GitHub accounts; stable exact-tag release and default-branch manifest matter. No account flow or ID/name uniqueness check was performed.

## Executed verification

- Baseline focused metadata/build-safety: **2 suites / 49 PASS**, exit 0.
- RED: new real-CLI happy-path test failed exit 1 on missing implementation script. Actual minified scratch fixture build succeeded first; no handcrafted fake production output.
- Final standalone new suite, **18:47:00 MSK**: **46 PASS**, exit 0.
- Final four focused suites (readiness/notices/metadata/build-safety), **18:43:58 MSK**: **121 PASS**, exit 0.
- Final full safe **`npm run check:release` exit 0**, suite start **18:45:40 MSK**: **2001 PASS / 2 opt-in skipped**, **114 passed / 1 skipped suites**. Build/tsc, ESLint, Stylelint, planning/consistency/agent-docs, knip, CSS/i18n/notices and readiness all passed. **539** matching locale keys, **11** commands documented. Log: `/home/hermes/.hermes/cache/scratch/protocol-former-pf12-check-release-final2.log` (ephemeral).
- Direct real checkout commands: `check:readiness` exit **0**, `check:publication` expected exit **1**, `check:metadata:release` expected exit **1**. Gate failure was not silenced through history rewrites/version bumps.
- Independent bounded read-only review: no concrete blocker found; real focused tests and malformed-input scratch probes passed/rejected appropriately. Reviewer noted regular-file-only snapshots; parent strengthened snapshots to include directory entry types and symlink targets and added malformed-input regression cases.
- One intermediate full gate failed on existing blanket README docs/ path prohibition. New checklist/draft moved to repository root and links updated; unrelated consistency script unchanged. Parent verified **22** local Markdown targets.
- One intermediate four-suite focused run timed out at the default 5s on a new filesystem/subprocess fixture under concurrent builds. Added bounded **20s suite-only** headroom; global limits unchanged. Exact focused and final full gates reran successfully; no skipped failure or automatic retry substituted for a pass.
- `node --check scripts/check-release-readiness.mjs`, staged/unstaged `git diff --check`: exit 0. Existing harmless Vite future-loader warning remains.

## Protected state / artifacts

Parent byte comparison to baseline confirms **package-lock.json, manifest.json, versions.json, frozen historical snapshot, release.yml unchanged**. Version **3.7.2**, source minimum **1.7.2**, all **150** historical mappings preserved. No dependencies updated.

- Local main.js: **623997 bytes**, SHA-256 `b7794a9e10666a8eb681474504fa761d7129ef7df36c87d6511bb3062e4072d2` (unchanged PF-11 production bundle).
- Local styles.css: **96426 bytes**, SHA-256 `274e0dc26b92f74204b36895c0469c729e7c62b5c5bed49a97073671d55cad37`.
- Local manifest.json: **274 bytes**, SHA-256 `1ed10771a98db178a29054633054288437a4b8475a1f05a87188c10adba4d2ac`.

Implementation working tree clean after local commit. This validation/handoff is a subsequent docs checkpoint; inspect final HEAD live. No implementation source changed after the final full gate.

## Remaining limits

Native minimum/current Obsidian, keyboard/focus/SuggestModal ordering, screen reader, themes/narrow UI, native closures and multi-editor/external-sync scenarios are untested. No installation permitted by current scope. Retention choice/implementation, a new version, release/public-byte verification, catalogue login/submission/acceptance each remain separate decisions/actions. Do not equate any source gate with permission or catalogue readiness.
