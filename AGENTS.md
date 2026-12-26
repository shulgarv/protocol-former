# Working on Protocol Former

Protocol Former is a desktop Obsidian plugin for authoring and running radiology documentation protocols. It prepares report text, not diagnoses; the clinician owns the final report.

## Project map

| Area | Responsibility |
| --- | --- |
| `src/main.ts`, `src/settings.ts` | Composition root, Obsidian lifecycle, commands, settings and service wiring |
| `src/protocol/`, `src/graph/` | `.rp.json` document parsing and migration, vault store, and the typed runtime graph |
| `src/runner/`, `src/runner/render/` | Pure execution state and history; separate DOM projection |
| `src/views/runner-session-host.ts` | Shared session lifecycle, question edits, draft and queued note writes. `integrated-runner-surface.ts` projects questions into the bound editor; `runner-session-view.ts` owns the transient session tab and draft |
| `src/views/protocol-editor-view.ts` | Visual editor gestures and document updates. `src/views/protocol-editor/` holds geometry, routing, layout, overview navigation and question edits |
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

`codemode` is enabled for this project in `.pi/settings.json` (`defaultTools: ["+codemode"]`, `codemode.mode` stays `on` so direct tools remain available). Use direct tools for a single lookup, one targeted edit or one short command. Use Codemode whenever a script can combine independent calls or reduce many results to a small answer. If Codemode is unavailable, continue with direct tools.

- **Before every step, look for independent calls.** If two or more calls are independent and Codemode is available, run them together in one script with `Promise.allSettled` (use `Promise.all` only when a failure should stop the whole batch and partial results are useless). Typical batches here: `git status -sb` plus exact file ranges plus a focused test or `check:consistency` result; callers, affected tests and pi-lens findings before a refactor; lint, focused tests and `git diff --check` after an edit. Keep dependent steps strictly sequential: edit → checks and diff review → commit. A failed script does not undo tool calls already made.
- **Keep each Codemode answer to roughly 2–4k tokens.** Locate candidates first, then read exact ranges with `tools.read({path, offset, limit})`; filter, count, slice and map inside the script. Return paths, `path:line` references, small fragments, counts, failing test names and actionable diagnostics — not whole files or full logs. Do not print files or logs through `console.log`, `text` or `return`. If output was truncated, read only the omitted part instead of repeating the whole call.
- **Use `store(key, value)` / `load(key)`** only for small, non-sensitive summaries, ranges or IDs that later calls need (for example, the list of affected test files after finding callers). Update them after an edit changes them. Never store vault content, report drafts, patient data or secrets.
- **Verify every result.** `tools.read` returns text (or an image block), not an object with `.data`; for `tools.bash` inspect `exit_code` and `truncated` even when the promise fulfilled; for MCP tools check `isError`; iterate `Promise.allSettled` outcomes and report rejected calls instead of dropping them. A successful script is not proof its commands passed. Set `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=` in every Bash call that runs build or tests.
- **Prefer existing checks over custom validators:** `npm run check:consistency`, `npm run check:css`, `npm run audit:i18n`, focused `npm test -- <paths>`, `npm run lint`, `git diff --check`. Return counts, failing test names and the first useful error, not the full Vitest log. Inspect omitted output before concluding a search is complete.
- **Use `await api(...)`** to check unfamiliar tool signatures before writing a script, and pass raw async JavaScript to Codemode (no code fence). Use `tools.<name>`; the sandbox has no Node APIs, filesystem, network or timers. For a single tool call or a dependent step, skip Codemode.

Example — start of a batch after an edit (replace paths and test files with the affected ones):

```js
// @options: {"max_output_tokens": 3000}
const check = "export OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=; npm run check:consistency 2>&1 | tail -5";
const results = await Promise.allSettled([
  tools.bash({command: "git status -sb", timeout: 15}),
  tools.bash({command: check, timeout: 120}),
]);
for (const [i, r] of results.entries()) {
  const label = i === 0 ? "git status" : "consistency";
  if (r.status === "rejected") { text(`${label}: ${r.reason}`); continue; }
  if (r.value.exit_code !== 0 || r.value.truncated) {
    text({label, exit: r.value.exit_code, truncated: r.value.truncated, tail: r.value.output.slice(-800)});
  } else {
    text(`${label}:\n${r.value.output.split("\n").slice(0, 15).join("\n")}`);
  }
}
```

## Development and checks

Use Node.js 22. Keep automated builds and tests away from real vaults, including when `.env` exists:

```bash
export OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=
npm ci
npm run check
```

- `npm run check` is the CI entry point: metadata, locale and README consistency, TypeScript, production build, lint and Vitest. For a focused run use e.g. `npm test -- src/__tests__/runner/runner-output.test.ts`. For a faster local loop use `npm run test:affected` or `npm run check:fast` (metadata, consistency, lint and changed tests). `npm run knip` is a separate dead-code advisory.
- For live testing only, copy `.env.example` to `.env`, set `OBSIDIAN_DEV_VAULT_PATH` to a **synthetic** vault and run `npm run dev` in a separate shell without the copy override. Watch mode skips `tsc`. Both watch and production builds can copy `main.js`, `styles.css` and `manifest.json` to the configured vault.
- Optional hooks: `git config core.hooksPath .githooks` enables staged TS/CSS lint and affected tests before commit, then `npm run check` before push.
- For `npm run check:release`, bundled notices, native smoke tests and publication, follow [the release checklist](RELEASE_READINESS.md). Do not rewrite published mappings or replace existing release assets.
- After every implementation, commit, push and publish a release — even for a small change. Versioning: minimal change increments the patch (`1.1.1` → `1.1.2`), a medium/feature change increments the minor and resets the patch to 1 (`1.1.1` → `1.2.1`), and a large change or reformat increments the major and resets lower components to 1 (`1.1.1` → `2.1.1`). Use `npm version X.Y.Z`, run `npm run check:release` and `npm run check:publication`, push `main` and the numeric tag, then verify the Release workflow and downloaded assets.

## Documentation

Keep install steps, command names and network disclosures in [README.md](README.md) and [README.ru.md](README.ru.md). Update task instructions in the [English](docs/guide.md) and [Russian](docs/guide.ru.md) guides together. Check labels against `src/main.ts` and `src/i18n/locales/`; not all command names are translated.
