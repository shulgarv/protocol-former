---
date: 2026-11-30T18:04:00+03:00
author: Hermes
branch: main
repository: protocol-former
topic: "UX readiness PF-06: safe protocol picker"
status: implemented-with-runtime-acceptance-open
verdict: automated-pass-runtime-unverified
---

# PF-06 — поиск без случайного создания

## Область

По запросу Романа выполнен следующий этап исходного [UX-плана](../plans/2026-11-30_protocol-former-ux-community-readiness.md), PF-06. Прочитаны [handoff PF-05](../handoffs/2026-11-30_ux-community-readiness-pf05.md), relevant guidance, picker и все четыре call sites в `main.ts`.

Baseline: `/home/hermes/projects/protocol-former`, `main`, `0af077881bf8cc0fe3767b40ae5ed28bb324d147`, чистое дерево. Код: **`ebe178519bcfd783e1e104f5d3baa17854fc05b5`**, `fix(picker): prefer existing protocols over creation`, только локально. После него — docs-only checkpoint, последний HEAD смотреть live.

## Изменения

Production diff — только две строки в `src/views/protocol-picker-modal.ts`:

- Editor picker: явный `create` теперь идёт **после** всех найденных existing matches. Частичный запрос передаёт существующий протокол при выборе первого/default элемента; создание доступно отдельным последним пунктом. No matches → create остаётся первым/единственным; пустой/whitespace query не предлагает создание пустого имени; exact match по-прежнему подавляет duplicate create.
- Shared launch picker: `file.path` добавлен как `small` второй строкой после имени, как уже было в editor picker. Это vault-relative path без абсолютного local path. Путь показан также StartFromNode и Export — они используют тот же shared picker.

Name-only case-insensitive substring matching, исходный порядок файлов, trimming editor query и отсутствие trimming в launch picker не менялись. MRU/favorites, path-search, новые sorting rules, CSS и locale keys не добавлены. Путь — user data, не переводится; существующие create labels/hints проверены в EN/RU.

Library badge и исходный TFile передаются как прежде, library context не мутируется. Downstream path-based readonly guards editor не менялись. Новые тесты проверяют badge/identity, но не объявляют отдельное полное доказательство всех readonly mutation surfaces.

## Тесты и review

Новый `src/__tests__/views/protocol-picker-modal.test.ts` исполняет реальные picker classes с маленьким DOM double:

- Partial query, регистр/trim, existing ordering и explicit create последним.
- Exact/empty/whitespace/no matches/empty corpus/query changes.
- Выбор callback сохраняет TFile identity; create вызывается только при выборе create.
- Одинаковые имена различаются вторичными путями; launch search остаётся name-only.
- Managed badge/identity/context и отсутствие badge у local protocol.
- EN/RU labels/hints создания.

Первый запуск до code edits: **6 failed / 13 passed**, exit 1 — partial default selection вызывал create, secondary paths отсутствовали. После точечного исправления: **19/19 PASS**. Baseline runner-command suite — **7 PASS**. Первоначально в baseline command также был указан отсутствующий `library-readonly-integration.test.ts`; runner не исполнил несуществующий файл, и readonly baseline им не доказан.

Final focused: picker + runner-commands + library-export-modal — **3 suites / 38 PASS**, exit 0. Последние два suites содержат structural wiring tripwires, не runtime UI proof.

Independent read-only review финального diff материальных дефектов не нашло и отдельно выполнило новый suite: **19/19 PASS**, exit 0. Reviewer не изменял файлы/не запускал build.

## Полный gate

Все builds/tests:

```bash
OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH= npm run check:release
```

Exit **0**; full test run **18:02:41 MSK**:

- **1803 passed / 2 opt-in skipped**, 107 suites passed / 1 skipped.
- TypeScript + production esbuild, ESLint/Stylelint PASS.
- Planning/consistency/agent-docs/knip/CSS/i18n PASS; EN/RU **518 keys**.
- `git diff --check` и staged diff check exit 0.
- Vite future configLoader/CommonJS warning неошибочный, pre-existing.

Session log: `/home/hermes/.hermes/cache/scratch/pf06-check-release.log` — временный scratch, не долговечный источник. Код после full gate не менялся; последующие изменения — docs-only.

## Ограничения и следующий этап

`SuggestModal` владеет настоящими key events/default selection/focus. Тесты вызывают `getSuggestions()` и `onChooseSuggestion(first)` и доказывают порядок/dispatch на этой границе, **не** реальные Enter/Arrow/Escape в Obsidian. Настоящий synthetic runtime smoke, узкое окно/темы и screen reader не проверялись; установка не разрешена.

Все прежние ограничения сохранены: no push/tag/release/install/catalog/real vault/backend-web/production/retention/config changes. Версия `3.7.2`, minimum `1.5.7`, IDs/schema/roots неизменны. Clinical drafts/answers не сохраняются. PF-01—PF-05 не изменялись; PF-08 foundation only. Готовность к каталогу не заявляется.

Следующий этап — **PF-07**, применение путей хранения как завершённого действия вместо onChange каждого символа. [Handoff PF-06](../handoffs/2026-11-30_ux-community-readiness-pf06.md).
