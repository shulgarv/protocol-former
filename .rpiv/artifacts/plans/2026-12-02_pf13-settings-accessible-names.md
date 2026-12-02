# PF-13 — accessible Settings control names

Date: 2026-12-02. Baseline `e7799f0fb8f08c2ada3532a00a5b13aaf8e09b3b`, clean main at entry. Owner requested the next handoff item: five unnamed Settings checkboxes and two unnamed comboboxes.

## Scope

Add only accessible names matching existing localized visible Setting names. Preserve defaults, options, callbacks, persistence, keyboard roles and visual UI. No new translations or tooltip UI needed. Use documented public `ToggleComponent.toggleEl` / `DropdownComponent.selectEl` and standard DOM `aria-label`; installed types mark both element properties public since0.9.7. This does not certify exact minimum1.7.2 runtime.

No push/tag/bump/release/catalogue, real-vault install/access, production Library transport, backend/web, system/Hermes/other-profile changes. Ordinary tests/build use `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. Native verification uses only a separate authorized synthetic vault/profile and pinned official Obsidian1.15.1.

## Implementation / verification

1. Baseline focused settings suite, add mocks exposing actual control element attributes and real dropdown callback dispatch; add EN/RU names and language-rerender regressions, confirm RED on old production source.
2. Add explicit aria-labels at the seven control creation sites, reusing their existing i18n keys. Focused GREEN, typecheck/build/lint.
3. Native before/after AX readback in both Settings modes and both languages, actual dropdown language change, native keyboard toggle/combobox behavior and persisted synthetic settings readback. Verify host focus and installed bytes. AX is not an actual screen-reader result.
4. Independent bounded review, full safe check:release, diff/scope checks, local commit/evidence/handoff; graceful synthetic host shutdown and free socket verification. Preserve remaining PF-13 gaps and approved retention.
