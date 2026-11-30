---
date: 2026-11-30T17:54:16+03:00
author: Hermes
branch: main
repository: protocol-former
topic: "UX / Community Plugins readiness — checkpoint after PF-05"
status: checkpoint-runtime-acceptance-open
---

# Protocol Former — handoff после PF-05

Заменяет [handoff PF-04](2026-11-30_ux-community-readiness-pf04.md) в части точки продолжения; ограничения не меняет. Полный [исходный UX-план](../plans/2026-11-30_protocol-former-ux-community-readiness.md) сохранён без изменений.

## Live state / commits

- `/home/hermes/projects/protocol-former`, `main`.
- Baseline этой сессии: `bd8a3142bbbaf265307a274d6e1a3244dd7e7a93`, чистое дерево.
- PF-05 implementation: **`2e3ec053fe3a07589eb3c98de7e5dffb72bf7823`**, `fix(library): validate submission PR links at every boundary`, локально.
- Этот handoff и [PF-05 validation](../validation/2026-11-30_submission-pr-url-pf05.md) оформляются отдельным docs-only commit после code gate. Точный последний HEAD проверить live; не приравнивать code hash к docs HEAD.
- Версия `3.7.2`, minimum `1.5.7` неизменны. Установленный плагин не обновлялся. Push/tag/release/подача отсутствуют.

## Завершённый локальный этап PF-05

- Общие `parseSubmissionPrUrl` / `openSubmissionPrUrl` в `src/library/submission-pr-url.ts`; использованы для POST, GET, stored receipt presentation и обоих UI openers (list + success modal). Final opener проверяет URL повторно и использует `noopener,noreferrer`.
- Политика: точный абсолютный HTTPS `github.com/{shulgarv|vegacepticon}/radiprotocol-library-backend/pull/<positive safe integer>`. Current canonical owner и old-owner redirect проверены через public GitHub API. Другие repos/hosts/Enterprise, credentials, ports, query/hash, дополнительные segments/trailing slash, whitespace/backslash/encoded/dot path repairs не разрешены. Custom registry endpoint не меняет PR allowlist. Детали/первичные ссылки — validation.
- Невалидная/отсутствующая ссылка не отменяет подтверждённый POST success: `pending` + receipt с инертным пустым URL, без нового retry. Guard принимает empty `prUrl`; прежние unsafe stored strings не удаляются и не открываются. Schema ID/version/paths не менялись, startup migration/writes/network нет. Старый reader до PF-05 с nonempty guard может не показать новые empty-link records; downgrade не проверен и backward compatibility старого reader не обещается.
- UI вместо плохой кнопки показывает безопасное EN/RU сообщение; сохраняет status/GET/done/local retention. Mutable receipt проверяется ещё раз при click.
- По замечанию независимого review добавлено восстановление пустого/небезопасного URL существующего receipt через явный валидный GET pending/closed/merged. Меняются только URL/номер, остальные receipt/frozen facts сохраняются, валидный URL не подменяется. Прежний terminal guard остаётся раньше repair; терминальная metadata не переписывается ради ссылки.
- Первое review finding подтверждено тремя RED tests, исправлено; follow-up review материальных дефектов не нашло.

## Сохраняемые предыдущие контракты

**PF-01—PF-03:** atomic bound-note writes/exact-result recovery; pending/unsubmitted/conclusion close guard; raw dirty snapshots формы узла, Save/Discard/Cancel, forced dispose, новые edits во время Save. Не возвращать autosave drafts/answers, outline или старые UX-ошибки. Подробности — previous handoffs/validation.

**PF-04:** synchronous per-request POST/GET ownership до первого await через final persist; orphan durable `sending` отображается unknown, но остаётся retry-locked до определённого явного GET. Failure/degraded/unverifiable не доказывает отсутствие PR. Только frozen retry с прежним requestId/digest/payload/registry, terminal protection, безопасный UI catch local read/schema errors. Ownership instance-local, не multi-process/multi-device lock.

**PF-08:** частичный foundation PF-03, не завершённый accessibility этап: modal layer/title IDs/Tab containment уже есть; labels, child focus, runtime/screen reader остаются открытыми.

## Проверки этой сессии

- Baseline: 4 suites / 69 PASS.
- PF-05 boundary suite до исправления: 78 failed / 5 passed.
- Финальный новый suite: **170/170 PASS**; actual service/store/view/modal с synthetic fake IO/DOM, опасные URL и final opener, old owner aliases, stored unsafe receipt, click-time mutation и GET repair без POST.
- Финальный focused: **8 suites / 265 PASS**, exit 0.
- Final safe `npm run check:release` exit 0: **1784 tests passed / 2 opt-in skipped**, 106 suites passed / 1 skipped; TypeScript/build/lint/planning/consistency/agent-docs/knip/CSS/i18n green, EN/RU **518 keys**.
- `git diff --check` exit 0. После full gate — только commits/docs, код не менялся.
- Прямой `tsc` был отклонён scan-cap guard; штатные project build и full gate прошли без изменения/обхода защиты. Vite future configLoader warning неошибочный.

Для любых tests/builds обязательно:

```bash
OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH= npm run check:release
```

Production flag сам по себе не выключает dev-vault copying. `.env` не читать/не печатать, реальный vault path не задавать.

## Неизменные ограничения

- Только локальная разработка/commits: **без push, tag, release, установки плагина и подачи в каталог**, пока Роман отдельно не попросит.
- Реальные рабочие/личные vaults не читать/не изменять ради тестов; synthetic fixtures. Отдельный runtime smoke требует явно scoped synthetic vault, не следует из зелёного gate. Production submission POST/GET ради проверки не выполнять.
- Не менять production, backend/web siblings, system/Hermes configuration, другие профили, `.rp.json`, plugin/install ID `radiprotocol`, `.radiprotocol/`, command/view IDs.
- Drafts/answers/conclusion не сохранять в settings/workspace/новые recovery files; frozen submission store не превращать в clinical autosave. Никаких реальных сведений о пациентах в API/LLM/артефактах.
- Retention отдельно не решён: release workflow удаляет старые releases/tags; workflow не запускать, policy не менять.
- Obsidian runtime acceptance PF-01—PF-05, screen-reader/themes/narrow viewport, multi-editor/sync и minimum/current stable matrix не выполнены. Не объявлять готовность к каталогу.

## Следующий этап — PF-06

1. Сверить status/branch/HEAD, guidance, этот handoff и исходный план; никаких pull/reset.
2. Исследовать `src/views/protocol-picker-modal.ts`, все picker call sites, existing runner-command tests и строки локализации.
3. RED: partial query existing protocol → Enter выбирает existing match, не create. Explicit create идёт после matches; no results/empty query остаются доступны с клавиатуры.
4. Во время запуска показать относительный путь второй строкой для одинаковых имён; сохранить library badge/readonly semantics. Не вводить MRU/favorites или новую сортировку без необходимости.
5. Focused/full safe gate + independent review, отдельный локальный checkpoint. Затем PF-07 и остаток PF-08/PF-09 в исходном порядке; PF-10—PF-12 и реальный PF-13 остаются впереди.

Фраза продолжения:

> Продолжим ProtocolFormer по UX-плану с PF-06. Прочитай последний handoff и сохрани прежние ограничения.

Это продолжение локальной разработки, не разрешение на публикацию/установку/retention.
