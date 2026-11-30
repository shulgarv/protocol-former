---
date: 2026-11-30T18:04:00+03:00
author: Hermes
branch: main
repository: protocol-former
topic: "UX / Community Plugins readiness — checkpoint after PF-06"
status: paused-at-user-request-runtime-acceptance-open
---

# Protocol Former — handoff после PF-06

Точка продолжения после [handoff PF-05](2026-11-30_ux-community-readiness-pf05.md). Прежние контракты/ограничения сохраняются; полный [исходный UX-план](../plans/2026-11-30_protocol-former-ux-community-readiness.md) не изменён.

## State / commits

- `/home/hermes/projects/protocol-former`, `main`.
- Baseline: `0af077881bf8cc0fe3767b40ae5ed28bb324d147`, чистое дерево.
- PF-06 code: **`ebe178519bcfd783e1e104f5d3baa17854fc05b5`**, `fix(picker): prefer existing protocols over creation`, локальный commit.
- Этот handoff и [validation PF-06](../validation/2026-11-30_protocol-picker-pf06.md) — отдельный docs-only checkpoint после code gate. Точный финальный docs HEAD/status смотреть live.
- Версия `3.7.2`, minimum `1.5.7` неизменны. Push/tag/release/install/catalog submission не выполнялись.

## PF-06 implemented / automated-pass

Production diff — две строки picker:

1. Editor picker возвращает existing matches перед explicit create. Exact match и пустой query не предлагают duplicate/blank create; no results сохраняет явное создание. Default-first-item dispatch при partial query не создаёт файл.
2. Shared picker отображает vault-relative `file.path` вторичной строкой `small`, чтобы различать одинаковые имена. Используется Run, StartFromNode и Export; editor уже показывал путь.

Поиск остаётся case-insensitive name-only substring, порядок файлов/trim semantics прежние; MRU/favorites/path search/sorting не добавлены. Library badge/context/TFile identity и downstream readonly guards не менялись. Новые strings/CSS/dependencies не требовались.

Новый suite: **19/19 PASS**, первоначально **6 failed / 13 passed**. Final focused **3 suites / 38 PASS**. Независимое read-only review без material findings; отдельно выполнило 19/19 PASS.

Safe full `check:release` exit 0, test run **18:02:41 MSK**: **1803 passed / 2 opt-in skipped**, 107 suites passed / 1 skipped; build/lint/planning/consistency/agent-docs/knip/CSS/i18n green, **518 EN/RU keys**. Diff checks чистые. После full gate source не менялся.

## Предыдущие контракты не регрессировать

- **PF-01—PF-03:** atomic bound-note writes/exact-result recovery; pending/unsubmitted/conclusion close guard; raw dirty snapshots формы, Save/Discard/Cancel/forced dispose и новые edits во время Save. Drafts/answers не персистить.
- **PF-04:** ownership до первого await через final persist; orphan durable sending отображается unknown, остаётся retry-locked до определённого явного GET; failures/degraded не доказывают отсутствие PR; frozen identity/registry и terminal protection. Instance-local, не cross-process/sync lock.
- **PF-05:** общий exact expected GitHub PR URL validator для POST/GET/receipts/render/final opener (list + success modal). Invalid link не отменяет confirmed success/receipt и не разрешает POST. По explicit safe GET можно восстановить unsafe/empty URL, не перезаписывая валидный URL/остальные facts. Terminal guard прежний. Допущен empty receipt URL; downgrade к reader до PF-05 не проверен. Подробности — previous handoff/validation.
- **PF-08:** только foundation PF-03; полный accessibility этап не завершён.

## Обязательные ограничения

- Только локальная разработка/commits. **Без push/tag/release/установки/подачи**, пока Роман отдельно не попросит.
- Не читать/не изменять реальные working/personal vaults ради тестов, не задавать их path в opt-in repro. Только synthetic fixtures. Production submission POST/GET ради проверки не выполнять.
- Не менять backend/web siblings, production, system/Hermes configuration, другие профили, `.rp.json`, plugin/install ID `radiprotocol`, `.radiprotocol/`, command/view IDs.
- Не сохранять clinical drafts/answers/conclusion в settings/workspace/новые recovery files. Frozen submission store не расширять до clinical autosave; реальные сведения о пациентах не передавать API/LLM/артефактам.
- Retention отдельно не решён: release workflow удаляет old releases/tags, его не запускать и policy не менять.
- Для **каждого** build/test: `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. Production flag сам не отключает dev-vault copy; `.env` не читать/не печатать.
- Настоящий Obsidian smoke PF-01—PF-06, multi-editor/sync, screen reader/themes/narrow viewport, minimum/current stable matrix открыты. PF-06 тестирует реальный picker order/dispatch, но не host Enter/Arrow/Escape/focus. Установка/запуск отдельного synthetic Obsidian требует scoped authorization, не следует из gate. Готовность к каталогу не заявлять.

## Следующий этап — PF-07

1. Сверить live state/HEAD/status и relevant guidance/этот handoff/исходный план; никаких pull/reset.
2. Прочитать settings path callbacks, folder suggest selection и service rebuild/recovery-root contracts. Не копировать web/SQLite workflows в плагин.
3. Сначала RED: посимвольный ввод не сохраняет и не rebuild-ит; подтверждение выполняет одну согласованную операцию; Enter→blur не дублируют; folder suggestion selection не теряется из-за blur.
4. Path field — локальный draft. Enter/подтверждённый suggestion/blur применяют завершённое валидное значение один раз; если события конфликтуют, выбрать явный Apply вместо конкурирующих handlers.
5. Existing normalizer + vault-relative validation; сохранить допустимые empty/default значения и возможность создания ещё отсутствующей папки. Inline error на invalid/persist/rebuild failure, без ложного успеха. Объяснить, что изменение пути не переносит файлы.
6. Сохранить installer namespace/recovery: не сканировать/удалять произвольные old roots, не выполнять silent migration existing installs.
7. Safe focused/full gate + independent review и локальный checkpoint. Затем остаток PF-08/PF-09, PF-10—PF-12 и реальный PF-13 по исходному порядку; retention/publication всё ещё отдельные решения.

Фраза продолжения:

> Продолжим ProtocolFormer по UX-плану с PF-07. Прочитай последний handoff и сохрани прежние ограничения.

## Завершение сессии по просьбе Романа

30.11.2026 в 18:07 MSK Роман попросил сохранить точку остановки и завершить сессию, чтобы продолжить с чистым контекстом. Разработка приостановлена; **PF-07 не начат**, фонового продолжения нет.

Финальная live-сверка до этого docs-only дополнения: `main`, HEAD `8691a9cb320d21653d49bf7369fb30dd22534822`, рабочее дерево чистое. Source после полного PF-06 gate не менялся. Это дополнение оформляется отдельным локальным docs commit; его точный HEAD смотреть live.

Точка продолжения сохранена в Mnemosyne task progress `radiprotocol-plugin`. В новой сессии достаточно приведённой выше фразы после live-проверки. Она **не** разрешает push/release/установку/изменение retention и не закрывает runtime acceptance. Источники истины — этот handoff, linked validation/исходный план и свежие status/HEAD.
