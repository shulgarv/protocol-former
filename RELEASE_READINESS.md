# Release readiness and Community Plugins submission

**PF-12 local preparation only. Not a release, installation, submission or approval.**

Status checked: 2026-12-01 MSK. [Original UX plan](.rpiv/artifacts/plans/2026-11-30_protocol-former-ux-community-readiness.md). The optional **Community Library of protocols** is distinct from the **Obsidian Community Plugins directory** discussed here.

## Commands and what they prove

Run from the checkout with installation and opt-in real-protocol tests disabled:

```bash
export OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=
npm run check:release
npm run check:readiness
npm run check:publication
```

- `check:release` builds, typechecks, lints, runs tests and existing repository/CSS/i18n/notices checks, then runs local readiness prerequisites. Exit 0 is **source/automated evidence**, not publication readiness or authorization.
- `check:readiness` is read-only/offline. It checks source metadata agreement; nonempty regular `main.js`, `styles.css`, `manifest.json` and reports their SHA-256; reuses the actual PF-11 notices/inventory/report verifier; checks presence of LICENSE, minimum-API evidence, EN/RU purpose/desktop/minimum/network/public-disclosure text and this checklist. These are bounded textual-presence checks, not a complete policy/licence audit. It does not rebuild or prove that arbitrary source edits after a build were rebuilt. Run the full gate immediately before a milestone.
- `check:publication` adds strict publication metadata and stable `x.y.z` requirements. It returns **exit 1 now**: version `3.7.2` still maps historically to `1.5.7` while source minimum is `1.7.2`; retention is unresolved. It never creates a version, tag or release.
- The readiness CLI pins the reviewed **unsafe** release-workflow SHA-256. Current bytes block publication because of automatic deletion; unknown/missing workflow bytes do not become approval. Updating this contract belongs to a separately authorized retention task with implementation review, not a hash update to silence a failure. The regression test also pins the original bytes intentionally.
- **This is a local preflight, not a remote trigger interlock.** The existing GitHub workflow is unchanged: it enforces strict metadata, then runs source checks and still prunes after publication. Do not send a tag to see whether it is safe. Even after an authorized version bump, retention remains blocked.
- Native acceptance, authorization, complete public/downloaded-artifact verification and catalogue review are not inferred from any automated exit code. The CLI reports native acceptance as OPEN; only a separate documented PF-13 review may close it.

## Publication blockers — current state

- [ ] **Native acceptance (PF-13) OPEN.** Separately authorize install/run only in a synthetic Obsidian vault. Test minimum **1.7.2** and the then-current stable host. Ordinary builds and host mocks do not prove compatibility. Historical direct-minimum typecheck was blocked by the environment lifecycle scan cap; do not bypass that control or call it completed.
- [ ] **Retention decision OPEN.** Existing workflow deletes old releases and their tags, retaining three. No push/tag/release trigger is authorized. Read the [complete public history audit and proposal](.rpiv/artifacts/research/2026-12-01_pf12-release-history.md), with [one JSON row per historical mapping](.rpiv/artifacts/research/2026-12-01_pf12-release-availability.json). Public state is a dated snapshot; refresh before publishing.
- [ ] **New version authorization OPEN.** Do not reuse published `3.7.2` with changed minimum/code and do not rewrite old minima. Decide the bump separately, then use the existing tested `npm version X.Y.Z` lifecycle. No bump selected or executed here. Keep the 150 frozen mappings unchanged.
- [ ] **Public artifact verification OPEN.** Local assets are not the published 3.7.2 assets. After an authorized future release, read back the exact tag/release, download its actual three assets, verify manifest/version/minimum and compare hashes to the approved built assets; verify installed notices and public availability. API `uploaded` and positive sizes alone do not prove bytes or downloadability.
- [ ] **Submission/account authorization OPEN.** No account login/linking, claim, submission, external message or publication in this stage. Verify ID/name conflicts and repository ownership against the live directory when actually preparing the submission; no uniqueness claim has been made.

The 147 mappings without public exact tags/releases are an availability gap, not authorization to remove mappings, recreate tags or synthesize replacement artifacts. All historical mappings currently declare `1.5.7`; their newest declaration-eligible public stable complete point is `3.7.2`. That is **not native compatibility certification**, and the absence of older releases does not prove pruning caused it. No additional historical minimum threshold is present in this snapshot. Raising the minimum in a future release makes preservation of the old point more consequential.

## Retention proposal — awaiting owner's decision

**Recommended: preserve all stable releases, exact tags and their three assets; no automatic deletion.** Keep versions.json append-only. Any exceptional deletion or historical restoration requires a separate scoped decision and provenance review. Do not implement this proposal until approved. A count-only policy, including keep-three, cannot ensure the last usable point for each host range survives. At minimum any alternative must preserve the last verified compatible release for each explicitly supported host range, but no such reduced policy is selected here.

After a policy decision, separately review the actual workflow implementation, remove/disable only the authorized destructive behavior, replace the unresolved preflight contract with tested policy checks, then refresh read-only release-history evidence. Do not change retention merely to produce a green gate.

## Native acceptance matrix (all OPEN)

Use synthetic content only; do not load real working/personal vaults or production Library POST transport. Record exact host/installer versions, OS, theme, scenario evidence and limitations. Screenshots/GIFs must come from the actual tested UI with synthetic text, not generated assumptions.

- [ ] Minimum 1.7.2 and current stable host; floating and sidebar: normal/start-from-node run, free-text answer/loop branch, snippets, Back/Redo, completion/self-check.
- [ ] Bound-note output: concurrent edits, two editor tabs, conclusion insertion followed by append, write failure/unknown result/retry, another active note, rename/delete target. External sync limitations explicit.
- [ ] Close button/Escape/native tab gestures with pending output, unsent answer, dirty conclusion and in-flight writes; cancel preserves input. Command/menu close, forced unload/app exit tested separately; no promise of session persistence.
- [ ] Editor Save/Discard/Cancel, failed save, child picker priority, guarded backdrop, focus return, Tab/Shift+Tab, accessible field names, readonly package. Screen-reader result separate from keyboard smoke.
- [ ] Protocol picker native Enter/Arrow/Escape, partial name, duplicate names/paths, create/no-results. Method-level picker callback tests are not these native events.
- [ ] Storage drafts: no per-keystroke rebuild, one Apply, suggestion selection, invalid paths/persist/rebuild failures, installed namespaces after roots change.
- [ ] First result in empty/offline vault; no note/folder/protocols; opt-in/no-overwrite demo; configured user still goes directly to picker.
- [ ] Library with fake/local synthetic transport: interrupted sending → GET reconciliation, explicit retry, rejected URL remains non-clickable; frozen endpoint/request/digest unchanged.
- [ ] Light/dark, narrow window, long EN/RU labels, keyboard and screen reader; lifecycle cleanup and multi-editor/sync recorded honestly.

No clinical text in settings/workspace/logs/recovery, no new autosave, no patient data to API/LLM. Session drafts remain transient. Preserve plugin ID `radiprotocol`, command/view IDs, `.rp.json` and `.radiprotocol/` compatibility.

## Release checklist — use only after separate authorization

- [ ] Inspect live branch/HEAD/worktree, intended diff and current scripts/workflow; no automatic pull/reset. Preserve unrelated work. Confirm exact permitted push/tag/release/install scope and retention implementation separately.
- [ ] Finish native acceptance and report unsupported/unverified host behavior; update truthful new minimum only with evidence. Read the [PF-10 API inventory](.rpiv/artifacts/research/2026-12-01_pf10-host-api-inventory.md) and its limits.
- [ ] Full safe `check:release` exit 0 on the final source; notices source/version/hash review current; dependency lockfile unchanged unless separately scoped. Do not hand-edit main.js/styles.css or approved historical minimum entries.
- [ ] Perform separately approved `npm version X.Y.Z` lifecycle, stable `x.y.z` and numeric exact tag, not a `v` prefix. Validate package/lock/manifest/versions agreement with strict metadata gate; rebuild and rerun full checks after versioning, then `check:publication`. Check real exits, not masked pipelines.
- [ ] Read back versioning diff and freeze the approved source/build assets. Manifest stays desktop-only, nonempty author fields, no empty fundingUrl, concise action-oriented description ending in a period, at most 250 characters. ID remains `radiprotocol`; no incidental migration.
- [ ] Root README.md, LICENSE and manifest.json present; EN/RU use/purpose/desktop/minimum/network/public-submission disclosures accurate. Recheck all current developer policies, copyright notices and review guidelines, not just machine string presence. No client telemetry, self-updating code or obscured purpose; review actual implementation before attesting these properties.
- [ ] No destructive retention step remains unless its exact behavior was explicitly authorized; pin/review resulting workflow in the same separately scoped task. A source gate is not this permission.
- [ ] Only after approval, use the established tested push/tag pipeline; verify the exact-tag workflow and stable public GitHub release. Standard assets here: `main.js`, `styles.css`, `manifest.json` (upstream calls CSS optional, but this plugin requires its stylesheet).
- [ ] Download/read back actual released bytes, matching manifest version/minimum, checksums/notices and availability; rerun complete release-history/compatibility-range coverage. Never mutate the release to make a health/version check pass.
- [ ] Only with separate permission, install the exact public artifact in a synthetic host and smoke affected behavior. Distinguish built/tested/published/installed/user-verified.

## Submission checklist — not an instruction to submit now

Official pages reread on **2026-12-01**; retrieve them again immediately before submission:

- [Submit your plugin](https://docs.obsidian.md/plugins/releasing/submit-plugin)
- [Submission requirements](https://docs.obsidian.md/community-directory/submission-requirements-for-plugins)
- [Developer policies](https://docs.obsidian.md/community-directory/developer-policies)
- [Plugin guidelines](https://docs.obsidian.md/Plugins/Releasing/Plugin+guidelines)

Current documented route is **https://community.obsidian.md** with an Obsidian account linked to the owning GitHub account, not an assumed historical pull request to a registry. This has not been exercised from an account.

- [ ] Re-read live rules; verify source repository access, current ownership, unique plugin ID and possible name conflicts. Do not change the preserved ID solely because the repo/name differ.
- [ ] Default-branch HEAD manifest must be accurate and committed; directory processes that file. Its stable `x.y.z` must match an existing GitHub release tag and the attached manifest. An accurate local file without its public release is insufficient.
- [ ] Review README as the public listing excerpt (relative links resolve against the repository); short description purpose clear, no medical-device/autonomous-diagnosis claims. Use [the unsubmitted listing draft](COMMUNITY_LISTING_DRAFT.md) as editable text, not proof of acceptance.
- [ ] Check developer-policy disclosures: payments/accounts if any, each network service/purpose, any outside-vault access, ads/telemetry/closed-source if applicable. Library server-side privacy/telemetry is not audited here: clarify with its owner if necessary; never invent guarantees about an external service. Core local workflows/demo do not need a plugin account or network.
- [ ] With explicit permission only, sign in, link accounts and add the plugin. Do not submit a stale card or silently publish its description.
- [ ] Read back the exact directory record, submission state and automated review feedback; resolve actual errors and publish incremented versions only through authorized scope. Record submitted/reviewed/installable/accepted states separately.

Passing the checklist's local preparation does not imply catalogue acceptance, actual publication, compatibility certification or the owner's clinical approval.
