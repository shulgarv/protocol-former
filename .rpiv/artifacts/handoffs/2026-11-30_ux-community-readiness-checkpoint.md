---
date: 2026-11-30
author: Hermes
branch: main
repository: protocol-former
topic: "UX / Community Plugins readiness — checkpoint after PF-01/PF-02"
status: paused-at-user-request
---

# Protocol Former — handoff для новой сессии

> **Заменён новым checkpoint:** PF-03 реализован и проверен автоматически. Актуальное продолжение — [handoff после PF-03](2026-11-30_ux-community-readiness-pf03.md). Ниже сохранён исторический checkpoint PF-01/PF-02; строки «PF-03 не начат» больше не описывают текущее состояние.

## Начать здесь

Роман попросил начать реализацию полного UX/Community Plugins плана, затем явно попросил сделать локальный commit и сохранить всё для продолжения в новой сессии. На этом checkpoint разработка приостановлена, фоновой работы нет.

- Репозиторий: `/home/hermes/projects/protocol-former`.
- Ветка: `main`.
- **Commit кода:** `8b9ca34450f4d9bc285bd1fb46a3b5b083a37e1c` — `fix(runner): protect pending text and atomic note writes`.
- Исходная точка до реализации: `bcc57cafdb41f2e5346c9bb2342c28048db42fe9`.
- Версия не изменена: `3.7.2`; manifest minimum по-прежнему `1.5.7`, его обоснование ещё относится к PF-10.
- После commit кода подготовлен отдельный docs-only checkpoint с этим handoff и полной копией исходного плана. Его hash смотреть через `git log -2`; не путать с implementation commit.
- Push/tag/release/установка/подача в каталог **не выполнялись**. Установленный плагин не обновлялся.

## Источники истины

1. Полный пользовательский план: [`../plans/2026-11-30_protocol-former-ux-community-readiness.md`](../plans/2026-11-30_protocol-former-ux-community-readiness.md).
2. Подробное описание реализации и ограничений: [`../validation/2026-11-30_runner-text-safety-stage-1.md`](../validation/2026-11-30_runner-text-safety-stage-1.md).
3. Этот handoff — актуальный checkpoint после commit; состояние «не закоммичено» в исходном validation описывает момент его создания и заменено этим документом.
4. Актуальные код/status и соответствующие guidance имеют приоритет над историческими строками/предположениями плана.

План скопирован из присланного пользователем файла побайтно (56 300 bytes), SHA-256:
`0b879f4553ba26f18be65a30d76b4a0d451f9a43e191c72f2a841c0230a82a46`.
Не полагаться на исходный экземпляр в Hermes cache: долговечная копия находится в репозитории.

## Состояние этапов

- **PF-01:** реализован и проверен автоматически; реальный Obsidian acceptance остаётся открытым.
- **PF-02:** реализован и проверен автоматически; реальный Obsidian acceptance остаётся открытым.
- **PF-03:** не начат; следующий этап по исходному порядку — защита dirty node editor от случайного закрытия.
- **PF-04:** не начат; recovery persisted `sending` после перезапуска.
- **PF-05:** не начат; единая валидация внешних PR URLs.
- **PF-06:** не начат; безопасный picker поиска/создания.
- **PF-07:** не начат; применение путей хранения без per-keystroke rebuild.
- **PF-08:** не начат; доступность node editor. Проектировать согласованно с PF-03, не заменять modal layer дважды; порядок остальных этапов не расширять без причины.
- **PF-09:** не начат; первый запуск/empty states/opt-in synthetic demo.
- **PF-10:** не начат; доказательный minimum API/runtime и метаданные.
- **PF-11:** не начат; лицензии bundled dependencies и notices gate.
- **PF-12:** не начат; checklist/safety gates; retention требует отдельного решения.
- **PF-13:** full automated gate выполнен для первого этапа, общая ручная матрица и последующие этапы не проверены.

Не объявлять проект готовым к каталогу по зелёному check:release.

## Что важно сохранить из PF-01/PF-02

- File append — `Vault.process`, synchronous transform под существующим note lock; открытый bound source editor — актуальный buffer + append-only `replaceRange` + `save()`.
- Bound note выбирается по `TFile` identity, не по произвольной активной заметке и не по подставленному новому файлу с прежним path.
- После rejected mutation возможен фактический commit: exact-result receipt в памяти, без substring/suffix-deduplication и без слепой повторной вставки.
- Editor-save recovery требует неизменённого полного post-insertion snapshot и подтверждённого save. Любые изменения после rejected save (даже несвязанные) консервативно сохраняют uncertainty. Fallback acknowledgement читает persisted vault bytes, не другой unsaved buffer.
- В uncertain state сохраняются текст, Copy и close protection. Если достоверное подтверждение недоступно, пользователь сверяет/копирует и явно отказывается при закрытии; автоматического угадывания или свободного продолжения нет.
- Общий guard учитывает pending/in-flight output, uncertain/in-flight conclusion, dirty conclusion и действительно неотправленные изменения free-text answers, а не любой непустой historical cache.
- Completion/self-check не закрывают dirty session. Clipboard failure не уничтожает текст.
- Dispose/unload/app shutdown, target deletion и programmatic detach остаются forced lifecycle boundaries. Native tab guard — scoped DOM close/middle-click; глобальные workspace API не monkey-patched.
- Нет нового постоянного хранения drafts/answers в settings/workspace/recovery files.
- Две независимые read-only review итерации нашли false-ack cases (undo/deletion и replacement unsaved editor); обе проблемы исправлены, failing regressions затем прошли full gate.

## Проверки и безопасная команда

После просьбы о commit **повторно** выполнено:

```bash
OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH= npm run check:release
git diff --check
```

Обе команды — exit 0. Прогон tests начался 30.11.2026 в 14:31 MSK:

- 104 test files passed / 1 skipped (105 total);
- 1567 tests passed / 2 skipped (1569 total);
- TypeScript, production esbuild, ESLint/Stylelint;
- planning/consistency/agent-docs;
- CSS audit и UI i18n audit; en/ru 514 keys parity.

Пропущены 2 opt-in reproduction tests; тест не читал реальный vault. Vite предупреждает о future native configLoader и CommonJS конфигурации, gate не падает.

**Обязательные safety overrides:**

- `OBSIDIAN_DEV_VAULT_COPY=0` отключает dotenv и копирование плагина в dev-vault для production/development. Само слово `production` не защищает от копирования.
- `PROTOCOL_FORMER_TEST_PROTOCOL_PATH=` оставляет старый локальный repro отключённым. Не задавать реальный рабочий vault ради теста. Нужны synthetic fixtures.
- Ранее выполнен настоящий no-copy production build с явно заданным пустым scratch dev-vault: exit 0, каталог остался пустым. VM-тест также проверяет control flow обеих веток без dotenv/copy.

## Чего не проверяли

- Настоящий Obsidian UI/runtime: floating/sidebar, две вкладки/два раннера одной заметки, cursor/focus, native tab close, autosave и внешняя синхронизация.
- Minimum/current stable runtime matrix, screen reader и themes/narrow viewport.
- `Vault.process` не гарантирует согласованность независимых editor buffers и внешнего sync. Headless tests не заменяют host smoke.
- Ни один production POST для тестирования Community Library не выполнялся.

## Границы продолжения

По текущему плану — только локальные изменения кода/тестов/документации; без push, tag, release, установки плагина, реальных vaults и отправки заявки до отдельной просьбы. Ручные vault smoke допустимы только в отдельном synthetic test vault, не в текущих пользовательских данных.

Не менять production, web/backend siblings, системную/Hermes-конфигурацию, другие профили, ID `radiprotocol`, `.rp.json` schema или retention. Текущий release workflow удаляет старые релизы/теги; его запуск блокируется отдельным unresolved retention decision. Сохранены plugin id/install folder `radiprotocol`, `.radiprotocol/`, command/view IDs.

## Первые действия свежей сессии

1. Загрузить `radiprotocol-obsidian-plugin`, root/relevant `CLAUDE.md` и guidance; прочитать этот handoff, полный план и validation.
2. Проверить `git status --short`, `git branch --show-current`, `git log -3`, `git diff --stat`. Не делать автоматический pull/reset. Последний docs commit сам по себе не меняет tested runtime code.
3. Сверить PF-03/PF-08 с актуальным node editor и тестами. Следующая реализация — failing dirty-close tests, минимальный requestClose/dispose контракт, Save/Discard/Cancel с сохранением полей при ошибке; accessibility проектировать в том же modal layer.
4. Сохранить guarded backdrop, child-picker Escape priority, readonly semantics и EN/RU parity; не добавлять per-keystroke `.rp.json` autosave.
5. Проверять focused suites, затем full safe gate, independent review; отдельно отмечать непройденный Obsidian runtime acceptance.

Фраза для Романа: **«Продолжим ProtocolFormer по UX-плану с PF-03. Прочитай последний handoff и сохрани прежние ограничения.»**
