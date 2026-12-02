---
date: 2026-12-01
author: Hermes
branch: main
repository: protocol-former
topic: "PF-09 validation"
status: automated-pass-runtime-acceptance-open
---

# PF-09 — first-run guidance and opt-in offline demo

Code commit: `a5075d2caf2033f1383b00bcb882d7ab3e3233ac`. Baseline: `3961e91e90ef088d5c1653aef4e5bacfdfa16f69`. [Scope](../plans/2026-12-01_pf09-first-result.md).

## Implemented

- Normal configured Run still opens the protocol picker directly, with original bound note.
- Standard guidance Modal distinguishes missing Markdown target, disabled folder, empty protocol folder, and explicit demo invocation. Existing Markdown picker and explicit marked demo-note creation; settings + manual navigation fallback; create via existing editor flow; optional Library action.
- Additional `try-demo-protocol` command and localized menu action make demo available without an empty vault. New command retains static English naming like existing commands; modal/menu copy localized.
- Synthetic EN/RU graph: start → question → answer, valid parser/graph contracts, no clinical recommendations/snippets/network dependency.
- Fixed demo paths and document ID/note marker. Create-only public `Vault.create`; per-vault/path serialization; edited recognized demo reused, unrelated/malformed file/folder collisions fail without replacement. Protocol helper rejects traversal, unsafe URI/OS paths, configDir and internal bookkeeping roots.
- Target identity and root rechecked after awaited demo creation; another active note is not substituted.
- Guidance pointer owned by plugin, closes on replacement/unload, clears by identity. Chosen-note action owns its busy state through picker result and async note open. Editor lookup checks caller liveness before publishing/opening a picker.
- README short first-result route, commands and EN/RU parity. No screenshots fabricated.

## Actual verification

All build/test commands used `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`.

- Delegated initial baseline: runner commands + plugin menu, 2 suites / 13 PASS. Delegated initial UI RED: missing new module, then focused implementation tests. This is agent-reported supporting evidence, not the final parent gate.
- Parent initial helper RED: missing `demo-protocol` module, exit 1. First pipeline run also exposed a test expectation using `accumulatedText` instead of the real complete-state `finalText`; corrected the test, not the runner contract.
- Parent first integration expansion RED: 3 failed / 6 passed — parent stayed over Library, root change during demo creation still launched, chosen target was not opened. All fixed.
- Independent first review: guidance survived unload; chosen-note continuation released the action lock early. Parent reproduced both: 2 failed / 14 passed in the two relevant suites, then implemented ownership + awaited result fixes.
- Independent second review: stale editor picker could open after close/unload during Library-context lookup. Parent reproduced both cases: 2 failed / 11 passed. Optional `canOpen` checked at entry and immediately after await; guidance passes its live predicate. Normal editor flow stays default-allowed.
- Final parent focused at 13:43:41 MSK: **6 suites / 62 PASS**, exit 0. Suites: demo-protocol, protocol-start-integration, views/protocol-start-modal, views/plugin-menu-view, runner-commands, views/runner-presentation-routing.
- Final independent remediation review: **2 suites / 19 PASS**, exit 0, no defect in the corrected boundary. Successful later editor-picker callbacks remain independent of dismissed guidance, verified by source inspection.
- Parent final safe **`npm run check:release` exit 0**, test start **13:44:52 MSK**: **1884 passed / 2 opt-in skipped**, **111 passed suites / 1 skipped**. Build/TypeScript/lint/planning/consistency/agent-docs/CSS/i18n all pass; **539 EN/RU keys**, all **11 commands** documented in both READMEs.
- Final knip integration: no unused exports/files/dependencies. Earlier advisory was an inline type-import false-positive; switched to an explicit type import, then reran the entire gate. Earlier static-command extraction failure was fixed by matching existing static command naming and documenting the new command.
- Only remaining tool warning in the final gate: existing Vite native config-loader future-compatibility warning.
- `git diff --check` / staged diff checks clean. Code committed locally; no source changes after final gate.

## Evidence boundaries / open acceptance

**2026-12-02 follow-up:** the [bounded native onboarding validation](2026-12-02_pf13-onboarding-native.md) verifies the missing current-host PF-09 transitions, including native child selection order and offline output, on Obsidian 1.15.1. The remainder below describes the original automated-only checkpoint; exact-minimum and overall PF-13 limits remain open.

The tests use in-memory vault and DOM doubles. Demo document → actual parser → actual runner → actual RunnerOutput → synthetic bound-note map is exercised; this is not actual Obsidian insertion or disk/sync validation.

Actual Obsidian keyboard/render/focus/native close behavior, child SuggestModal close-before-selection ordering, screen reader, themes/narrow viewport, first-run disk-vault UX and minimum/current version matrix remain open. Picker tests impose synchronous host close/selection plus microtasks; they do not prove host ordering. The `App.setting` shortcut is a capability-checked nonpublic convenience with visible manual Settings instructions as fallback.

All prior PF-01—PF-08 runtime limits remain open. This report does not declare catalogue readiness.

## No external/installation changes

Version `3.7.2`, declared minimum `1.5.7`, plugin id/schema/command compatibility unchanged. No push/tag/release/install/catalog submission; no actual vault, production/Library transport, backend/web, retention, system/Hermes/other-profile changes. Build copy and opt-in real-protocol repro disabled. No clinical text persistence introduced.
