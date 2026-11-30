---
date: 2026-11-30T14:53:14+03:00
author: Hermes
branch: main
repository: protocol-former
topic: "UX readiness PF-03: node editor dirty-close"
status: implemented-with-runtime-acceptance-open
verdict: automated-pass-runtime-unverified
---

# PF-03 — защита изменений формы узла

## Область и исходная точка

Текущая просьба Романа — продолжить UX-план с PF-03, прочитать последний handoff и сохранить ограничения.

- Начальный HEAD `a8b6145d636c4acb4a754bb0902a222d1219226c`, `main`, чистое дерево; совпал с checkpoint PF-01/PF-02.
- Код этого этапа закоммичен только локально: `dc80891557c911fcd9b71083e029ae5cb05e7ee1` (`fix(editor): protect unsaved node drafts on close`).
- Полный исходный [план](../plans/2026-11-30_protocol-former-ux-community-readiness.md) не изменён.
- Версия `3.7.2`, minimum `1.5.7`, plugin/install ID `radiprotocol` не менялись; совместимость minimum этим этапом не доказана.
- Не выполнялись push/tag/release/установка/подача; реальные vaults, backend/web, retention и системная/Hermes-конфигурация не затронуты. Данные синтетические.

## Реализация

Изменены только `protocol-editor-view.ts`, его `protocol-editor-keyboard.test.ts`, локали en/ru и источник `protocol-editor.css`.

- Снимок исходных **raw UI values** охватывает текст, checkbox, select, скрытый и необрезанный start label, выбранные snippet folder/file и порядок chips. Снимок сериализован, не разделяет mutable array с формой. Возврат исходных значений делает форму clean.
- Крестик, Cancel, Escape и guarded backdrop проходят через `requestClose`: при dirty форме доступно «Сохранить / Не сохранять / Отмена». Default focus — Cancel; Escape из подтверждения отменяет только его. Повторные запросы не создают новые подтверждения.
- Unconditional `dispose` отделён от пользовательского запроса и идемпотентен; очищает дочерний picker/chips/confirmation. Локальный `disposed` дополняет document lease, поэтому detached Save не пишет даже после обычного clean close в том же документе.
- Save закрывает форму только после подтверждённого успеха для текущего снимка; rejected/null result сохраняет форму и ввод. Busy guard исключает повторную запись, удаление и обычное закрытие до завершения операции.
- Если во время Save появились новые правки, они остаются видимыми и dirty. Подтверждённое состояние документа/его canvas-проекция обновляются отдельно, без rebuild формы; последующий Discard отбрасывает только поздние изменения, не возвращает canvas к старому состоянию.
- Синхронизация автоматических incoming-edge labels сравнивается с фактическим узлом внутри update, а не с объектом на момент открытия окна. Повторный Save после промежуточного успешного Save обновляет auto-label, но сохраняет custom-label.
- Delete остаётся отдельным явным подтверждением (теперь с Cancel и безопасным фокусом); подтверждённое удаление не вызывает dirty-close. Library readonly guards сохранены.
- Приоритет Escape дочернего snippet picker и pointerdown-origin backdrop guard сохранены. Отложенный возврат фокуса picker/new-node autofocus не перетягивает фокус с нового подтверждения.
- Постоянное хранение drafts и per-keystroke `.rp.json` writes не добавлены.

## Согласование с PF-08

Сохранён существующий custom overlay: публичный тип Obsidian Modal предоставляет `close/onClose`, но не готовый cancellable request-close и pointer-origin backdrop contract. Миграция не требовалась для PF-03; универсальная modal platform не вводилась.

В том же слое добавлены dialog semantics, `aria-labelledby` с уникальным видимым заголовком (без нового tooltip-producing aria-label), безопасный initial focus и локальный Tab/Shift+Tab containment родительского окна/confirmation. Стили вне необходимого confirmation не переделывались; неиспользуемый selector старого inline delete confirm убран.

**Это foundation, а не завершённый PF-08:** связь всех labels↔inputs, полноценное управление фокусом всех дочерних picker и реальная Obsidian/screen-reader/theme/narrow-viewport матрица остаются открыты.

## TDD и review

- Baseline родителя: 4 suites / 95 tests, exit 0.
- Реализатор сначала воспроизвёл 3 failing dirty-close/detached-save tests, затем исправил; отдельным RED воспроизведён поздний picker-focus race.
- Первое независимое read-only review нашло реальный repeated-save defect A → Save B (pending) → type C → Save C: узел C, auto-label B. Также установлено отсутствие обновления проекции после подтверждённого B при Discard позднего C.
- Родитель добавил 3 regression cases (`resave`, `discard`, `custom-label`); до исправления реально упали 2 assertions: `B != C` и `A != B`. После минимального исправления все прошли.
- Повторное независимое read-only review финального diff не обнаружило подтверждённых оставшихся дефектов; отдельно повторило 4 focused suites / 118 tests, exit 0. Это не гарантия отсутствия дефектов и не runtime acceptance.

## Фактические проверки

```bash
OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH= ./node_modules/.bin/vitest run \
  src/__tests__/views/protocol-editor-keyboard.test.ts \
  src/__tests__/views/protocol-editor-backdrop-guard.test.ts \
  src/__tests__/views/protocol-editor-document-owner.test.ts \
  src/__tests__/views/protocol-editor-save-node-geometry.test.ts

OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH= npm run check:release
git diff --check
```

Все итоговые команды — **exit 0**. Финальный full test run начался в 14:51:54 MSK:

- 104 test files passed / 1 skipped (105 total);
- **1590 tests passed / 2 skipped (1592 total)** — только opt-in reproduction; путь реального vault не задавался;
- TypeScript + production esbuild, ESLint/Stylelint;
- planning/consistency/agent-docs; en/ru 516 keys parity;
- CSS audit без orphaned/missing class warnings; UI i18n audit PASS; knip advisory clean.

Сохраняется warning Vite о будущем native configLoader/CommonJS config, не ошибка. Первые прямые вызовы tsc/eslint у реализатора блокировал lifecycle scanner; штатные `npm run build` и `npm run lint`, затем родительский full gate успешно выполнились. Защита не отключалась.

## Открытые критерии / forced boundaries

- Настоящий Obsidian UI, screen reader, Tab/focus в host, themes/narrow viewport и сохранение в реальном runtime **не проверены**. Headless MockEl tests доказывают только покрытые контракты.
- Переключение document owner, закрытие ItemView/unload/app shutdown — forced disposal, не veto пользовательского close. Черновики только в памяти и не переживают эти границы; защиты от forced teardown не обещаем.
- Rejected store mutation не считается подтверждённым Save, форма остаётся открытой; транзакционное разрешение возможного commit-then-reject самого protocol store не добавлено этим этапом.
- PF-01/PF-02 прежние runtime acceptance остаются открыты. PF-04—PF-07, PF-09—PF-12 не реализованы; PF-08 частично подготовлен, PF-13 пройден только автоматически для текущего milestone.
- Следующий этап по исходному порядку — PF-04, recovery persisted `sending`, только fake transport/synthetic fixtures, без production POST.
