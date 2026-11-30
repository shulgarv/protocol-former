---
date: 2026-11-30T13:28:00+0300
author: Hermes
branch: main
repository: protocol-former
topic: "UX readiness stage 1: runner text safety"
status: implemented-with-runtime-acceptance-open
verdict: automated-pass-runtime-unverified
---

# Protocol Former — начало реализации UX-плана: PF-01 / PF-02

> **Обновление после проверки, 30.11.2026:** код и этот первоначальный отчёт закоммичены локально в `8b9ca34450f4d9bc285bd1fb46a3b5b083a37e1c`. Ниже сохранён исходный отчёт на момент реализации; его строки о незакоммиченном worktree являются историческими. Актуальное состояние продолжения: [`../handoffs/2026-11-30_ux-community-readiness-checkpoint.md`](../handoffs/2026-11-30_ux-community-readiness-checkpoint.md). Полный безопасный `check:release` повторно прошёл перед commit: 1567 passed / 2 skipped, exit 0. Push/tag/release не выполнялись.

## Область и исходная точка

Основание: текущая просьба Романа начать работу по приложенному плану
`2026-11-30_125341-protocol-former-ux-community-readiness.md`.

- Репозиторий: `/home/hermes/projects/protocol-former`.
- Ветка: `main`; HEAD: `bcc57cafdb41f2e5346c9bb2342c28048db42fe9`.
- HEAD совпал с планом; начальное рабочее дерево было чистым.
- Версия остаётся `3.7.2`, minimum остаётся `1.5.7`: этот этап не доказывает совместимость всего плагина с заявленным minimum.
- Изменения оставлены незакоммиченными. Commit/push/tag/release/установка/подача не выполнялись.
- Реальные рабочие/личные vaults и установленные плагины не читались и не изменялись ради проверки; использованы синтетические fixtures. Web/backend, системная/Hermes-конфигурация и retention не менялись.

## Локально реализовано

### PF-01 — запись и неоднозначный повтор

- Файловая ветка append использует публичный `Vault.process` с синхронным transform под существующим per-note mutex вместо отдельного read/modify.
- Для открытого bound source editor append делается через `replaceRange` в актуальный буфер, затем ожидается `save()`. Не используется произвольная активная заметка.
- Проверяется identity bound `TFile`: подмена файла новым объектом по прежнему пути не разрешает запись. Существующая mutable identity следует переименованию.
- Сохранены append-only delta, authored whitespace, synthetic separator, обычный lazy-first-action и начальная запись explicit start-from-node.
- После возможной мутации с rejected Promise сохраняется transient receipt. Exact-result recovery возможен; неизвестный результат не вызывает повторную вставку.
- При rejected editor save повтор допустим только для неизменённого полного снимка соответствующего редактора; любые последующие изменения, даже несвязанные, консервативно оставляют uncertainty. Нет substring/suffix-deduplication.
- Fallback acknowledgement читает **сохранённые vault bytes**, а не идентичный несохранённый буфер другого редактора.
- Вставка заключения использует прежний cursor и общий mutex, сохраняет immutable attempted text и не вставляет повторно неоднозначный результат. Более новые изменения черновика не отмечаются вставленными прежним save.
- Неоднозначный результат остаётся защищённым; доступны recovery text/Copy/Retry и отменяемый явный отказ при закрытии. Сверка пользователем сама по себе не означает автоматического продолжения: если точное подтверждение недоступно, текст нужно скопировать/проверить и явно закрыть сессию; плагин не угадывает результат.

### PF-02 — общий guard закрытия

- `hasCloseProtection()` учитывает pending output, in-flight/неопределённую вставку заключения, действительно изменённые неотправленные ответы и dirty заключение.
- Отдельный набор unsubmitted markers отличает пользовательские изменения от исторического answer cache. Принятый ответ очищает только собственный marker, альтернативный ввод сохраняется через Back/Redo.
- Floating/sidebar пользовательские пути и scoped native tab gestures используют общую политику. Обычное закрытие во время записи отклоняется с processing feedback.
- Escape доступен для close guard и после ошибки вывода, не разрешая прочие protocol actions.
- Completion timer/self-check не закрывают сессию с защищённым текстом.
- Pending output/uncertain conclusion имеют Copy; отказ clipboard оставляет текст и recovery UI.
- EN/RU close confirmation теперь описывает весь несохранённый/неотправленный текст сессии, не только заключение.

## Предварительные safety changes

- `OBSIDIAN_DEV_VAULT_COPY=0` отключает чтение dotenv и копирование в dev-vault как для production, так и development build. Прежний opt-in copy workflow вне этого режима сохранён.
- `scripts/build-environment.mjs` и `src/__tests__/build-safety.test.ts` проверяют override; VM-тест выполняет реальный control flow build config с подставленными module bindings, включая plugin onEnd hooks, без реальных vault writes.
- Старый `src/__tests__/repro-ogk-short.test.ts` больше не обнаруживает рабочий vault по hardcoded пути. Он opt-in через `PROTOCOL_FORMER_TEST_PROTOCOL_PATH`; в этом этапе переменная явно пуста. Pure inline loop-regression tests продолжают запускаться.

## TDD и независимое review

- Atomic stale-content overwrite и commit/reject/later-edit duplication сначала воспроизведены failing tests.
- PF-02 tests сначала воспроизвели отсутствие защиты pending output/неотправленного ввода.
- Независимое read-only review выявило false acknowledgement после удаления/undo вставки в том же editor: добавлены failing regressions для автоматического вывода и заключения, затем exact-snapshot guard.
- Follow-up review выявило fallback acknowledgement по новому идентичному, но несохранённому editor buffer: отдельный regression сначала упал (`hasCloseProtection=false`), после чтения persisted vault bytes прошёл в итоговом full gate.
- Это review локального изменения, не одобрение готовности к Community Plugins.

## Фактически выполненные проверки

Начальный focused baseline: 5 suites / 75 tests + `npm run lint` — exit 0.

Финальная команда:

```bash
OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH= npm run check:release
git diff --check
```

Обе — exit 0. Внутри release gate реально прошли:

- TypeScript + production esbuild;
- ESLint и Stylelint;
- 104 test files passed, 1 skipped; 1567 tests passed, 2 skipped (оба в opt-in reproduction);
- planning freshness, consistency, agent-docs;
- 514 i18n keys в en/ru parity;
- CSS class audit и UI i18n audit.

Сохранилось предупреждение Vite о future native configLoader / CommonJS `vitest.config.ts`; это не ошибка gate.

Дополнительно выполнен настоящий `node esbuild.config.mjs production` с
`OBSIDIAN_DEV_VAULT_COPY=0` и явно заданным **пустым синтетическим** dev-vault в scratch:
`/home/hermes/.hermes/cache/scratch/pf-no-copy-jyb671ep`.
Exit 0; каталог остался пустым, вывод: `REAL_BUILD_NO_COPY: PASS`.

## Открытые критерии и ограничения

- PF-01/PF-02 реализованы и проверены автоматически, но **не закрыты целиком по исходной acceptance matrix**: реального Obsidian smoke не было.
- Остаются настоящие floating/sidebar сценарии, несколько открытых editor views/два раннера одной заметки, focus/caret, native gestures, взаимодействие с autosave и внешней синхронизацией. Headless mocks не доказывают эти свойства host runtime.
- `Vault.process` закрывает конкретное файловое read-modify-write окно, но не обещает абсолютной защиты от внешнего sync или независимых несогласованных editor buffers.
- Native tab guard зависит от scoped DOM close-button click и middle-button mousedown/auxclick. Commands/menu/programmatic detach, target deletion, plugin unload и app shutdown — forced lifecycle boundaries; supported detach veto отсутствует. Глобальные workspace APIs не патчились.
- Черновики остаются только в памяти сессии, не переживают forced teardown/restart. Нового recovery/autosave/settings/workspace persistence нет.
- PF-03—PF-12 ещё не реализованы. PF-13 выполнен только в части автоматической проверки этого этапа, не всей ручной матрицы.
- Следующий связанный блок: PF-03 совместно с PF-08 (dirty node editor + keyboard/accessibility), затем PF-04/05 по установленному порядку. Не править один modal layer независимо дважды.
- Retention остаётся нерешённым отдельным решением; текущий release workflow по-прежнему удаляет старые релизы/теги. Не запускать публикацию без отдельного согласования.

## Продолжение

Перед следующими правками прочитать этот отчёт, исходный пользовательский план и актуальный diff/status. Не принимать текущий HEAD за наличие этих изменений в commit: они находятся в worktree. Для проверок использовать no-copy override и пустой `PROTOCOL_FORMER_TEST_PROTOCOL_PATH`. Новые задачи не требуют публикации, version bump или установки в реальные vaults.
