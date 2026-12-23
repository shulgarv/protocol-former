# Working on Protocol Former

Protocol Former is a desktop Obsidian plugin for authoring and running radiology documentation protocols. It prepares report text, not diagnoses; the clinician owns the final report.

## Project map

| Area | Responsibility |
| --- | --- |
| `src/main.ts`, `src/settings.ts` | Composition root, Obsidian lifecycle, commands, settings and service wiring |
| `src/protocol/`, `src/graph/` | `.rp.json` document parsing and migration, vault store, and the typed runtime graph |
| `src/runner/`, `src/runner/render/` | Pure execution state and history; separate DOM projection |
| `src/views/runner-session-host.ts` | Shared session lifecycle, question edits, draft and queued note writes. `integrated-runner-surface.ts` projects questions into the bound editor; `runner-session-view.ts` owns the transient session tab and draft |
| `src/views/protocol-editor-view.ts` | Visual editor gestures and document updates. `src/views/protocol-editor/` holds geometry, routing, layout, minimap and question edits |
| `src/snippets/`, `src/expansion/` | Markdown snippets and placeholders; shared text expansion for editor and plugin fields |
| `src/library/` | Optional network client, package installation, submission and recovery |
| `src/i18n/`, `src/styles/`, `src/__tests__/` | EN/RU messages, stylesheet sources and Vitest coverage |

## Boundaries to preserve

- Keep `radiprotocol`, command/view IDs, `.rp.json` schema and `.radiprotocol/` storage compatible. `.rp.json` is the production protocol format; `.canvas` fixtures are test compatibility data, not a second production path.
- Keep parsing, graph validation and runner state independent of Obsidian and the DOM. Inject host probes and transports at the boundary. Views own focus, listeners, timers and async teardown; construct shared services in `main.ts`.
- The shared Runner host writes to the note **bound to the session**, not whichever note is active later. Preserve queued-write and acknowledgement semantics. Keep report text and conclusion drafts out of settings, workspace state and logs; do not add autosave or network calls for local workflows.
- Guard library-managed paths at every mutation surface. Preserve the journaled install/recovery boundary (lock, journal before writes, marker last); do not replace it with ordinary snippet/protocol CRUD. Package digests verify bytes against a manifest, not publisher identity. Never send real patient data in tests or submissions.
- Add user-facing strings to both locales; do not translate authored content or identifiers. Add CSS in `src/styles/`. Treat `main.js` and `styles.css` as generated outputs.
- Prefer focused tests: pure contracts without host mocks, then view tests for host effects. Cover cancellation, late async results and failed writes when changing lifecycle code. Use synthetic data; mocked DOM tests are not native Obsidian acceptance.

## Pi Codemode

Use `codemode` when a script can reduce many results to a small answer. For a single lookup, targeted edit or short command, use the direct tool. If Codemode is unavailable, continue with direct tools.

- **Before refactoring:** collect callers, affected tests and pi-lens findings (if available). Return relevant `path:line` references and unresolved questions, then read the implementation before editing. Use `await api(...)` to check unfamiliar tool signatures.
- **Batch independent reads** with `Promise.all` in small groups. Use `Promise.allSettled` when partial results help, and report failures. Pass raw async JavaScript to Codemode; use `tools.read` and `tools.bash`, not Node APIs. Keep edits and dependent checks sequential. A failed script does not undo tool calls.
- **Verify results:** prefer existing checks (e.g. `npm run check:consistency` for EN/RU) over custom validators. Set both vault overrides below in **each** build/test shell. Check `exit_code` and `truncated` for Bash and `isError` for MCP. Return counts, failing tests and actionable diagnostics, not full logs. Inspect omitted output before concluding a search is complete.
- **Protect data:** use synthetic fixtures only. Never put vault content, patient data, drafts or secrets in output, `store()` or external services. `store()` persists in the session; reserve it for small, non-sensitive IDs or counts.

## Development and checks

Use Node.js 22. Keep automated builds and tests away from real vaults, including when `.env` exists:

```bash
export OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=
npm ci
npm run check
```

- `npm run check` is the CI entry point: metadata, locale and README consistency, TypeScript, production build, lint and Vitest. For a focused run use e.g. `npm test -- src/__tests__/runner/runner-output.test.ts`. `npm run knip` is a separate dead-code advisory.
- For live testing only, copy `.env.example` to `.env`, set `OBSIDIAN_DEV_VAULT_PATH` to a **synthetic** vault and run `npm run dev` in a separate shell without the copy override. Watch mode skips `tsc`. Both watch and production builds can copy `main.js`, `styles.css` and `manifest.json` to the configured vault.
- Optional hooks: `git config core.hooksPath .githooks` enables staged TS/CSS lint and affected tests before commit, then `npm run check` before push.
- For `npm run check:release`, bundled notices, native smoke tests and publication, follow [the release checklist](RELEASE_READINESS.md). Do not rewrite published mappings or replace existing release assets.

## Documentation

Keep install steps, command names and network disclosures in [README.md](README.md) and [README.ru.md](README.ru.md). Update task instructions in the [English](docs/guide.md) and [Russian](docs/guide.ru.md) guides together. Check labels against `src/main.ts` and `src/i18n/locales/`; not all command names are translated.
