---
date: 2026-11-30
author: Hermes
branch: main
repository: protocol-former
topic: "UX / Community Plugins readiness — checkpoint after PF-08"
status: PF01-PF08-automated-pass-runtime-acceptance-open
---

# Protocol Former — handoff после PF-08

Продолжение [handoff PF-07](2026-11-30_ux-community-readiness-pf07.md). [Исходный UX-план](../plans/2026-11-30_protocol-former-ux-community-readiness.md) не менялся. Ограничения прежние.

## State / evidence

- Repository `/home/hermes/projects/protocol-former`, `main`; baseline `963f1d2098001b65db5fa94c18af0fd019168043`, clean.
- PF-08 code: **`81833e89c9c670cae12dbcfb8e52e46869c011df`**, `fix(editor): complete node dialog accessibility and focus`, локальный commit.
- Этот handoff и [validation PF-08](../validation/2026-11-30_node-editor-accessibility-pf08.md) — последующий docs-only checkpoint; точный docs HEAD/status смотреть live.
- Версия `3.7.2`, minimum `1.5.7` неизменны. Push/tag/release/install/catalog submission не выполнялись.

## PF-08 implemented / automated-pass

- Сохранён существующий fullscreen/theme-background overlay и pointer-origin guarded backdrop. Проверен установленный public Modal API: `close/onClose` не задают cancellable close и pointer-origin контракт; автоматической миграции на другой modal framework нет.
- У standalone input/textarea/select — уникальная связь label↔control; wrapping checkbox labels сохранены. Snippet target — именованная группа, её heading сохраняет прежние label typography/spacing.
- Дочерний snippet picker имеет dialog semantics/unique visible name. Tab/Shift+Tab trap уважает `defaultPrevented` внутренней search/list навигации и пропускает disabled/negative-tabindex/явно hidden/inert controls. Picker/confirmation получают Escape первыми.
- Ordinary initial focus остаётся на безопасном Close; new-node select-first-field сохранён с guard от позднего перехвата фокуса. Picker сразу получает Close focus; delayed search focus, detached callbacks и forced cleanup ограничены lifetime/lease.
- Возврат фокуса к редактировавшемуся узлу по identity, иначе в viewport. После Save/Delete — только после refresh, с поиском нового DOM-узла. Закрытый/сменённый document owner и новый пользовательский/dialog focus отменяют отложенный возврат.
- PF-03 Save/Discard/Cancel, raw snapshots, failure handling, later edits during Save, forced teardown и readonly write guards сохранены. Нового хранения clinical drafts нет.

## Verification

- Fresh baseline: **5 suites / 127 PASS**.
- Initial RED: keyboard **2 failed / 88 passed**. Parent typography correction RED: **1 failed / 100 filtered skipped**. Подробности/границы в validation.
- Final parent-executed focused: **6 suites / 200 PASS**, exit 0 (включая actual picker suite отдельно).
- Final safe **check:release exit 0**, test start **19:01:10 MSK**: **1845 passed / 2 opt-in skipped**, **108 passed suites / 1 skipped**. Build/TypeScript/lint/planning/consistency/agent docs/knip/CSS/i18n green, **526 EN/RU keys**. После gate code не менялся.
- Финальное независимое read-only review всех трёх changed files без actionable findings. Diff/staged checks чистые. Code checkpoint локальный; subsequent docs проверяются отдельно.
- Указанные тесты — headless doubles, не реальная accessibility acceptance. В picker/editor composition и actual refresh browser focus остаются пробелы проверки, а не подтверждённые дефекты.

## Предыдущие контракты не регрессировать

- **PF-01—PF-03:** bound-note atomic writes/exact-result recovery; pending/unsubmitted/conclusion close guard; raw form snapshots и Save/Discard/Cancel/forced dispose; новые edits во время Save. Clinical drafts/answers не персистить.
- **PF-04:** синхронное instance-local ownership до первого await и через final persist; orphan sending показан unknown, retry-locked до определённого explicit GET; failures/degraded не доказывают отсутствие PR. Frozen identity/registry и terminal guard; не cross-process/sync lock.
- **PF-05:** единый exact expected GitHub PR URL validator на всех trust/open boundaries. Unsafe/empty link не отменяет confirmed success/receipt и не разрешает POST. Explicit safe GET может repair link без изменения frozen/valid facts. Empty receipt URL допустим; downgrade к reader до PF-05 не проверен.
- **PF-06:** existing matches перед explicit create; secondary vault-relative path. Name-only search/order/identity/library badge и readonly semantics неизменны.
- **PF-07:** явное Apply завершённой пары storage roots; shared settings queue, publish after confirmed save, atomic service/client replacement; save-unknown и rebuild-only retry; unresolved rollback/quarantine блокирует весь orphan pass. Нет silent migration или scans произвольных old roots.
- `src/library/CLAUDE.md` прежний approval timeout разрешён последующим прямым запросом Романа; scoped correction применена, ignored guidance не force-added. Не возобновлять этот уже решённый вопрос.

## Обязательные ограничения

- **Только локальные изменения/commits. Без push/tag/release/install/catalog**, пока Роман отдельно не попросит.
- Не читать/изменять реальные working/personal vaults ради проверок; только synthetic fixtures. Opt-in protocol repro path не задавать. Production submission POST/GET ради тестов не выполнять.
- Не менять backend/web siblings, production, system/Hermes configuration/другие профили, `.rp.json`, plugin/install ID `radiprotocol`, `.radiprotocol/`, command/view IDs.
- Не сохранять clinical text/drafts/answers/conclusion в settings/workspace/logs/recovery. Frozen submission store не clinical autosave; patient data не отправлять API/LLM/артефактам.
- Retention отдельно не решён: release workflow удаляет old releases/tags, **не запускать и policy не менять**.
- Для **каждого** build/test: `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. `.env` не читать/печатать; production flag сам не отключает copy.
- Реальный Obsidian smoke PF-01—PF-08, native keyboard/render/focus/nested picker composition, multi-editor/sync, themes/narrow viewport/screen reader и minimum/current stable matrix открыты. Отдельный synthetic Obsidian install/run требует scoped authorization. **Готовность к каталогу не заявлять.**

## Следующий этап — PF-09

1. Live status/HEAD и guidance/этот handoff; никаких pull/reset. Сверить code commit и subsequent docs checkpoint.
2. Прочитать PF-09 исходного плана и main/picker/menu/empty-state/README/test seams.
3. Разные полезные next steps для no Markdown target / unset folder / empty folder / existing protocols; сохранять быстрый configured-user path, без wizard и автоматических файлов/сети.
4. Добровольный synthetic demo с duplicate protection, короткий README маршрут EN/RU; screenshots/GIF только из настоящего authorized UI smoke.
5. RED → scoped implementation → focused и safe full gate → independent review → локальный checkpoint. PF-10—PF-12 и реальный PF-13 дальше по порядку; runtime install, minimum decision, retention/publication отдельны.

Фраза продолжения:

> Продолжим ProtocolFormer по UX-плану с PF-09. Прочитай последний handoff и сохрани прежние ограничения.

Этот checkpoint не новая авторизация на внешние действия и не закрывает runtime acceptance.

## Завершение сессии по просьбе Романа

30.11.2026 в 19:05 MSK Роман попросил сохранить всё необходимое и продолжить в новой сессии. Разработка приостановлена до нового запроса; фонового продолжения нет. PF-09 не начат.

Перед этим docs-only дополнением live-проверка: `main`, HEAD `c621de784eefc200ebbbd508a092062bca52bd0a`, рабочее дерево чистое. Code после финального PF-08 gate не менялся. Этот handoff, связанный validation и исходный неизменённый UX-план — источники для продолжения. Дополнение оформляется отдельным локальным docs commit; финальный HEAD смотреть live и в Mnemosyne task progress `radiprotocol-plugin`.

В новой сессии использовать фразу PF-09 выше. Все ограничения остаются в силе; без нового запроса работу не возобновлять.
