---
date: 2026-11-30T15:12:03+03:00
author: Hermes
branch: main
repository: protocol-former
topic: "UX readiness PF-04: interrupted submission recovery"
status: implemented-with-runtime-acceptance-open
verdict: automated-pass-runtime-unverified
---

# PF-04 — восстановление прерванной отправки

## Область

Роман попросил выполнить рекомендованный следующий этап — PF-04. Начальная точка: `567b79f8bcce3df7fd08f02d69b2fb03ffe948a3`, `main`, чистое дерево. Прочитаны актуальный [handoff PF-03](../handoffs/2026-11-30_ux-community-readiness-pf03.md), исходный [UX-план](../plans/2026-11-30_protocol-former-ux-community-readiness.md), guidance и реальные startup/load/display call sites.

Код локально закоммичен: **`173c5ed73e007226c0caed63988621d32dc537f9`**, `fix(library): recover interrupted submissions through status checks`.

Версия `3.7.2`, minimum `1.5.7`, plugin ID/schema/roots, retention и установленные плагины не менялись. Push/tag/release/установка/подача не выполнялись. Реальные vaults, backend/web и конфигурация систем/Hermes не использовались и не менялись. Все тесты синтетические; и POST, и GET подменены.

## Подтверждённая исходная проблема

- Singleton `LibrarySubmissionService` создаётся в `main.ts`; constructor не восстанавливает записи.
- Сервис сохраняет `sending` перед POST, но после restart не имеет сведений, жив ли исходный запрос.
- `retry()` отвергал любой `sending`; `reconcile()` возвращал in-flight по одному лишь durable state; UI скрывал GET. Запись прошлого процесса могла оставаться без рабочего пути восстановления.
- Повторное открытие модального окна не равно restart: живую service-owned отправку нельзя объявлять прерванной.

## Реализация и инварианты

Изменены `src/library/submission-service.ts`, `src/views/library-view.ts`, обе локали; добавлен `src/__tests__/library/submission-recovery.test.ts`.

1. **Ownership только в памяти экземпляра сервиса.** Per-request Map POST/GET захватывается синхронно до read/hash/persist await и освобождается в finally после окончательного persist. Обычный write-only store mutex не защищал бы чтение старой записи параллельным retry/GET.
2. **Effective presentation отдельно от durable record.** Сохранённый `sending` без живого POST owner показывается как `outcome_unknown`; UI предлагает GET и не предлагает retry. Сама запись остаётся `sending` до определённого результата проверки. Это намеренный минимальный контракт без schema migration, startup writes и нового recovery-хранилища.
3. **Явная GET-сверка, без auto POST.** Constructor/list/display не обращаются к сети. Reconcile orphan `sending` использует его исходный `registryKey` и requestId и никогда не вызывает POST. Определённые pending/closed/merged/no_pr/not_found переходят в существующие состояния; `no_pr`/подтверждённый `not_found` допускают последующий явный retry frozen payload.
4. **Неизвестность не превращается в отсутствие PR.** Network rejection, 429/5xx, malformed response и `unverifiable` не открывают retry для orphan `sending`. Владение освобождается, следующая GET-сверка остаётся доступной. Ошибка финального persist после POST оставляет возможность GET recovery, а не слепую повторную отправку.
5. **Frozen identity сохранена.** Retry проверяет digest и отправляет исходный payload/requestId/registry endpoint. Запись не подменяет endpoint текущими settings; source identity и receipt не пересоздаются при одном лишь открытии списка.
6. **Terminal protection.** Rejected/published не downgrade-ятся по поздней проверке; approved_pending_publish обновляется только соответствующим merged-result. Reconcile не переводит final decision в retryable state. Терминальные записи не POST-ятся повторно.
7. **UI read errors.** Локальные typed-store read/schema exceptions по GET/retry перехватываются в обработчике. Показано локализованное безопасное сообщение и refresh, без raw adapter messages, сетевого запроса или угадывания результата. Сервис сохраняет прежний контракт throw при локальной коррупции, но finally освобождает ownership.

Существующее явное удаление локальной submission-record и release retention не менялись. Постоянное хранение клинических drafts/answers не добавлено; frozen submission records — прежний механизм явной пользовательской отправки, не новый autosave.

## TDD и независимое review

- Начальный baseline: 4 suites / 45 tests (service/status/store/submit-modal), затем model + view-uninstall 2 suites / 21 tests, все exit 0. Исторический `library-view-uninstall` — source tripwires, не behavioral UI proof.
- Новый recovery suite до реализации: **11 failed / 4 passed**; затем реализация.
- Первое независимое read-only review не воспроизвело unintended POST/data loss/GET-POST race, но подтвердило существующий UI unhandled rejection при локальной ошибке чтения. Родитель добавил два UI regression cases: оба реально упали на rejected Promise до исправления. После catch/localized error прошли.
- Родитель добавил настоящий restart regression (второй service создаётся после seed durable sending), delayed real WebCrypto digest ownership и network rejection recovery tests.
- Финальный новый suite — **24 tests**. В нём исполняется настоящий `LibraryView` с небольшим DOM double: unknown-label/GET, живой POST, доступность retry после разрешённой сверки и UI error boundary.
- Повторное независимое read-only review финального diff не обнаружило материальных дефектов; отдельно выполнило recovery suite 24/24 PASS и `git diff --check`.

## Реальные проверки

Все tests/builds запускались с обязательными safety overrides:

```bash
OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH= npm run check:release
git diff --check
```

Финальный full test run начался в **15:10:48 MSK**, обе команды exit 0:

- **1614 tests passed / 2 opt-in skipped (1616 total)**;
- 105 test files passed / 1 skipped (106 total);
- TypeScript + production esbuild; ESLint/Stylelint;
- planning/consistency/agent-docs; EN/RU **517 keys** parity;
- knip advisory clean; CSS audit без missing/orphan classes; UI i18n audit PASS.

Сохраняется неошибочный warning Vite о future native configLoader/CommonJS configuration. Путь рабочего vault не задавался; production requests не выполнялись.

## Что не доказано / дальнейшее

- Реальный Obsidian UI/runtime smoke не проводился; запрет установки сохранён. Headless execution реального класса view не доказывает host rendering/focus/events. PF-01—PF-03 runtime acceptance также открыт.
- Ownership локален текущему service instance. Это не cross-process/multi-device transaction lock и не гарантия согласованности с внешним sync. Startup recovery не объявляет чужой процесс в другом экземпляре Obsidian живым или мёртвым.
- PF-05 validator внешних PR URL не реализован этим этапом. Существующая политика доверия сетевым receipt/status остаётся отдельным следующим пунктом.
- Полный PF-08 и PF-06—PF-12 не выполнены; minimum runtime compatibility не доказана. Общий PF-13 закрыт только в автоматической части соответствующих milestones, не вся матрица каталога.
- [Актуальный handoff после PF-04](../handoffs/2026-11-30_ux-community-readiness-pf04.md).
