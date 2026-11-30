---
date: 2026-11-30T18:25:00+03:00
author: Hermes
branch: main
repository: protocol-former
topic: "UX / Community Plugins readiness — checkpoint after PF-07"
status: paused-at-user-request-runtime-acceptance-open
---

# Protocol Former — handoff после PF-07

Продолжение [handoff PF-06](2026-11-30_ux-community-readiness-pf06.md). [Исходный UX-план](../plans/2026-11-30_protocol-former-ux-community-readiness.md) не менялся. Ограничения прежние.

## State / evidence

- Repository `/home/hermes/projects/protocol-former`, `main`; baseline `7019d009e83762a19ae419dc10e7cf0b3e25985a`, clean.
- PF-07 code: **`e04dc79288406487aece29310807339c051fb022`**, `fix(settings): apply storage paths as one explicit action`, локальный commit.
- Этот handoff и [validation PF-07](../validation/2026-11-30_storage-paths-pf07.md) — последующий docs-only checkpoint; точный docs HEAD/status смотреть live.
- Версия `3.7.2`, minimum `1.5.7` неизменны. Push/tag/release/install/catalog submission не выполнялись.

## PF-07 implemented / automated-pass

- Два пути — локальный draft вкладки. Ввод, Enter внутри input, blur и FolderSuggest ничего не сохраняют. **Одна явная «Применить пути»** сохраняет завершённую пару; это предусмотренный планом fallback вместо конкурирующих blur/selection/Enter handlers. Native button остаётся доступной с клавиатуры; host keyboard acceptance не утверждается. FolderSuggest и другие его consumers не менялись.
- Existing normalizer + `assertNoTraversal`: empty protocol отключает picker, empty snippet → `Snippets`, будущая несуществующая папка допустима. Invalid traversal/UNC/drive/URI/control/reserved characters дают inline-ошибку и aria-invalid, без save/rebuild.
- Общая settings write queue: `saveStoragePaths` сохраняет snapshot overrides и только после успеха публикует roots в `plugin.settings`. Обычный `saveSettings` использует тот же mutex/key. Неприменённые/provisional roots не попадают в параллельный registry rebuild. Сервис/client сначала конструируются, затем заменяются вместе.
- Duplicate Apply/in-flight rerender не дублируют действие. Normalized no-op не сохраняет. Новые edits во время Apply не затираются.
- Save rejection: old roots в памяти, disk outcome unknown, draft/error остаются; повтор принудительно сохраняет даже возвращённые old values. Rebuild rejection: новые settings уже saved, runtime library service/client old; retry только rebuild, пока draft не меняет пару. Никаких ложных rollback/success.
- Пояснение EN/RU: пути не перемещают существующие файлы/установленные packages. Apply/rebuild не запускают recovery/migration/network/vault I/O.
- В рамках сохранности namespace исправлен **pre-existing** recovery defect: при изменении лишь одного root quarantined journal не должен терять файлы через последующий orphan scan неизменённого root. При любом unresolved rollback/quarantine failure весь orphan pass пропускается. Journal/reports сохраняются; cleanup возобновляется только на чистом recovery pass. Не добавлялись scans произвольных old roots и silent migration.

## Verification

- Baseline 3 suites / 52 PASS.
- Initial UI RED 19 failed / 35 passed; atomic rebuild RED 1 failed / 1 passed; queue RED 2 failed / 2 passed; partial-root recovery RED 2 failed / 13 passed. Подробности в validation.
- Final focused **6 suites / 144 PASS**; build/lint exit 0.
- Final safe **check:release exit 0**, test start **18:24:18 MSK**: **1832 passed / 2 opt-in skipped**, **108 passed suites / 1 skipped**; build/TypeScript/lint/planning/consistency/agent docs/knip/CSS/i18n green, **526 EN/RU keys**. После gate code не менялся.
- Initial independent review findings исправлены; final independent re-review без material findings, focused suite повторён успешно.
- Diff/staged checks чистые; code checkpoint локальный. Только последующие docs/guidance отдельно проверяются docs gates.
- `src/library/CLAUDE.md` на момент PF-07 checkpoint содержал прежний неточный комментарий об uninstall из record paths. Первая попытка scoped исправления была заблокирована protected-file approval timeout; обхода не было. **Последующим прямым запросом Роман разрешил повторить ту же правку; повтор прошёл успешно.** Комментарий теперь описывает identity/current-root verification, запрет доверять record/journal paths как authority и блокировку orphan pass при unresolved rollback/quarantine. Production code не менялся; reusable skill reference обновлён штатным tool.

## Предыдущие контракты не регрессировать

- **PF-01—PF-03:** bound-note atomic writes/exact-result recovery; pending/unsubmitted/conclusion close guard; raw form snapshots и Save/Discard/Cancel/forced dispose; новые edits во время Save. Clinical drafts/answers не персистить.
- **PF-04:** синхронное instance-local ownership до первого await и через final persist; orphan sending показан unknown, retry-locked до определённого explicit GET; failures/degraded не доказывают отсутствие PR. Frozen identity/registry и terminal guard; не cross-process/sync lock.
- **PF-05:** единый exact expected GitHub PR URL validator на всех trust/open boundaries. Unsafe/empty link не отменяет confirmed success/receipt и не разрешает POST. Explicit safe GET может repair link без изменения frozen/valid facts. Empty receipt URL допустим; downgrade к reader до PF-05 не проверен.
- **PF-06:** existing matches перед explicit create; secondary vault-relative path. Name-only search/order/identity/library badge и readonly semantics неизменны.
- **PF-08:** foundation PF-03 уже есть; полный этап ещё не начат/не закрыт.

## Обязательные ограничения

- **Только локальные изменения/commits. Без push/tag/release/install/catalog**, пока Роман отдельно не попросит.
- Не читать/изменять реальные working/personal vaults ради проверок; только synthetic fixtures. Opt-in protocol repro path не задавать. Production submission POST/GET ради тестов не выполнять.
- Не менять backend/web siblings, production, system/Hermes configuration/другие профили, `.rp.json`, plugin/install ID `radiprotocol`, `.radiprotocol/`, command/view IDs.
- Не сохранять clinical text/drafts/answers/conclusion в settings/workspace/logs/recovery. Frozen submission store не clinical autosave; patient data не отправлять API/LLM/артефактам.
- Retention отдельно не решён: release workflow удаляет old releases/tags, **не запускать и policy не менять**.
- Для **каждого** build/test: `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. `.env` не читать/печатать; production flag сам не отключает copy.
- Реальный Obsidian smoke PF-01—PF-07, keyboard/render/focus, multi-editor/sync, themes/narrow viewport/screen reader и minimum/current stable matrix открыты. Отдельный synthetic Obsidian install/run требует scoped authorization. **Готовность к каталогу не заявлять.**

## Следующий этап — остаток PF-08

1. Live status/HEAD и guidance/этот handoff; никаких pull/reset. Проверить code commit и последующий docs checkpoint.
2. Прочитать PF-08 плана, existing PF-03 modal/close/child-picker focus foundations и relevant editor tests. Не менять UX-план задним числом.
3. Не заменять автоматически fullscreen/theme-background/guarded backdrop на новый modal framework. Проверить существующую форму и стандартный Modal, не ломая согласованный UX.
4. RED для accessible name/label associations, initial focus, Tab/Shift+Tab trapping, focus restoration в правильный документ, nested picker/confirmation Escape priority, cleanup/forced lifecycle и readonly.
5. Минимальное scoped исправление, focused + safe full gate, independent review, локальный checkpoint. Headless tests не screen reader/реальный Obsidian acceptance.
6. Затем PF-09, PF-10—PF-12 и реальный PF-13 по исходному порядку; retention/publication и runtime installation остаются отдельными решениями.

Фраза продолжения:

> Продолжим ProtocolFormer по UX-плану с PF-08. Прочитай последний handoff и сохрани прежние ограничения.

## Завершение сессии по просьбе Романа

30.11.2026 в 18:48 MSK Роман попросил сохранить всё необходимое и завершить сессию. Разработка приостановлена до нового запроса; фонового продолжения нет. PF-08 не начат сверх ранее выполненной foundation PF-03.

Live-сверка перед этим docs-only дополнением: `main`, HEAD `ee61cefac385b02cf42e7d209d28b766b82d65d1`, рабочее дерево чистое. Code после полного PF-07 gate не менялся. Исправление локального ignored `src/library/CLAUDE.md` применено по отдельному прямому запросу, не force-added. Это дополнение оформляется отдельным локальным docs commit; его финальный HEAD смотреть live и в Mnemosyne task progress `radiprotocol-plugin`.

Для новой сессии использовать приведённую выше фразу. Все ограничения этого handoff остаются в силе; checkpoint не разрешает push/release/install/retention/config changes и не закрывает реальную runtime acceptance.
