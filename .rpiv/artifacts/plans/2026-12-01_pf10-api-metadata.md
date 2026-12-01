# PF-10 — API minimum and metadata

Baseline: `main`, `08da68275e4b389060bfca0d1076b4b6b076030a`, clean. Scope: only PF-10 of [UX plan](2026-11-30_protocol-former-ux-community-readiness.md); preserve [PF-09 contracts](../handoffs/2026-12-01_ux-community-readiness-pf09.md). No PF-11 implementation, publication, installation, real vault access, backend/web/production/system changes, retention changes or automatic version bump.

## Decision

On 2026-12-01 Роман explicitly selected **Obsidian 1.7.2 as the source/API-based minimum; runtime verification remains open**. This is based on the full-source inventory, not latest stable. Folder selection and trash handling need 1.6.6; deferred loading / awaitable reveal semantics need 1.7.2. Retain `id: radiprotocol`, desktop-only, command/view IDs, `.rp.json` and `.radiprotocol/`.

## Implementation sequence

1. Record public host API families, version-boundaries, historical official declarations and nonpublic dependencies/fallback limitations. Verify disputed facts (`TextFileView.save` is public; `revealLeaf` existed before its 1.7.2 Promise contract).
2. RED tests for metadata, strict publication validation, source-only transition, and actual version-bump execution in a scratch fixture. No `npm version` or version lifecycle in this checkout.
3. Set only current manifest minimum to 1.7.2; confirmed author/profile `shulgarv`, remove empty fundingUrl (donation UI remains). Keep package/manifest version 3.7.2 and ALL historical versions.json entries unchanged.
4. Add an offline metadata validator. Source checks permit only the explicit pending 3.7.2 / old 1.5.7 / source 1.7.2 transition. A distinct strict metadata gate rejects it for publication. Wire that strict gate before existing release checks in the tag workflow, without changing triggers, assets or retention. Local `check:release` remains an automated source gate, NOT release authorization/readiness.
5. Harden version-bump: read/validate both documents before writing, reject absent/malformed target and historical remapping; preserve prereleases/idempotency and carry new minimum to a future version. Preserve existing npm lifecycle staging semantics.
6. Update EN/RU README with source compatibility, historical-release distinction, safe verification commands and strict gate. Focused safe tests → full safe check:release → independent review → validation/handoff/local commits.

## Verification boundaries

Status: API/metadata implementation committed locally as `2c42fdc98b317f62c7ff1c72a5877d0e9be3a6a2`; source automated gates pass, runtime acceptance remains OPEN. Independent review remediation added a frozen baseline protecting all 150 pre-PF10 history entries and corrected the scanner count to 92 TS files (excluding two imported JSON locales). See [validation](../validation/2026-12-01_api-minimum-metadata-pf10.md) and [handoff](../handoffs/2026-12-01_ux-community-readiness-pf10.md).

Every build/test: `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. No `.env` reads. Metadata/CLI/version-bump tests use only synthetic scratch fixtures; no network in gates. Strict release gate is EXPECTED to fail in this intentionally unversioned source state; verify both that failure and its success on a synthetic future release. Full source checks must pass. Real minimum/current Obsidian, keyboard/focus/SuggestModal ordering/screen-reader/multi-editor/sync acceptance remains open and requires separate scoped runtime authorization. No catalogue-ready claim.
