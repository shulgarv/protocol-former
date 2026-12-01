# PF-10 validation — API minimum / metadata

Date: 2026-12-01 MSK. Branch `main`. Baseline `08da68275e4b389060bfca0d1076b4b6b076030a`, clean. Implementation commit **`2c42fdc98b317f62c7ff1c72a5877d0e9be3a6a2`**. [Scoped plan](../plans/2026-12-01_pf10-api-metadata.md), [API inventory](../research/2026-12-01_pf10-host-api-inventory.md), [original plan](../plans/2026-11-30_protocol-former-ux-community-readiness.md).

## Decision and implementation

Роман explicitly selected **API-based Obsidian minimum 1.7.2; runtime verification stays OPEN** in the clarification form. This is not a latest-stable bump. Source manifest minimum changed from 1.5.7 to 1.7.2; author/profile changed to publicly confirmed `shulgarv`; empty fundingUrl omitted. Existing donation UI untouched. ID `radiprotocol`, desktop-only, description, version **3.7.2**, all command/view IDs, `.rp.json` and `.radiprotocol/` unchanged. No production runtime TypeScript changes.

- Whole production-source static inventory: **92 TypeScript files, 148 compiler-resolved API members**, plus review of imports/casts/DOM. Primary historical declarations and official documentation distinguish API existence and changed semantics. Nonpublic menu/settings/tab-header dependencies remain explicitly documented; public `TextFileView.save` is not misclassified as private.
- `versions.json` and package-lock.json unchanged. **All 150 historical mappings byte-identical** to baseline. `scripts/published-version-history.json` is that exact frozen baseline.
- `scripts/plugin-metadata.mjs` validates manifest, version surfaces, minimum floor and history. Source gate permits only current 3.7.2 / source minimum 1.7.2 / historical minimum 1.5.7 transition. Strict publication metadata has no transition exception. Both gates and bump script reject changed/removed baseline entries.
- `version-bump.mjs` reads and validates target plus both documents before either write; refuses missing/malformed version, historical remapping or malformed inputs. Prerelease, new-version minimum propagation and same-value idempotency exercised using the actual CLI in disposable scratch fixtures. Not a claim of transactional crash recovery across the two filesystem writes.
- `check:consistency` uses source validation. Added read-only `check:metadata` and `check:metadata:release`. Tag workflow adds only the strict metadata step before existing release checks; triggers/assets/retention unchanged. It was NOT triggered.
- EN/RU README describe API-only compatibility, old-release history, safe source checks, strict publication gate and unresolved retention. No fake screenshot or runtime claim.

## Executed verification

Every build/test had `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. No `.env` read, no opt-in real-protocol path, no real vault, no production transport.

1. Initial RED metadata suite: **34 failed / 4 passed**, exit 1. Failures covered the missing gate and unsafe original bump invocation/remapping/prevalidation.
2. Initial GREEN focused metadata + build-safety: **2 suites / 42 PASS**, exit 0.
3. Independent review identified that only the latest historical entry was protected; new tests reproduced it: **3 FAIL**, exit 1. Added full frozen-history validation. Review also caught file-count inflation from two imported JSON locales; corrected to 92 TS files without changing the 148 API entries.
4. Final parent focused metadata + build-safety: **2 suites / 47 PASS**, exit 0 (14:31:18 MSK).
5. Final independent remediation review: **43/43 metadata tests PASS**, no remaining concrete blocking defect within scope. Future sequential scratch CLI bumps preserve earlier appended entries. Runtime/native acceptance remains outside that review.
6. Parent exhaustive validation: every one of 150 baseline mappings changed/deleted, in source and synthetic strict future-release mode: **600 assertions PASS**, exit 0. This exercises the actual shared validator, not host runtime.
7. **Final parent safe `npm run check:release`: exit 0**, tests started **14:33:50 MSK**:
   - **1927 passed / 2 opt-in skipped**;
   - **112 passed suites / 1 skipped**;
   - TypeScript/build, ESLint/Stylelint, planning, consistency, agent-docs, CSS and i18n all pass;
   - knip reports no unused exports/files/dependencies;
   - en/ru 539 keys, all 11 commands documented in both READMEs.
8. Parent direct `npm run knip`: exit 0 after removing two unnecessary newly introduced exports. Earlier intermediate advisory is not a final remaining warning. Existing Vitest/Vite config-loader future-compatibility warning remains incidental.
9. Actual source `check:metadata`: exit 0. Actual **`check:metadata:release`: expected exit 1**: `versions.json[3.7.2] must equal manifest minAppVersion 1.7.2; source-only transition is not publishable`. Synthetic future version after actual scratch bump passes strict gate. Do not repair current failure by falsifying historical metadata or creating an unauthorized version.
10. `git diff --check` / staged diff checks: exit 0. Citation ledger verification: citations OK. Baseline history equality verified byte-for-byte; no source changes after final full gate.

## Exact limitations

- **Historical 1.7.2 declaration typecheck NOT completed:** direct `tsc --project <scratch config>` was blocked by the lifecycle guard because `_tsc.js` exceeds its 1 MiB scan cap. No bypass/configuration modification attempted. The successful normal repository build uses installed 1.12.3 types; it is NOT equivalent to that historical typecheck.
- **No real Obsidian run/installation**, neither minimum 1.7.2 nor current stable. Official release feed returned stable 1.15.1 during inventory; re-query when performing runtime matrix. The npm type package version is not a runtime-stable claim.
- PF-01—PF-09 native insertion/focus/sync/SuggestModal ordering/keyboard/themes/narrow window/screen-reader acceptance remains OPEN. No mock/CLI tests are presented as host acceptance.
- PF-11 notices and PF-12 publication readiness not implemented here. Existing retention deletion unresolved and unchanged. Not catalogue-ready.
- Frozen automatic protection covers pre-PF10 history; future appended entries are preserved by the bump and must be incorporated into an approved published baseline in future release-maintenance scope when needed.

## Side effects

Only scoped local source-metadata/tooling/tests/docs changes and local commits. No push, tag, release, install, catalogue submission, real vault access, backend/web/production/retention or system/Hermes configuration changes. Generated assets built only in the checkout with no-copy mode. Reusable compatibility/version-history workflow lessons recorded in the existing plugin skill; no other profile touched.
