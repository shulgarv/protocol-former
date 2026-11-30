# PF-08 — Node editor accessibility: validation

Date: 2026-11-30, MSK. Repository `/home/hermes/projects/protocol-former`, `main`.
Baseline: `963f1d2098001b65db5fa94c18af0fd019168043`, clean.
Code commit: `81833e89c9c670cae12dbcfb8e52e46869c011df`.

## Implemented contract

- Retain the existing node-editor overlay, fullscreen/theme background and pointer-origin guarded backdrop. Installed public `obsidian.d.ts:4332–4387` exposes Modal `close/onClose`, not cancellable close requests or a pointer-origin backdrop contract; no automatic modal-framework migration.
- Keep the uniquely titled parent/confirmation dialogs and safe ordinary initial Close focus. Associate standalone input/textarea/select labels with unique IDs, preserving wrapping checkbox labels. The snippet target is a named group rather than an unassociated label; its heading explicitly shares the previous label typography/spacing.
- Name the nested snippet picker as a modal dialog. Local Tab/Shift+Tab containment respects `defaultPrevented` from picker search/list navigation, and excludes disabled, negative-tabindex and explicitly hidden/inert controls. Nested picker and confirmation Escape retain priority over the parent.
- Picker gets synchronous safe Close focus; its delayed search focus and new-node first-field selection do not override newer focus or disposed ownership. Detached picker key handlers are inert.
- Close returns focus to the edited node by ID, with viewport fallback. Save/Delete defer restoration until the document refresh settles, resolving replacement DOM late instead of focusing a detached node. Original lease, closed owner and competing user/dialog focus guard restoration.
- PF-03 raw snapshots, Save/Discard/Cancel, persistence errors, edits during Save, forced disposal and readonly mutation guards remain intact. No clinical autosave, schema/ID/version/minimum change or new dependency.

## Executed verification

All build/test invocations used `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. No `.env`, real vault, production submission, backend/web sibling or installed-plugin operations.

- Fresh baseline: keyboard, backdrop-guard, document-owner, save-node-geometry, deletion — **5 suites / 127 PASS**, exit 0.
- Initial delegated RED: keyboard — **2 failed / 88 passed**, missing label associations and overriding child-handled Tab. Delegated focused GREEN: **5 suites / 140 PASS**; TypeScript/scoped ESLint passed (child report).
- Parent review caught a visual-contract omission: replacing the snippet label with a group heading bypassed the existing label-only CSS. Added heading-class assertion RED (**1 failed / 100 filtered skipped**, exit 1), then shared the exact existing typography rule with the new class. This is structural/CSS evidence, not rendered visual acceptance.
- Final parent-executed focused command includes all five editor suites plus `snippet-tree-picker.test.ts`: **6 suites / 200 PASS**, exit 0; start **19:00:32 MSK**. The picker suite exercises the actual picker separately, not real editor/picker DOM composition.
- Initial safe full gate passed; repeated after the final CSS/test correction. Final **`npm run check:release` exit 0**, test start **19:01:10 MSK**, **1845 passed / 2 opt-in skipped**, **108 passed suites / 1 skipped**. Build/TypeScript, ESLint/Stylelint, planning, consistency, agent docs, knip, CSS and i18n passed, **526 EN/RU keys**. No code changes after this final gate.
- Initial independent read-only review found no actionable regressions; it identified headless integration gaps recorded below. Final independent review of all three changed files, including heading CSS correction, found no actionable regressions. `git diff --check` and staged diff checks passed. Code committed locally; docs follow separately.
- Existing Vite future native-config-loader warning remains non-blocking.

## Limits / acceptance still open

Focus-spy assertions and manually supplied selectors are not native browser focus, computed visibility or event bubbling. New picker test uses a mocked picker, and restoration tests stub refresh. Actual search→tree→dialog Tab/Shift+Tab composition, real renderShell replacement with browser activeElement behavior, screen-reader names/announcements, themes/narrow viewport and current/minimum Obsidian remain unverified. No synthetic Obsidian install/run was authorized. Existing PF-01—PF-07 runtime, multi-editor/sync limits remain open; catalog readiness is not claimed.

Only local changes/commits. No push/tag/release/install/catalog, production/backend/web, retention or system/Hermes configuration changes. Version `3.7.2`, minimum `1.5.7`, identifiers and original UX plan unchanged. PF-05 empty receipt URL/downgrade caveat and all earlier invariants remain as recorded in the PF-07 handoff.
