---
date: 2026-12-01
author: Hermes
branch: main
repository: protocol-former
topic: "PF-09 first result / useful empty states"
status: automated-pass-runtime-acceptance-open
---

# PF-09 — bounded implementation scope

Continuation of the original [UX plan](2026-11-30_protocol-former-ux-community-readiness.md), PF-09 only. Baseline `3961e91e90ef088d5c1653aef4e5bacfdfa16f69`, main clean. Current user explicitly requested starting the next stage; prior local-only restrictions remain.

## Contract

- Normal Run with a Markdown target and protocols retains the direct picker.
- Missing target: choose/open existing Markdown or explicitly create/open a marked synthetic note.
- Missing configured folder: settings route plus manual instructions and explicit retry, reusing existing PF-07 settings UI rather than duplicating persistence.
- Empty folder: explicit demo, existing editor create flow, settings/retry, optional Library action. No automatic files or network.
- Demo is discoverable via an additional command and menu action even when protocols exist. Its consent dialog explains synthetic content; no mandatory onboarding.
- Fixed demo filenames, create-only `Vault.create`, ID/marker-based reuse, no overwrite of edited or unrelated files. Concurrent requests serialized per vault/path. No settings/autosave/recovery storage of note/runner text.
- Original target object and configured root checked around awaited demo creation; no fallback to another active note.
- Guidance owned by plugin, invalidated on replacement/unload; child selection and note-open work hold the action lock until completion. Editor context lookup receives the guidance lifetime guard.
- Short EN/RU README route and locale parity; screenshots not invented.

## Implementation / tests

- `src/main.ts`: launch composition and lifetime ownership.
- `src/views/protocol-start-modal.ts`: small standard Modal + Markdown SuggestModal, inline retry/error, serialized actions and child lifetime.
- `src/protocol/demo-protocol.ts`: synthetic document factory and create-only boundary.
- `src/utils/demo-note.ts`: explicit marked-note creation/reuse.
- `src/views/plugin-menu-view.ts`, `src/i18n/locales/{en,ru}.json`, both READMEs.
- Tests: `demo-protocol.test.ts`, `protocol-start-integration.test.ts`, `views/protocol-start-modal.test.ts`, `views/plugin-menu-view.test.ts`; preserve runner command and presentation suites.

RED → scoped implementation → focused suites → full safe `check:release` → independent review → regression fixes → rerun → local commit/handoff. Initial RED and subsequent race reproductions are recorded in the validation report, not treated as actual Obsidian acceptance.

## Safety / remaining gates

Every build/test uses `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. No dotenv read, real vault, install, push/tag/release/catalog, backend/web/production, retention, version or system/Hermes changes. Version `3.7.2` and declared minimum `1.5.7` unchanged.

Actual Obsidian UI/focus/keyboard/SuggestModal close-order acceptance remains open. `App.setting` is a capability-checked nonpublic convenience; visible manual Settings navigation is the fallback. Minimum/current Obsidian runtime matrix belongs to PF-10/PF-13. No claim of catalogue readiness.
