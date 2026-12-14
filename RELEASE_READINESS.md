# Release and directory checklist

Use Node.js 22 and `npm ci`. Run checks without touching a real vault:

```bash
export OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=
npm run check:release
npm run check:publication
```

- `check:release` builds and runs `check`, the CSS and UI-text audits, and `check:readiness`.
- `check:readiness` is an offline, read-only check of source metadata, the three local assets and their hashes, bundle notices, README disclosures and the reviewed release workflow fingerprint. It does not rebuild or prove that local bytes match public assets.
- `check:publication` adds strict metadata agreement and stable `x.y.z` requirements. Passing is a **technical preflight**, not native acceptance, a remote trigger interlock, authorization or directory approval.
- For a bundled dependency change, review the actual esbuild inputs and original licenses, update `scripts/third-party-notices.json`, run `npm run notices:generate`, then rerun the release check. Do not edit the generated bundle.

## Compatibility and native evidence

**Declared minimum: Obsidian Desktop 1.7.4.** The API floor at the time of the audit was 1.7.2: Runner startup relies on deferred leaf loading (`isDeferred`/`loadIfDeferred`) and the async `revealLeaf` contract. The 1.7.2 Early Access runtime was not tested. The first public 1.7 release, 1.7.4, passed a bounded synthetic-vault run on Linux ARM64: sidebar/floating Runner, persisted note output, and selected editor and Settings operations. Older published assets retain their own manifest minimums.

Separate bounded runs on Obsidian 1.15.1 covered parts of Runner output/recovery, editor save and focus, picker keyboard controls, storage paths and local Library recovery. These were historical runs, not a pass on the current stable host or a full cross-OS, language, pop-out, sync, or accessibility matrix. The old demo-based first-run tests do not validate first output with a user-created protocol. Native tab/palette closes can bypass the Runner's own close guard; do not assume session restoration. One bounded English Orca run and AX snapshots do not establish screen-reader coverage; a stock 1.15.1 toggle checked-state mismatch was observed without the plugin. Historical evidence and scripts remain in Git at `3f7d070`.

For changes that touch host APIs, review the affected behavior at the declared minimum. In particular, command dispatch via `app.commands` and sidebar tab-header DOM are host internals; presence in unit mocks is not a compatibility guarantee.

### Native smoke for the affected behavior

Use a synthetic vault, not real clinical data. Record the build, exact host/version, OS, scenarios and untested cases; do not infer untested platforms or sync behavior from local tests.

- [ ] At the minimum and on current stable: create and save a protocol in a fresh vault and write its first output. Exercise floating, sidebar and integrated flows, including `F` on questions and loops, manual answers in the note, snippets, Back/Redo, completion and conclusion draft. Verify a legacy free-text answer blocks launch until explicitly replaced.
- [ ] Check bound-note writes and recovery: concurrent edits/two tabs, wrong active note, rename/delete, write failure/retry, and pending text when closing. Distinguish Runner close from native tab/window close and real sync from local edits.
- [ ] Check affected editor, picker and Settings flows: Save/Discard/Cancel, guarded close, failure/retry, focus return, keyboard navigation, read-only package paths and storage Apply.
- [ ] For Library changes, use fake/local transport to check interrupted submission reconciliation, explicit retry, rejected links and unchanged installed namespaces. Do not use production submission as a test.
- [ ] Exercise affected narrow/light/dark and EN/RU layouts; report keyboard/focus and screen-reader coverage separately.

## GitHub release

- [ ] Confirm scope before versioning, tagging, pushing, publishing or installing. Preserve all stable releases, exact tags and assets; **no pruning, overwriting existing assets, or rewriting historical `versions.json` entries**. Review any change to the release workflow before updating its fingerprint.
- [ ] Use `npm version X.Y.Z` for an authorized release so package, lock, manifest and history stay aligned. Use a matching numeric tag, without `v`. Run the full release check and the strict local preflight on the final version.
- [ ] After publication, download the exact tag's `main.js`, `styles.css` and `manifest.json`; verify availability, version/minimum, bytes against the approved build and bundled notices. Skipping an existing asset on rerun does not prove its bytes match. Do not silently restore missing older releases or change their mappings.

## Obsidian Community Plugins directory

This catalogue is separate from the plugin's optional **Community Library of protocols**. Recheck the live [submission instructions](https://docs.obsidian.md/plugins/releasing/submit-plugin), [requirements](https://docs.obsidian.md/community-directory/submission-requirements-for-plugins) and [developer policies](https://docs.obsidian.md/community-directory/developer-policies) when preparing a submission.

- [ ] Verify repository ownership, ID/name availability and that the default-branch manifest matches the public stable release, exact tag and attached manifest. Review README purpose and privacy/network disclosures against the implemented behavior.
- [ ] Confirm remaining native acceptance and public asset readback. With separate authorization, use the official submission route and verify the resulting directory record and review status. GitHub release, manual/BRAT install and catalogue acceptance are distinct.
