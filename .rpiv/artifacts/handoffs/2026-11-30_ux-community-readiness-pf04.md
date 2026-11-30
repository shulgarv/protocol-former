---
date: 2026-11-30T15:12:03+03:00
author: Hermes
branch: main
repository: protocol-former
topic: "UX / Community Plugins readiness — checkpoint after PF-04"
status: paused-at-user-request-runtime-acceptance-open
---

# Protocol Former — актуальный handoff после PF-04

Заменяет [checkpoint PF-03](2026-11-30_ux-community-readiness-pf03.md) в части состояния продолжения. Все прежние ограничения сохранены.

## Репозиторий / commits

- `/home/hermes/projects/protocol-former`, `main`.
- Код PF-04: **`173c5ed73e007226c0caed63988621d32dc537f9`**, `fix(library): recover interrupted submissions through status checks` — только локальный commit.
- Начальная точка: `567b79f8bcce3df7fd08f02d69b2fb03ffe948a3`; PF-03 code `dc80891557c911fcd9b71083e029ae5cb05e7ee1`; PF-01/PF-02 code `8b9ca34450f4d9bc285bd1fb46a3b5b083a37e1c`.
- После implementation commit готовится docs-only checkpoint с этим handoff/validation; точный последний HEAD и clean status проверить live, не приравнивать к code hash.
- Версия `3.7.2`, minimum `1.5.7` не менялись; установленный плагин не обновлён.
- [Полный исходный UX-план](../plans/2026-11-30_protocol-former-ux-community-readiness.md) не изменён.
- [Подробный PF-04 validation](../validation/2026-11-30_submission-recovery-pf04.md).

## Этапы и важные контракты

**PF-01/PF-02/PF-03:** локально реализованы и проверены автоматически; runtime acceptance открыт. Предыдущие [handoff PF-03](2026-11-30_ux-community-readiness-pf03.md) и [validation PF-03](../validation/2026-11-30_node-editor-dirty-close-pf03.md) сохраняют подробности. Не регрессировать atomic bound-note writes/exact-result recovery, pending/unsubmitted/conclusion guard, node-editor raw dirty snapshots/Save-Discard-Cancel/forced dispose и сохранение новых edits во время Save.

**PF-04:** локально реализован, full gate и follow-up review прошли:

- In-memory per-request POST/GET ownership захватывается до первого await, удерживается до финального persist, освобождается в finally. Дубликат не читает старое состояние и не перезаписывает живой результат.
- Durable `sending` без POST текущего service instance отображается как unknown через `displayState()`. UI даёт GET, не retry. Constructor/list/display не вызывают сеть и не переписывают записи.
- Durable `sending` намеренно сохраняется до определённой явной GET-сверки: failure/degraded/unverifiable не разблокируют POST. Reconcile pending/closed/merged/no_pr/not_found использует прежние состояния и исходный registryKey; автоматического POST нет.
- После разрешённого `no_pr`/подтверждённого `not_found` возможен только явный frozen retry с тем же payload/digest/requestId/endpoint. Terminal states не downgrade-ятся в retryable по позднему GET.
- Локальные ошибки чтения/schema по GET/retry показывают безопасный EN/RU Notice и refresh без raw adapter details/unhandled UI promise. Ownership освобождается при отказе.
- Store schema/paths, submit consent и retention не менялись. Никаких production POST/GET ради проверки.

**PF-08 foundation:** остаётся частичным, не завершённым этапом. Продолжать существующий modal layer PF-03: dialog title IDs/Tab containment уже есть, labels↔inputs/child focus/реальный screen reader и Obsidian smoke ещё открыты.

**Следующий этап — PF-05:** общий валидатор внешних PR URL для POST response, GET status, сохранённого receipt и непосредственно перед `window.open`; затем PF-06/PF-07 и остаток PF-08/PF-09 по исходному порядку. PF-05—PF-07/PF-09—PF-12 не начаты. PF-13 пройден лишь автоматически для текущих milestones.

## Проверки

Финальный safe `check:release` exit 0: **1614 tests passed / 2 opt-in skipped**, 105 suites passed / 1 skipped; TypeScript/build/lint/planning/consistency/agent-docs/CSS/i18n прошли, EN/RU 517 keys parity. Новый recovery suite — **24/24 PASS**, в том числе настоящий restart, реальные service/view classes с fake IO/DOM, delayed read/digest/final persist и UI read-error regressions.

Первое review нашло existing unhandled UI read error; два RED-теста подтвердили, исправление прошло полный повторный gate и независимое review. Последнее review материальных дефектов не выявило. Это не proof реального Obsidian runtime.

```bash
OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH= npm run check:release
git diff --check
```

Production сам по себе не отключает dev-vault copy. Не печатать `.env` и не задавать реальный vault ради opt-in repro. Warning Vite о future configLoader остаётся неошибочным.

## Неизменные ограничения

- Только локальная разработка/commits: **без push, tag, release, установки плагина и подачи в каталог**, пока Роман отдельно не попросит.
- Реальные рабочие/личные vaults не читать и не изменять ради тестов. Synthetic fixtures; runtime smoke — только отдельно scoped synthetic vault, без production submission и реальных данных пациентов.
- Не менять production, backend/web siblings, системную/Hermes-конфигурацию, другие профили, `.rp.json` schema, plugin/install ID `radiprotocol`, `.radiprotocol/`, command/view IDs.
- Drafts/answers не сохранять в settings/workspace/новые recovery files. Прежний frozen submission store не расширять до clinical autosave.
- Retention отдельно не решён: release workflow удаляет старые releases/tags; его не запускать, политику не менять.
- Ownership PF-04 — внутри экземпляра сервиса, не multi-process/multi-device lock. Forced shutdown/unload/owner switch и внешний sync остаются отдельными границами.
- Настоящий Obsidian smoke PF-01—PF-04, screen reader/themes/narrow viewport, minimum/current stable runtime matrix не выполнены. Готовность к каталогу не объявлять.

## Завершение сессии по просьбе Романа

30.11.2026 в 15:15 MSK Роман попросил сохранить точку остановки и продолжить в новой сессии с чистым контекстом. Разработку не продолжать в фоне. При финальной сверке перед этим docs-only дополнением HEAD был `e197990f45a8ac2a963b68e0ca57015bf5fc8ff8`, `main`, рабочее дерево чистое; код с момента последнего полного gate не менялся. Новый docs-only HEAD смотреть live через `git log -2`.

В новой сессии достаточно сообщения:

> Продолжим ProtocolFormer по UX-плану с PF-05. Прочитай последний handoff и сохрани прежние ограничения.

Это продолжение локальной разработки, не разрешение на push/release/установку или изменение retention. Источники истины — этот handoff, linked validation/исходный план и свежая проверка репозитория. Точка продолжения также сохранена в Mnemosyne task progress `radiprotocol-plugin`.

## Начать следующую сессию

1. Прочитать этот handoff, PF-04 validation и исходный план; загрузить plugin skill и relevant guidance; проверить status/branch/HEAD без pull/reset.
2. PF-05: исследовать все PR URL readers/openers, saved receipt model и актуальный expected GitHub owner/repo. Не зашивать старое имя владельца из historical reference; retrievable primary evidence проверить перед выбором policy. Поддержку Enterprise/custom host не расширять молча.
3. RED тесты для dangerous schemes/relative/userinfo/unexpected host/malformed URL и безопасной старой записи; затем общий validator. Плохая ссылка не теряет receipt/status и не инициирует повторный POST.
4. Safe focused/full gate, независимое review; явно отделить headless checks от host acceptance. Ни push/release, ни установка не следуют автоматически из зелёного gate.
