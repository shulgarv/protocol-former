---
date: 2026-12-01
author: Hermes
branch: main
repository: protocol-former
topic: "PF-12 approved retention and session close"
status: paused-owner-request-PF12-complete-local-PF13-native-open
---

# Protocol Former — закрытие сессии после PF-12 и retention

**Актуальная точка входа.** Дополняет [предыдущий PF-12 handoff](2026-12-01_ux-community-readiness-pf12.md) и заменяет его утверждения о нерешённом retention. [Исходный UX-план](../plans/2026-11-30_protocol-former-ux-community-readiness.md) не переписывался. [Новая validation](../validation/2026-12-01_retain-all-stable-pf12.md), [scoped plan](../plans/2026-12-01_pf12-retain-all-stable.md).

## Решение Романа / остановка

01.12.2026 Роман явно попросил сохранять **все stable releases, теги и assets без удаления**, затем сохранить контекст и завершить сессию. Политика реализована локально и проверена. **Работа остановлена; фонового продолжения нет.** Не начинать PF-13, push или публикацию до нового запроса/нужного отдельного разрешения.

## Репозиторий / изменения

- `/home/hermes/projects/protocol-former`, `main`. Baseline `7563f256e4b4365e965d01aa1eab19123081b6e6`, clean.
- Retention implementation **`4611e328cf7578ea7f8832cd5249701dfa656f79`** (`fix(release): retain all stable releases tags and assets`). Этот handoff/validation — последующий docs commit; final HEAD/status проверить live и в task progress `radiprotocol-plugin`.
- Полностью убран keep-three prune step вместе с release/tag deletion и fallback ref deletion.
- Publisher `softprops/action-gh-release@v2` получает **`overwrite_files: false`**: existing assets не удаляются/не перезагружаются при rerun. Parent + independent review сверили actual upstream source. Сохранены три assets, прежние triggers/permissions и строгие metadata/source checks.
- Safe workflow fingerprint **`71e4409088baa38d36e61d35b6b16d8152b550ab49938f2dc85a2dfa5e867574`**. Unknown/missing/changed workflow fails both source readiness and strict preflight; actual semantic review обязателен перед изменением hash. Existing check:release выполняет это до publisher.
- README en/ru, [RELEASE_READINESS.md](../../../RELEASE_READINESS.md) и guidance отражают утверждённую политику. [COMMUNITY_LISTING_DRAFT.md](../../../COMMUNITY_LISTING_DRAFT.md) остаётся неотправленным черновиком.
- **Ничего не pushed:** remote workflow этой сессией не изменён и не запускался. Политика начнёт применяться в GitHub pipeline после отдельно разрешённого push. Stable artifacts исторически не удалялись/не восстанавливались этой работой.

## Проверки

- Final safe **check:release exit0**, suite start **18:58:42 MSK**: **2005 PASS / 2 opt-in skipped**, **114 passed suites / 1 skipped**. Build/typecheck/lint/planning/consistency/agent-docs/knip/CSS/i18n/notices/readiness green; 539 locale keys, 11 documented commands.
- Parent focused readiness+metadata **2 suites / 93 PASS**; independent readiness **50 PASS**, bounded read-only review без concrete blocker.
- Actual workflow parsed: **7 steps**, three exact assets, overwrite false, no prune. Retention regressions reject restored deletion/overwrite true/comment drift in both modes without fixture mutation.
- Real checkout: local readiness exit0, retention verified. Strict publication **expected exit1 only for source version/minimum mismatch**; strict metadata expected exit1. Native acceptance OPEN отдельно; synthetic future metadata может дать technical preflight exit0 без разрешения публикации.
- Version **3.7.2**, source minimum **1.7.2**. package-lock, manifest, все **150** historical mappings и frozen history byte-unchanged. main.js **623997 bytes**, SHA-256 `b7794a9e10666a8eb681474504fa761d7129ef7df36c87d6511bb3062e4072d2`; runtime код не менялся. Source после full gate не менялся; docs checks — не новый runtime test.

## Границы гарантии / история

- Approved policy: **сохранять все stable releases/exact tags/assets бессрочно**, не вводить автоматический pruning/overwrite. Любое исключение, retag, восстановление истории или новое изменение retention требует отдельного scoped решения. Это НЕ разрешение push/tag/release/install.
- No-overwrite пропускает existing asset, но не доказывает совпадение с новой сборкой: будущему релизу нужен readback публичных байтов. Upstream может очищать пустые transient duplicate drafts; сохранение published stable не обещает сохранность всех временных drafts. Moving action @v2 fingerprint локального YAML не фиксирует. Immutable settings/backup/admin-proof guarantee не добавлялись.
- [Ранний read-only audit](../research/2026-12-01_pf12-release-history.md), [150-row JSON](../research/2026-12-01_pf12-release-availability.json): snapshot 01.12.2026 15:27:50–51 UTC — 3 stable exact releases/tags3.7.0/1/2,147 mappings без public exact artifacts. Причина отсутствия не доказана; asset metadata не downloaded bytes; все declared historical minima1.5.7 не native certification. Аудит/proposal сохранён как pre-change evidence; нерешённый статус policy из него больше не актуален.

## Сохраняемые ограничения

- **Local only; no push/tag/release/install/catalog** до отдельной просьбы Романа. Не выбирать bump и не переписывать history ради green.
- Каждый build/test: **`OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`**; `.env` не читать/печатать. Не читать реальные working/personal vaults; synthetic fixtures only; production Library transport не использовать.
- Не менять backend/web siblings, production, system/Hermes config/другие профили; не менять `.rp.json`, `radiprotocol`, `.radiprotocol/`, command/view IDs. Retention — только уже одобренное и завершённое local исключение, не открытый scope будущих изменений.
- Все PF01–PF11 контракты сохраняются: bound-note atomic output/recovery; dirty/in-flight close guard; raw snapshots/readonly; frozen Library identity/GET recovery/validated PR URL; existing-before-create picker; completed storage Apply/queue/save-unknown/rebuild/namespace safety; focus/child ownership; opt-in/no-overwrite demo/guarded async lifecycle; complete bundled notices/fresh watch validation.
- **Никакого clinical autosave**: clinical drafts/answers/conclusion не писать в settings/workspace/logs/recovery, patient data не отправлять API/LLM.
- PF-13 native minimum1.7.2/current stable UI, keyboard/focus/SuggestModal/screen reader/themes/narrow/multi-editor/sync OPEN. Synthetic Obsidian install/run требует отдельного scoped разрешения. Direct historical minimum tsc блокировался lifecycle scan cap; не обходить. **Каталог readiness не заявлять.**

## Следующая сессия

1. Live status/HEAD/guidance + этот handoff/validation; no automatic pull/reset.
2. Retention **уже решён**; не просить выбрать keep-three/keep-all заново и не повторять реализацию. Сохранять keep-all-stable/no-overwrite.
3. Следующий незавершённый этап — **PF-13 native acceptance**. Сначала согласовать install/run scope для отдельного synthetic vault на minimum/current stable; старое разрешение local tests не разрешает installation/native host. Далее matrix в root checklist, если явно разрешено.
4. Версия/push/release/public-artifact readback/catalogue account/submission остаются отдельными этапами. Official rules/public history перечитать перед фактической подготовкой публикации, а не утверждать готовность по automated gate.

Фраза продолжения: «Продолжим ProtocolFormer с PF-13. Прочитай последний handoff; retention уже согласован — сохраняем все stable releases. Сначала согласуем scope синтетической native-проверки». До нового запроса работы не продолжать.
