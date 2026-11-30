---
date: 2026-11-30T14:53:14+03:00
author: Hermes
branch: main
repository: protocol-former
topic: "UX / Community Plugins readiness — checkpoint after PF-03"
status: local-milestone-verified-runtime-acceptance-open
---

# Protocol Former — актуальный handoff после PF-03

> **Продолжение обновлено:** PF-04 реализован и автоматически проверен. Актуальная точка — [handoff после PF-04](2026-11-30_ux-community-readiness-pf04.md). Ниже сохранён исторический checkpoint PF-03.

Этот документ заменяет [checkpoint PF-01/PF-02](2026-11-30_ux-community-readiness-checkpoint.md) в части состояния продолжения; прежние ограничения сохраняются.

## Начать здесь

- Репозиторий `/home/hermes/projects/protocol-former`, ветка `main`.
- Код PF-03 локально закоммичен: **`dc80891557c911fcd9b71083e029ae5cb05e7ee1`**, `fix(editor): protect unsaved node drafts on close`.
- Начальная точка сессии: `a8b6145d636c4acb4a754bb0902a222d1219226c`; PF-01/PF-02 код остаётся в `8b9ca34450f4d9bc285bd1fb46a3b5b083a37e1c`.
- После кода готовится docs-only checkpoint с этим handoff/validation; точный последний HEAD проверять через `git log -2` и `git status`, не смешивать с tested code commit.
- Версия `3.7.2`, minimum `1.5.7` не изменены. Установленный плагин не обновлён.
- Полный [исходный UX-план](../plans/2026-11-30_protocol-former-ux-community-readiness.md) сохранён без изменений.
- Подробные результаты: [PF-03 validation](../validation/2026-11-30_node-editor-dirty-close-pf03.md), прежний [PF-01/PF-02 validation](../validation/2026-11-30_runner-text-safety-stage-1.md).

## Что сделано

**PF-01/PF-02:** локально реализованы, automated-pass, runtime acceptance открыт. Сохранены atomic Vault.process/bound-editor append, exact-result retry без слепых дублей, persisted-byte acknowledgement, общий pending/unsubmitted/conclusion close guard. Не вводить новый persistence или monkey-patch workspace lifecycle.

**PF-03:** локально реализован и прошёл full gate/два независимых read-only review (первое с исправленными замечаниями):

- Raw snapshot всех редактируемых значений, включая скрытые/untrimmed text, checkbox/select, snippet target, chip arrays; revert становится clean.
- Пользовательский requestClose отдельно от forced dispose. Cancel/крестик/Escape/guarded backdrop предлагают Save/Discard/Cancel, безопасный фокус на Cancel; child picker/confirmation получают Escape первыми.
- Успех Save закрывает только сохранённый снимок, ошибка/null сохраняют форму; busy исключает close/duplicate write/delete. Более новые правки во время Save остаются dirty.
- После частичного Save проекция показывает подтверждённый документ без rebuild формы; следующий Save корректно синхронизирует auto-edge labels, Discard позднего ввода сохраняет подтверждённую проекцию. Проверено A → B pending → C; custom-label не затирается.
- Detached callbacks в том же lease и поздние effects после forced disposal инертны. Delete — отдельное подтверждение; readonly guards остаются.
- Данные только в памяти, без autosave каждого символа и без новых recovery-файлов.

**PF-08 foundation**, не полный этап: сохранён custom overlay, добавлены dialog name через visible-title `aria-labelledby`, initial focus и локальный Tab/Shift+Tab containment. Не добавлять вторую modal platform; при полноценном PF-08 продолжить этот же слой. Labels↔inputs, child-picker containment и настоящий runtime/screen-reader smoke ещё открыты.

**Следующий этап — PF-04:** восстановление persisted `sending` после restart; затем PF-05 по порядку. PF-04—PF-07, PF-09—PF-12 не начаты. PF-13 — автоматическая часть текущих milestones, не общая ручная матрица.

## Проверено реально

```bash
OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH= npm run check:release
git diff --check
```

Финально exit 0, **1590 passed / 2 opt-in tests skipped**, 104 suites passed / 1 skipped; build/TypeScript/lint/planning/consistency/agent-docs/CSS/i18n прошли. EN/RU 516 keys parity. CSS class audit без missing/orphan warnings. Focused 4 suites / 118 tests также прошли у родителя и независимого reviewer.

Baseline этой сессии был 4 suites / 95 tests. Новые dirty/race tests сначала падали. Первое review нашло stale repeated-save auto-label и stale confirmed projection; parent regressions воспроизвели оба, исправление прошло повторный full gate и follow-up review. Подробности в validation.

Warning Vite о future configLoader/CommonJS остаётся неошибочным. **Не считать full gate доказательством реального Obsidian UI.**

## Ограничения не менялись

- Только локальные изменения и commits. **Без push, tag, release, установки плагина и подачи в каталог** до отдельной просьбы.
- Реальные рабочие/личные vaults не читать/не изменять ради тестов. Только synthetic fixtures; runtime smoke — лишь отдельный явно scoped synthetic vault. No real patient data/API/LLM/server persistence.
- Каждый test/build запускать с `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`: production сам по себе не отключает copy. Не печатать `.env` и не задавать путь реального vault для repro.
- Не менять web/backend siblings, production, системную/Hermes-конфигурацию, другие профили, schema `.rp.json`, plugin ID `radiprotocol`, `.radiprotocol/`, command/view IDs.
- Retention отдельно не решён: release workflow по-прежнему удаляет старые releases/tags, его не запускать и retention не менять.
- Native host shutdown/unload/owner switching — forced boundaries, не отменяемые этим guard; текст только в памяти. Настоящая runtime-матрица PF-01/PF-02/PF-03, minimum/current stable, screen reader/themes ещё не выполнена.

## Первые действия продолжения

1. Load plugin skill/root/relevant guidance, этот handoff, validation и исходный план; сверить live status/HEAD, не выполнять pull/reset автоматически.
2. PF-04: проверить все startup/load/display пути submission store/service/view. RED: persisted sending → новый экземпляр процесса; отличить живой in-flight от старого unknown-result. Разрешить GET reconcile без auto POST, сохранить requestId/digest/frozen payload/registryKey, terminal states не повторять.
3. Тесты только с fake transport; никаких production POST и реальных submissions ради проверки.
4. Не расширять PF-04 до PF-05/retention/публикации без причины; сохранять полноту acceptance и отмечать непроверенный host runtime отдельно.
