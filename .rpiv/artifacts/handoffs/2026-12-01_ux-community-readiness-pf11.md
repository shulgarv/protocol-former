---
date: 2026-12-01
author: Hermes
branch: main
repository: protocol-former
topic: "UX / Community Plugins readiness — checkpoint after PF-11"
status: PF01-PF11-source-automated-pass-runtime-acceptance-open
---

# Protocol Former — handoff после PF-11

Продолжение [PF-10](2026-12-01_ux-community-readiness-pf10.md). [Исходный UX-план](../plans/2026-11-30_protocol-former-ux-community-readiness.md) сохранён без переписывания. **PF-11 реализован локально; PF-12 не начат.** Полная [validation](../validation/2026-12-01_bundled-notices-pf11.md), [scoped plan](../plans/2026-12-01_pf11-bundled-notices.md).

## Live state / changes

- Repo `/home/hermes/projects/protocol-former`, `main`; baseline `cfd2d08076c5a7ef3d597688e4810e7bf314f2a7` clean.
- PF-11 implementation commit **`e7d1c177ffd6fc6b9a3307724317b139a7420849`** (`fix(build): preserve bundled third-party license notices`). Этот handoff/validation — последующий docs checkpoint; final HEAD/status проверить live.
- Версия **3.7.2**, source minimum **1.7.2**. package-lock, manifest, все **150** historical mappings, frozen history и release workflow **byte-unchanged**.
- `check:metadata:release` намеренно exit 1 до отдельно разрешённой новой версии; source check допускает только documented transition. Историю не переписывать ради green.

## PF-11 source/automated PASS

- Реальный esbuild metafile: lodash4.18.1 / 240 inputs, graphlib2.1.8 / 20, dagre0.8.5 / 30, async-mutex0.5.0 / 1. Host modules external. Microsoft __awaiter уже встроен в async-mutex, поэтому включён original 0BSD notice tslib2.4.0 без выдуманного отдельного metafile input.
- Включены полные original notices, включая **дополнительный BSD-3-Clause header graphlib/index.js** и Underscore attribution в lodash/LICENSE.
- `scripts/third-party-notices.json` — reviewed versions/license-source SHA-256 inventory; `THIRD-PARTY-NOTICES.md` детерминированно генерируется `npm run notices:generate` и полностью встраивается banner-ом в **реальный main.js**. Generated assets руками не менять.
- `npm run check:notices` проверяет on-disk bundle + readable copy + реальный generated `.bundle-notices.json`, связанный с exact bundle hash. Gate включён в существующий check:release. Report ignored/local only, не четвёртый устанавливаемый asset и не cryptographic signature/source-freshness guarantee.
- Build onEnd проверяет actual roots и fresh notices/version/license sources **до CSS/dev-copy**; unknown/nested/scoped packages fail. Watch не доверяет startup-cached metadata после drift; changed banner требует restart. При onEnd fail может остаться local output, но успешной сборки/report/copy нет.
- Dependencies не обновлялись; workflow/retention не менялись. Лицензионная проверка не юридическое одобрение и не каталог acceptance.

## Fresh verification

- Parent final safe **check:release exit 0**, suite start **18:14:20 MSK**, **1955 passed / 2 opt-in skipped**, **113 passed suites / 1 skipped**. Build/typecheck/lint/planning/consistency/agent-docs/knip/CSS/i18n/notices green; 539 locale keys, 11 documented commands.
- Parent final focused **3 suites / 75 PASS**, exit 0 (18:15:24 MSK).
- Independent scope audit нашёл graphlib BSD header; parent verified/included. Independent implementation review reproduced watch-cache drift; fixed + regression tests. Final independent remediation **2 suites / 32 PASS**, no concrete blocker in bounded scope.
- Tests execute actual production/minified and bounded dev-watch builds in scratch; removed/partial/tampered notices and unknown packages reject; repeated build/doc/report byte-equal; node --check passes.
- main.js **623997 bytes**, SHA-256 `b7794a9e10666a8eb681474504fa761d7129ef7df36c87d6511bb3062e4072d2`.
- Existing harmless Vite future-loader warning only. Source unchanged after final full gate. Closing docs checks не новый runtime test.

## Обязательные ограничения / контракты

- **Только локальные changes/commits; no push/tag/release/install/catalog** до отдельной просьбы Романа.
- Не читать/менять реальные working/personal vaults ради тестов; только synthetic fixtures. Не задавать opt-in protocol repro path, не обращаться к production transport.
- Каждый build/test: **`OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`**; `.env` не читать/печатать. Production сам по себе не отключает copying.
- Не менять backend/web siblings, production, retention, system/Hermes config/другие профили; не менять `.rp.json`, `radiprotocol`, `.radiprotocol/`, command/view IDs.
- Все PF01–PF10 контракты остаются: bound-note atomic output/recovery; dirty/in-flight close guard; raw editor snapshots/readonly; frozen Library identity/GET recovery/validated PR URL; existing-before-create picker; completed storage Apply с queue/save-unknown/rebuild/namespace safety; focus/child ownership; opt-in/no-overwrite synthetic demo и guarded async guidance lifecycle. **Никакого clinical autosave**.
- Clinical drafts/answers/conclusion не писать в settings/workspace/logs/recovery и не отправлять patient data API/LLM.
- **Retention не решён:** существующий workflow удаляет old releases/tags, оставляя 3. Не запускать его и не менять policy без отдельного решения. Зелёный check не разрешение публикации.
- Native synthetic Obsidian install/run требует отдельного scoped authorization. Minimum1.7.2/current stable UI, keyboard/focus/SuggestModal ordering/screen-reader/themes/narrow/multi-editor/sync OPEN. **Каталог readiness не заявлять.** Direct historical 1.7.2 tsc прежде блокировался lifecycle scan cap, не обходить и не засчитывать обычный build как ту проверку.

## Следующий этап — PF-12 (локальная часть)

1. Live status/HEAD/guidance + этот handoff/validation; no pull/reset.
2. Сверить PF-12 исходного плана с текущим metadata gate, notices gate и release workflow. Добавить scoped local release-readiness/checklist и явные publication blockers; не смешивать source-check:release с реальной готовностью публикации.
3. Отдельно разобрать исторические versions/release availability read-only и предложить Роману конкретный retention-контракт. Не менять retention и не восстанавливать/удалять releases/tags автоматически; никаких внешних writes.
4. Актуальные официальные требования каталога перечитать при подготовке submission; draft/checklist не заявка.
5. PF-13 actual native acceptance и публикация — отдельные разрешённые этапы, не заявлять завершёнными по mocked/automated tests.

Фраза продолжения: «Продолжим ProtocolFormer по UX-плану с PF-12. Прочитай последний handoff и сохрани прежние ограничения».

## Завершение сессии по просьбе Романа

01.12.2026 в 18:19 MSK Роман попросил сохранить всё необходимое для продолжения в новой сессии. Работа приостановлена; **PF-12 не начинать до нового запроса**, фонового продолжения нет.

Перед closing docs дополнением live-проверка: `main`, HEAD `371e9594ef0e1d0cb0d88bccf60baecb02989301`, рабочее дерево чистое. Исходники после final PF-11 gate не менялись. Этот handoff, связанная validation и исходный UX-план — точка входа для новой сессии. Closing note — отдельный локальный docs commit; final HEAD смотреть live и в Mnemosyne task progress `radiprotocol-plugin`. Все ограничения выше сохраняются; сохранение контекста не разрешает публикацию, установку или изменение retention.
