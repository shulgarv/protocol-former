---
date: 2026-12-01
author: Hermes
branch: main
repository: protocol-former
topic: "UX / Community Plugins readiness — checkpoint after PF-09"
status: PF01-PF09-automated-pass-runtime-acceptance-open
---

# Protocol Former — handoff после PF-09

Продолжение [PF-08 handoff](2026-11-30_ux-community-readiness-pf08.md). [Исходный UX-план](../plans/2026-11-30_protocol-former-ux-community-readiness.md) не менялся. Реализован только следующий этап PF-09 по прямой просьбе Романа; PF-10 ещё не начат.

## State / evidence

- Repo `/home/hermes/projects/protocol-former`, `main`; baseline `3961e91e90ef088d5c1653aef4e5bacfdfa16f69` clean.
- PF-09 code + scoped plan: **`a5075d2caf2033f1383b00bcb882d7ab3e3233ac`**, локальный commit `feat(onboarding): add actionable protocol start guidance and offline demo`.
- Этот handoff + [validation](../validation/2026-12-01_first-result-pf09.md) — последующий docs checkpoint; точный final HEAD/status проверить live.
- Версия `3.7.2`, declared minimum `1.5.7` неизменны. No push/tag/release/install/catalog.

## PF-09 implemented / automated-pass

- Run без Markdown-цели: стандартное окно с выбором/открытием существующей заметки или добровольным созданием/открытием отмеченной демозаметки.
- Папка не задана: настройки + видимый ручной маршрут и Try again. Пустая папка: demo, создание через существующий editor picker, настройки/retry, явное открытие Library. Никаких автоматических файлов/сети.
- У настроенного пользователя Run сохраняет прямой picker. Отдельная команда **Try demo protocol** (`try-demo-protocol`) и локализованная кнопка в меню доступны независимо от наличия протоколов.
- Demo: только synthetic EN/RU content, без клинических рекомендаций/ресурсов. `Protocol Former demo.rp.json` в настроенной папке; `Protocol Former demo.md` в корне только по отдельному действию. `Vault.create` без overwrite; фиксированные ID/marker, reuse edited recognized file, unrelated collision fail, concurrent creation lock. Не создавать demo через `ProtocolDocumentStore.create/write`: они могут overwrite.
- Target object и root проверяются вокруг awaited создания, другая активная заметка не подставляется. Guidance owned by plugin и закрывается при replacement/unload; child-picker Promise удерживает action busy до callback/openFile завершения. Create-editor lookup получает live guard, но subsequent picker callbacks не зависят от уже закрытой guidance.
- EN/RU README короткий маршрут до первого текста; реальные screenshots не придумывались.

## Verification

- Final parent focused: **6 suites / 62 PASS**, exit 0.
- Final parent safe **check:release exit 0**, test start **13:44:52 MSK**: **1884 passed / 2 opt-in skipped**, **111 passed suites / 1 skipped**. Build/TypeScript/lint/planning/consistency/agent-docs/knip/CSS/i18n green, **539 EN/RU keys**, 11 commands documented both READMEs.
- Independent review выявило lifecycle gaps; все воспроизведены RED и исправлены. Final remediation review **2 suites / 19 PASS**, без дефекта в исправленной границе. Diff checks clean. После final gate source не менялся.
- Runtime acceptance не закрыта: in-memory vault/DOM tests и реальный parser/runner/output pipeline не доказывают Obsidian insertion/focus/sync. Child SuggestModal close-before-selection порядок — проверенное условие double, не факт host runtime.
- `App.setting.open/openTabById` — только capability-checked nonpublic convenience; видимые ручные инструкции — fallback. Учесть в PF-10 API inventory.

## Сохранить прежние контракты / ограничения

Контракты PF-01—PF-08 из предыдущего handoff остаются обязательными: bound-note atomic output/recovery, dirty/in-flight close guard, raw form snapshots и readonly guards, frozen Library identity/GET recovery/validated PR URL, safe existing-before-create picker, completed storage Apply с queue/save-unknown/rebuild/recovery namespace safety, editor focus/child-dialog ownership. Никакого clinical autosave.

- **Только локальные изменения и commits. Без push/tag/release/install/catalog**, пока Роман отдельно не попросит.
- Не читать/менять реальные working/personal vaults ради тестов. Только synthetic fixtures. Не задавать opt-in protocol repro path и не обращаться к production transport ради проверки.
- Каждый build/test: **`OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`**; `.env` не читать/печатать. Не полагаться на production flag для no-copy.
- Не менять backend/web siblings, production, retention, system/Hermes configuration и другие профили. Не менять `.rp.json`, plugin/install ID `radiprotocol`, `.radiprotocol/`, существующие command/view IDs.
- Retention отдельно не решён: workflow удаляет old releases/tags; **не запускать и policy не менять**.
- Не сохранять clinical drafts/answers/conclusion в settings/workspace/logs/recovery и не отправлять patient data API/LLM.
- Реальный synthetic Obsidian install/run требует отдельного scoped authorization. PF-01—PF-09 native UI/keyboard/render/focus/screen-reader/themes/narrow/multi-editor/sync, minimum/current stable matrix открыты. **Готовность к каталогу не заявлять.**

## Следующий этап — PF-10

1. Live status/HEAD/guidance + этот handoff/validation. Никаких pull/reset.
2. Сверить PF-10 исходного плана с текущим API usage: PF-01 `Vault.process`/editor boundaries, folder suggest `super.selectSuggestion`, sidebar deferred/ephemeral/lifecycle calls, PF-09 configDir/Modal/SuggestModal и optional settings fallback. Реестр API → официальный источник/версия появления → fallback.
3. Проверить `manifest.json`, `versions.json`, `version-bump.mjs`, подтверждённые author metadata/fundingUrl. Не переписывать historical minimum и автоматически управляемую version.
4. Решение о честном minimum опереть на полный inventory; отдельно обсудить consequential compatibility choice. Не повышать latest stable механически. Runtime minimum/current без реального запуска считать открытым.
5. Затем PF-11 notices, PF-12 local readiness (retention gate отдельно), PF-13 actual UI acceptance. Публикация — отдельная просьба.

Фраза продолжения: «Продолжим ProtocolFormer по UX-плану с PF-10. Прочитай последний handoff и сохрани прежние ограничения».

## Завершение сессии по просьбе Романа

01.12.2026 в 14:09 MSK Роман попросил сохранить всё необходимое и продолжить в свежей сессии. Работа приостановлена; PF-10 не начат, фонового продолжения нет.

Перед closing docs дополнением live-проверка: `main`, HEAD `b398fd3347304cccfbf3c5a8d428a6aff0a8556a`, рабочее дерево чистое. Source после финального PF-09 gate не менялся. Этот handoff, связанный validation и исходный UX-план остаются точкой входа; дополнение оформляется отдельным локальным docs commit. Финальный HEAD смотреть live и в Mnemosyne task progress `radiprotocol-plugin`. Все ограничения выше сохраняются; checkpoint не новая авторизация на внешние действия.
