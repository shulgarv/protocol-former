# Working on Protocol Former

Protocol Former is a desktop Obsidian plugin for authoring and running radiology documentation protocols. It prepares report text, not diagnoses; the clinician owns the final report.

## Project map

| Area | Responsibility |
| --- | --- |
| `src/main.ts`, `src/settings.ts` | Composition root, Obsidian lifecycle, commands, settings and service wiring |
| `src/protocol/`, `src/graph/` | `.rp.json` document parsing and migration, vault store, and the typed runtime graph |
| `src/runner/`, `src/runner/render/` | Pure execution state and history; separate DOM projection |
| `src/views/` | Obsidian adapters: protocol editor, floating/sidebar Runner shells, shared session host, pickers and managers |
| `src/views/protocol-editor/` | Editor geometry, edge routing, auto-layout and minimap projection; the view owns document updates and gestures |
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

## Commands

Use Node.js 22 and `npm ci`. For automated checks, set `OBSIDIAN_DEV_VAULT_COPY=0` and `PROTOCOL_FORMER_TEST_PROTOCOL_PATH=` to keep real vaults out of builds and tests.

- `npm run dev`: esbuild watch without TypeScript typechecking. `npm run build`: TypeScript check and production bundle.
- `npm run check`: build, lint, Vitest, source metadata, locale and README consistency. This is also the CI entry point.
- `npm run check:release`: adds CSS/i18n audits and local release prerequisites. `npm run knip` is a separate dead-code advisory.
- For versioning, native smoke tests and public assets, follow [the release checklist](RELEASE_READINESS.md). Do not rewrite published mappings or replace existing release assets.
