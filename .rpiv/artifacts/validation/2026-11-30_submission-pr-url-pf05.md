---
date: 2026-11-30T17:54:16+03:00
author: Hermes
branch: main
repository: protocol-former
topic: "UX readiness PF-05: submission PR URL trust boundary"
status: implemented-with-runtime-acceptance-open
verdict: automated-pass-runtime-unverified
---

# PF-05 — единая проверка PR-ссылок

## Область и исходная точка

По запросу Романа продолжена локальная реализация исходного [UX-плана](../plans/2026-11-30_protocol-former-ux-community-readiness.md), только PF-05. Прочитаны [handoff PF-04](../handoffs/2026-11-30_ux-community-readiness-pf04.md), linked validation, project guidance и реальные call sites. Live baseline: `main`, `bd8a3142bbbaf265307a274d6e1a3244dd7e7a93`, чистое дерево.

Код: **`2e3ec053fe3a07589eb3c98de7e5dffb72bf7823`**, `fix(library): validate submission PR links at every boundary`, только локальный commit. После code commit — docs-only validation/handoff, последний HEAD проверять live.

Версия `3.7.2`, minimum `1.5.7`, plugin ID `radiprotocol`, `.rp.json`, roots и retention не изменены. Push/tag/release/установка/подача не выполнялись. Реальные vaults, backend/web checkouts и system/Hermes configuration не читались/не менялись ради проверки. Все submission POST/GET — injected fakes; обращения к production registry не выполнялись. Единственное внешнее исследование — чтение публичных GitHub metadata/source.

## Первичные свидетельства и trust policy

- [GitHub API: прежний repository address](https://api.github.com/repos/vegacepticon/radiprotocol-library-backend) при чтении вернул canonical `full_name: shulgarv/radiprotocol-library-backend`, `html_url: https://github.com/shulgarv/radiprotocol-library-backend`, default branch `main`, archived false.
- Публичный [submit source](https://github.com/shulgarv/radiprotocol-library-backend/blob/main/functions/api/submit.ts) возвращает PR `html_url` из GitHub. Это проверка публичного source/repository identity, не proof текущей deployed backend configuration.
- Разрешены только точные абсолютные `https://github.com/{shulgarv|vegacepticon}/radiprotocol-library-backend/pull/<positive safe integer>` (case-insensitive spelling). Старый owner разрешён для существующих receipts по подтверждённому GitHub redirect.
- Query/hash, дополнительные segments/trailing slash, credentials (включая пустое userinfo), явные ports (даже 443), whitespace/control chars, backslashes, encoded/dot path segments, иной host/repo/owner и нестандартные schemes не принимаются. Никакого исправления/нормализации malformed input.
- Custom registry base URL не расширяет allowlist PR URLs. Enterprise, другой GitHub repo или новый owner требуют отдельной проверенной policy; автоматического discovery/доверия серверному allowlist нет.
- Это усиление границы доверия, не утверждение доказанной эксплуатации. Валидная ссылка не доказывает авторство/принадлежность PR requestId или package.

## Реализация

1. `src/library/submission-pr-url.ts`: общий `parseSubmissionPrUrl(unknown)` и `openSubmissionPrUrl(unknown)`. Raw exact match до URL parser; положительный safe integer; final opener повторяет проверку непосредственно перед `window.open(..., '_blank', 'noopener,noreferrer')`.
2. POST и GET в `submission-client.ts` используют общий validator. Невалидная строка из сети превращается в инертный `''`; POST `200 + ok:true + requestId` остаётся подтверждённым успехом даже при плохом/отсутствующем URL. Состояние остаётся `pending` с receipt, а не `failed`/доступный retry. Остальные wire facts не теряются из-за URL.
3. `SubmissionReceipt.prUrl` остаётся строкой; guard теперь допускает пустую строку как отсутствие разрешённой ссылки. Schema ID/version/paths не менялись, startup migration нет. Старые unsafe nonempty строки остаются данными receipt; их нельзя считать разрешённым адресом по одному лишь shape guard. Откат к старому коду с прежним nonempty guard не проверен: он может пропускать новые empty-link records в списке; backward compatibility старого reader не обещается.
4. И список «Мои заявки», и success modal проверяют ссылку при render; invalid/missing показывает безопасное EN/RU объяснение вместо кнопки. В списке сохранены исходный status, GET/retention actions и ограничения retry. Handler перечитывает mutable receipt URL и вызывает общий final opener; изменение URL после render не обходит проверку.
5. Явный GET pending/closed/merged может восстановить пустую/небезопасную ссылку существующего receipt из валидного remote URL. Меняются только URL и соответствующий номер; остальные receipt facts, frozen payload/digest/requestId/registryKey сохраняются. Валидный существующий URL не заменяется. Прежний terminal guard расположен раньше и не ослаблен: published/rejected и несовместимый approved result остаются неизменными. Сверка терминальной записи не обещает починку её metadata.
6. Новый locale key `library.submissionPrUnavailable`; EN/RU parity. CSS и dependencies не менялись. Старые generic `github.com/o/r` success fixtures заменены ожидаемым repository; coverage PF-04 сохранён.

## TDD / независимое review

- Baseline до изменений: 4 suites / **69 tests PASS** (client/status/model/recovery), exit 0.
- Новый boundary suite сначала использовал существующие parser/service/view/modal classes, без отсутствующего validator import: **78 failed / 5 passed**, exit 1. Подтвердил unsafe opener, непроверенные GET URL и потерю confirmed POST outcome при плохом URL.
- После реализации два existing tests упали из-за generic success-fixtures `github.com/o/r`; fixtures приведены к текущему repository, focused 8 suites / 219 tests PASS.
- Первое independent read-only review нашло постоянную потерю рабочей ссылки после unsafe POST: уже существующий empty/unsafe receipt не обогащался по safe GET. Родитель воспроизвёл **3/3 RED** tests; добавил точечный repair, затем regression cases для переходов closed/merged и неизменности валидной ссылки.
- Финальный PF-05 suite: **170/170 PASS**, в том числе table-driven dangerous URL cases, final opener, old safe owner aliases, unsafe saved receipts, read/list без writes/network, actual view/modal fake DOM, mutable URL after render, unsafe POST → safe GET → persisted link, zero unwanted POST/retry.
- Повторное независимое review финального diff материальных дефектов не нашло и отдельно выполнило этот suite, exit 0. Самоотчёт reviewer дополнен parent focused/full execution.

## Реальные проверки

Все tests/build — с `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`; dotenv/dev-vault copy исключены, opt-in working-vault repro не включён.

- Final focused: 8 suites / **265 tests PASS**, exit 0; `git diff --check` exit 0.
- Standalone `npm run build` exit 0 до follow-up repair; окончательный build повторён full gate после всех code edits.
- Final `npm run check:release` exit 0; full test run **17:53:09 MSK**, **1784 passed / 2 opt-in skipped**, 106 suites passed / 1 skipped.
- TypeScript + production esbuild, ESLint/Stylelint, planning/consistency/agent-docs, knip advisory, CSS audit, i18n audit PASS; EN/RU **518 keys** parity.
- Log этой сессии: `/home/hermes/.hermes/cache/scratch/pf05-check-release.log` (scratch, не долговечный артефакт); RED JSON также scratch. Проверенный результат зафиксирован в этом документе.
- Прямой вызов `node_modules/.bin/tsc` в составной команде был отклонён lifecycle guard из-за scan cap `_tsc.js`; ничего из отклонённой команды не запускалось. Защиту не меняли/не обходили: штатный project `npm run build` и затем `check:release` штатно прошли TypeScript/build.
- Неошибочный Vite configLoader/CommonJS warning сохранён.

## Открытые границы

Headless tests не доказывают настоящий Obsidian/Electron `window.open`, rendering/focus или поведение браузера по redirect. Реальный synthetic Obsidian smoke не проводился и установка не разрешена. PF-01—PF-04 runtime acceptance, screen-reader/themes/narrow viewport и minimum/current stable matrix остаются открытыми. PF-04 ownership instance-local, не multi-process/sync lock.

Следующий этап: **PF-06**, безопасный порядок partial match → explicit create и вторичная строка пути в launch picker. Исходный план не переписан; PF-08 по-прежнему foundation only. См. [handoff PF-05](../handoffs/2026-11-30_ux-community-readiness-pf05.md).
