---
date: 2026-12-01
author: Hermes
branch: main
repository: protocol-former
topic: "UX / Community Plugins readiness — checkpoint after PF-12 local scope"
status: PF01-PF12-local-source-automated-pass-publication-blocked-native-acceptance-open
---

# Protocol Former — handoff после локальной части PF-12

Продолжение [PF-11](2026-12-01_ux-community-readiness-pf11.md). [Исходный UX-план](../plans/2026-11-30_protocol-former-ux-community-readiness.md) сохранён без переписывания. **PF-12 local/source/automated реализован; retention не изменён; PF-13 native acceptance не начат.** [Validation](../validation/2026-12-01_release-readiness-pf12.md), [scoped plan](../plans/2026-12-01_pf12-release-readiness.md).

## Live state / entry points

- Repo `/home/hermes/projects/protocol-former`, `main`; baseline `9a41e489d49280d34a465acde4eca03eaed3c044` clean.
- Implementation commit **`fa4c1bc0a07ac4779e039d1c825c2ce25e1b1a1b`** (`feat(build): add local release-readiness preflight and checklist`). Этот handoff/validation — последующий docs checkpoint; final HEAD/status проверить live.
- Версия **3.7.2**, source minimum **1.7.2**. package-lock, manifest, все **150** historical mappings, frozen history и release workflow **byte-unchanged**.
- Root docs: [RELEASE_READINESS.md](../../../RELEASE_READINESS.md), [COMMUNITY_LISTING_DRAFT.md](../../../COMMUNITY_LISTING_DRAFT.md). Размещение в корне сохраняет существующий запрет README docs/ ссылок; consistency script не меняли.

## Что реализовано

- Read-only/offline `check:readiness`: source metadata, непустые regular assets + SHA-256, реальный PF-11 notices/report verifier, наличие API-evidence/лицензии/checklist/EN-RU disclosures. Включён в конец `check:release`.
- Отдельный `check:publication`: strict metadata + stable x.y.z + unresolved retention gate. **Сейчас ожидаемо exit 1.** В local mode prerequisites PASS не скрывает publication BLOCKED/native OPEN.
- Current unsafe workflow hash явно blocked; unknown/changed workflow bytes также не становятся одобрением. Пересмотр hash-контракта только внутри отдельно разрешённой retention implementation/review, не ради green.
- **Это локальный preflight, не remote trigger interlock.** Workflow не изменён, после будущей успешной публикации всё ещё удаляет старые releases/tags. Теги не отправлять.
- README en/ru: offline/local функции, optional registry endpoints, публичный POST package/metadata/requestId, GET-сверка и GitHub PR, запрет patient data; не выдуманы гарантии external server privacy. Listing draft не применён к manifest и не отправлен.

## Read-only release-history findings

- Полный [audit/proposal](../research/2026-12-01_pf12-release-history.md) и [JSON evidence](../research/2026-12-01_pf12-release-availability.json). Public GET snapshot **01.12.2026 15:27:50–51 UTC**; полная пагинация подтверждена, parent сверил raw pages и **150/150** rows.
- Доступны **3** exact public tags/stable releases: **3.7.0, 3.7.1, 3.7.2**, у всех API показывает три nonempty uploaded assets. **147** mappings без public exact tag/release; причина отсутствия не доказана. Ничего не восстанавливали/удаляли и историю не исправляли.
- Все historical minima 1.5.7; newest declaration-eligible complete public point **3.7.2**. Это metadata-selection, не native compatibility. Asset metadata не доказывает downloaded bytes; этот audit assets не скачивал.
- Предложение Роману: **сохранять все stable releases/tags/assets, без автоматического удаления; versions.json append-only**. Предложение НЕ реализовано и не является согласием владельца.
- Официальные правила reread 01.12.2026: submission через community.obsidian.md с Obsidian↔GitHub linking; stable x.y.z/exact tag, точный committed default-branch manifest и публичные assets обязательны. Account flow/ID-name uniqueness не проверяли.

## Fresh verification

- Final safe **check:release exit 0**, suite start **18:45:40 MSK**, **2001 PASS / 2 opt-in skipped**, **114 passed suites / 1 skipped**. Build/typecheck/lint/planning/consistency/agent-docs/knip/CSS/i18n/notices/readiness green; 539 locale keys, 11 documented commands.
- Final focused **4 suites / 121 PASS**, exit 0 (18:43:58 MSK). Standalone new readiness suite **46 PASS** (18:47:00 MSK).
- Real checkout: local readiness exit0; strict publication expected exit1 (version/minimum + retention); strict metadata expected exit1. Не переписывать history/версию ради green.
- Independent bounded read-only review: конкретных блокеров не нашёл. Parent добавил malformed-input regressions и directory/symlink snapshot coverage.
- Intermediate failures честно сохранены в validation: docs/ blanket prohibition → root-level docs; один 5s fixture timeout → 20s только этой real-process suite; focused + full повторно прошли. Existing Vite future-loader warning non-failing.
- main.js **623997 bytes**, SHA-256 `b7794a9e10666a8eb681474504fa761d7129ef7df36c87d6511bb3062e4072d2`; PF-11 runtime bundle не изменился. Source после final full gate не менялся; closing docs — не новый runtime test.

## Обязательные ограничения / контракты

- **Только локальные changes/commits; no push/tag/release/install/catalog** до отдельной просьбы Романа.
- Не читать/менять реальные working/personal vaults ради тестов; только synthetic fixtures. Не задавать opt-in protocol repro path, не обращаться к production Library transport.
- Каждый build/test: **`OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`**; `.env` не читать/печатать. Production сам по себе copying не отключает.
- Не менять backend/web siblings, production, retention, system/Hermes config/другие профили; не менять `.rp.json`, `radiprotocol`, `.radiprotocol/`, command/view IDs.
- Все PF01–PF11 контракты сохраняются: bound-note atomic output/recovery; dirty/in-flight close guard; raw editor snapshots/readonly; frozen Library identity/GET recovery/validated PR URL; existing-before-create picker; completed storage Apply с queue/save-unknown/rebuild/namespace safety; focus/child ownership; opt-in/no-overwrite synthetic demo/guarded async lifecycle; complete bundled notices/fresh watch validation.
- **Никакого clinical autosave**: clinical drafts/answers/conclusion не писать в settings/workspace/logs/recovery, patient data не отправлять API/LLM.
- **Retention не решён:** existing workflow удаляет old releases/tags, оставляя3. Не запускать его и не менять policy без отдельного решения. Зелёный check не разрешение публикации.
- Native synthetic Obsidian install/run требует отдельного scoped authorization. Minimum1.7.2/current stable UI, keyboard/focus/SuggestModal/screen reader/themes/narrow/multi-editor/sync OPEN. **Каталог readiness не заявлять.** Direct historical minimum tsc блокировался lifecycle scan cap; не обходить и не засчитывать обычный build как ту проверку.

## Следующий этап

1. Live status/HEAD/guidance + этот handoff/validation; no pull/reset.
2. Раздельно получить решение Романа по retention (recommended keep-all-stable) и разрешение на **PF-13 native acceptance в отдельном synthetic vault**. Текущий запрос этого не разрешал; native/install не начинать автоматически.
3. Если retention implementation отдельно разрешена: проверить точный scope, минимально изменить workflow, заменить unresolved preflight/hash guard на reviewed tested policy; не удалять/восстанавливать исторические artifacts. Версия/push/release остаются отдельно.
4. Если native synthetic-host scope отдельно разрешён: пройти matrix из root checklist на minimum/current stable; никаких real vault/production POST. Отчёт по реальным host events отдельно от mocked tests, screen reader отдельно от keyboard. При недоступности minimum/host записать blocker.
5. Не выбирать bump, не публиковать, не логиниться/не подавать заявку по одному source gate. Перед разрешённой публикацией заново сверить official rules/public history и затем exact public bytes.

Фраза продолжения: «Продолжим ProtocolFormer: согласуем retention и синтетическую native-проверку PF-13. Прочитай последний handoff и сохрани ограничения». Эта фраза сама по себе не разрешает установку, изменение policy или публикацию.
