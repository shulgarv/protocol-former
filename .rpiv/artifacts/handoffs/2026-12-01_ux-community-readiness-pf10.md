---
date: 2026-12-01
author: Hermes
branch: main
repository: protocol-former
topic: "UX / Community Plugins readiness — checkpoint after PF-10"
status: PF01-PF10-source-automated-pass-runtime-acceptance-open
---

# Protocol Former — handoff после PF-10

Продолжение [PF-09 handoff](2026-12-01_ux-community-readiness-pf09.md). [Исходный UX-план](../plans/2026-11-30_protocol-former-ux-community-readiness.md) не переписывался. Реализован PF-10 в локальном режиме. **PF-11 не начат.** Полная [validation](../validation/2026-12-01_api-minimum-metadata-pf10.md), [scoped plan](../plans/2026-12-01_pf10-api-metadata.md), [API inventory](../research/2026-12-01_pf10-host-api-inventory.md).

## Live evidence / state

- Repo `/home/hermes/projects/protocol-former`, `main`; baseline `08da68275e4b389060bfca0d1076b4b6b076030a` clean.
- PF-10 implementation + scoped plan/inventory: **`2c42fdc98b317f62c7ff1c72a5877d0e9be3a6a2`**, local commit `fix(metadata): establish API minimum and preserve release history`.
- Этот handoff + validation — последующий docs checkpoint; final HEAD/status проверить live.
- Версия **3.7.2** прежняя. **Current source minimum теперь 1.7.2**, выбран Романом в форме по результатам inventory; это единственное согласованное изменение прежнего compatibility contract. Runtime matrix OPEN.
- Все **150** старых записей versions.json и package-lock byte-unchanged. В частности `3.7.2 → 1.5.7` остаётся исторической декларацией опубликованного релиза, не новым результатом проверки.
- No push/tag/release/install/catalog. Runtime TypeScript source не менялся в PF-10.

## PF-10 implemented / source-automated-pass

- Compiler inventory **92 production TS files / 148 resolved public-host members**, плюс ручная проверка imports/casts/nonpublic/DOM. Минимум: folder suggestions и user-trash 1.6.6; deferred load/awaitable reveal semantics 1.7.2. Не путать `AbstractInputSuggest.selectSuggestion` с `SuggestModal`; `revealLeaf` существовал до Promise-контракта 1.7.2. `TextFileView.save` публичный, cast не делает его private.
- Manifest: min 1.7.2, подтверждённые author `shulgarv` / profile URL, пустой fundingUrl удалён; donation UI неизменен. Совместимые ID/desktop-only/description сохранены.
- Shared offline validator + `check:metadata` (source) / **`check:metadata:release` (strict)**. Source допускает только явно описанный невыпущенный переход текущей версии; strict его запрещает. Tag workflow получил только strict step до существующих checks; triggers/assets/retention не менялись.
- `scripts/published-version-history.json` — frozen pre-PF10 baseline всех 150 записей. Gate и bump запрещают изменение/удаление этих записей. Future appended entries bump сохраняет, но они автоматически не попадают в frozen snapshot.
- Actual version-bump CLI проверен в scratch fixtures: valid/prerelease/idempotent carry-forward, validation до двух writes, absent/malformed target/JSON/history fail без writes. **Не запускать `npm version`/version lifecycle в checkout ради теста**: lifecycle ещё и stages реальные файлы. Новой версии/тега не было.
- EN/RU README различают source minimum, исторический релиз, runtime acceptance и strict publication gate.

## Verification

- Final parent focused **2 suites / 47 PASS**, exit 0.
- Final parent safe **check:release exit 0**, test start **14:33:50 MSK**: **1927 passed / 2 opt-in skipped**, **112 passed suites / 1 skipped**. Build/typecheck/lint/planning/consistency/agent-docs/knip/CSS/i18n green; 539 EN/RU keys, 11 commands in both READMEs.
- Independent review gap воспроизведён RED (3 FAIL), исправлен full-history snapshot check; final independent remediation **43/43 PASS**, no concrete blocker. Parent **600** exhaustive history change/delete/source/strict assertions PASS.
- Source metadata CLI exit 0. **Strict metadata CLI намеренно exit 1** на текущем невыпущенном переходе: history/source minimum отличаются. Это ожидаемый блок публикации, а не повод переписывать history/делать unauthorized bump. Synthetic future-release fixture passes strict.
- Direct historical 1.7.2 typecheck blocked by lifecycle scan cap (`_tsc.js` >1 MiB), не обойдён и не засчитан. Обычный repository build passed с установленными types 1.12.3; это другая проверка.
- Source после final gate не менялся. Docs-only checkpoint проверять planning/agent-docs/diff, не объявлять новым runtime test.

## Все прежние контракты / ограничения сохранить

- PF-01—PF-09 contracts из предыдущего handoff остаются обязательными: bound-note atomic output/recovery; dirty/in-flight close guard; raw editor snapshots/readonly; frozen Library identity/GET recovery/validated PR URL; existing-before-create picker; completed storage Apply с queue/save-unknown/rebuild/namespace recovery safety; editor focus/child-dialog ownership; opt-in no-overwrite synthetic demo и guarded async guidance lifecycle. **Никакого clinical autosave**.
- **Только локальные changes/commits; no push/tag/release/install/catalog** до отдельной просьбы Романа.
- Не читать/менять реальные working/personal vaults ради тестов; только synthetic fixtures. Не задавать opt-in protocol repro path, не обращаться к production transport ради проверки.
- Каждый build/test: **`OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`**; `.env` не читать/печатать. Production flag не гарантия no-copy.
- Не менять backend/web siblings, production, retention, system/Hermes configuration/другие профили. Не менять `.rp.json`, `radiprotocol`, `.radiprotocol/`, command/view IDs.
- **Retention не решён**: workflow удаляет old releases/tags, оставляя 3; policy не менялась, workflow не запускать без отдельного решения. Зелёный source check не authorization.
- Clinical drafts/answers/conclusion не писать в settings/workspace/logs/recovery и не отправлять patient data API/LLM.
- Native synthetic Obsidian install/run требует отдельного scoped authorization. Minimum 1.7.2 / current stable UI matrix, keyboard/render/focus/SuggestModal ordering/screen-reader/themes/narrow/multi-editor/sync OPEN. **Каталог readiness не заявлять.**

## Следующий этап — PF-11

1. Live status/HEAD/guidance + этот handoff/validation; no pull/reset.
2. PF-11: определить фактически bundled runtime dependencies/transitives и точные original licenses/notices; не путать dev-only dependency audit с распространяемым кодом.
3. Воспроизводимый banner в реально устанавливаемом main.js + читаемый THIRD-PARTY-NOTICES; тест/gate проверяет готовый bundle после сборки и падает при удалении notices. Generated assets не редактировать руками. Dependencies массово не обновлять.
4. Сохранить новый source minimum и frozen history; `check:metadata:release` всё ещё намеренно fail до отдельного разрешённого version bump. Не пытаться сделать strict gate зелёным в PF-11 изменением истории.
5. Потом PF-12 local readiness (retention gate отдельно) и PF-13 actual native acceptance. Publication отдельно.

Фраза продолжения: «Продолжим ProtocolFormer по UX-плану с PF-11. Прочитай последний handoff и сохрани прежние ограничения».

## Завершение сессии по просьбе Романа

01.12.2026 в 17:29 MSK Роман попросил сохранить контекст и продолжить в новой сессии. Работа приостановлена; PF-11 не начат, фонового продолжения нет.

Перед closing docs дополнением live-проверка: `main`, HEAD `7abc62645a7eb32f7357181a774dc316c8979dd7`, рабочее дерево чистое. После финального PF-10 gate source не менялся. Этот handoff, validation, API inventory и исходный UX-план остаются точкой входа. Дополнение — отдельный локальный docs commit; final HEAD смотреть live и в Mnemosyne task progress `radiprotocol-plugin`. Все ограничения выше сохраняются; checkpoint не новая авторизация на внешние действия.
