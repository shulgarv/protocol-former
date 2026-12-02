# Release readiness and Community Plugins submission

**PF-12 local preparation only. Not a release, installation, submission or approval.**

Status checked: 2026-12-02 MSK. [Original UX plan](.rpiv/artifacts/plans/2026-11-30_protocol-former-ux-community-readiness.md). The optional **Community Library of protocols** is distinct from the **Obsidian Community Plugins directory** discussed here.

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
- `check:publication` adds strict publication metadata and stable `x.y.z` requirements. It returns **exit 1 now**: version `3.7.2` still maps historically to `1.5.7` while source minimum is `1.7.2`. The keep-all-stable retention decision is approved and implemented locally; it no longer blocks the reviewed workflow. The command never creates a version, tag or release.
- The readiness CLI pins the reviewed **keep-all-stable/no-overwrite** workflow SHA-256. Unknown/missing/changed workflow bytes fail both source readiness and strict preflight; actual semantic review is required before updating the fingerprint. Since the workflow runs `check:release` before publication, that source gate also detects retention drift on the runner. A fingerprint is accidental-drift evidence, not an adversarial security guarantee or a pin of the external action's moving v2 reference.
- **The command is a local preflight, not a remote trigger interlock or release authorization.** The locally edited workflow keeps strict metadata/source checks and no longer prunes; `overwrite_files: false` preserves existing assets on reruns. No push has occurred: the remote workflow is not changed by these local edits. Do not send a tag without separate authorization and native acceptance.
- Native acceptance, authorization, complete public/downloaded-artifact verification and catalogue review are not inferred from any automated exit code. The CLI reports native acceptance as OPEN; only a separate documented PF-13 review may close it.

## Publication blockers — current state

- [ ] **Native acceptance (PF-13) OPEN / partial current-host evidence.** Scoped synthetic install/run was authorized and exercised on **1.15.1**, with a native-discovered recovery-visibility defect fixed and rechecked. See [PF-13 validation and remaining findings](.rpiv/artifacts/validation/2026-12-01_pf13-native-acceptance.md). Exact minimum **1.7.2** remains untested: public release/asar URLs returned 404 and the official changelog identifies Catalyst early access. Current Settings-popout suggestions are verified in the [2026-12-02 focus-guarded recheck](.rpiv/artifacts/validation/2026-12-02_pf13-settings-focus.md) on unchanged plugin assets; the earlier missing popup is not established as a plugin defect. Settings control names are now implemented and verified in both modes and EN/RU; see [accessible-names validation](.rpiv/artifacts/validation/2026-12-02_pf13-settings-accessible-names.md). The separate native checkbox checked-state discrepancy is now isolated to stock Obsidian 1.15.1 ToggleComponent, without Protocol Former loaded: [minimal reproduction](.rpiv/artifacts/validation/2026-12-02_pf13-toggle-state-isolation.md). This diagnoses the cause, not a fix or accessibility acceptance; actual screen reader, physical sync and the rest of the matrix remain open. Ordinary builds and host mocks do not prove compatibility. Historical direct-minimum typecheck was blocked by the environment lifecycle scan cap; do not bypass that control or call it completed.
- [x] **Retention approved and implemented locally, 2026-12-01.** Роман selected preservation of all stable releases, exact tags and assets. The keep-three deletion step and fallback tag deletion are removed; publisher asset overwrite is explicitly disabled. No remote change or workflow trigger has occurred. The [earlier public history audit/proposal](.rpiv/artifacts/research/2026-12-01_pf12-release-history.md) and [mapping evidence](.rpiv/artifacts/research/2026-12-01_pf12-release-availability.json) remain dated pre-change observations, not live state; refresh before publishing.
- [ ] **New version authorization OPEN.** Do not reuse published `3.7.2` with changed minimum/code and do not rewrite old minima. Decide the bump separately, then use the existing tested `npm version X.Y.Z` lifecycle. No bump selected or executed here. Keep the 150 frozen mappings unchanged.
- [ ] **Public artifact verification OPEN.** Local assets are not the published 3.7.2 assets. After an authorized future release, read back the exact tag/release, download its actual three assets, verify manifest/version/minimum and compare hashes to the approved built assets; verify installed notices and public availability. API `uploaded` and positive sizes alone do not prove bytes or downloadability.
- [ ] **Submission/account authorization OPEN.** No account login/linking, claim, submission, external message or publication in this stage. Verify ID/name conflicts and repository ownership against the live directory when actually preparing the submission; no uniqueness claim has been made.

The 147 mappings without public exact tags/releases are an availability gap, not authorization to remove mappings, recreate tags or synthesize replacement artifacts. All historical mappings currently declare `1.5.7`; their newest declaration-eligible public stable complete point is `3.7.2`. That is **not native compatibility certification**, and the absence of older releases does not prove pruning caused it. No additional historical minimum threshold is present in this snapshot. Raising the minimum in a future release makes preservation of the old point more consequential.

## Retention policy — approved; implemented locally

**Preserve all stable releases, exact tags and their three assets indefinitely; no automatic pruning or replacement of existing published assets.** Keep versions.json append-only. Роман explicitly approved this policy on 2026-12-01; only the local workflow/preflight/tests/docs were changed. Any exceptional deletion, overwrite, retag or historical restoration still requires a separate scoped decision and provenance review. No historical artifacts were restored or removed. No reduced keep-count or host-range retention policy is selected.

The repository's keep-three prune block is removed in full, including its tag-deletion fallback. `softprops/action-gh-release@v2` receives `overwrite_files: false`: its current upstream upload implementation skips matching existing assets rather than deleting/re-uploading them, including disabling its destructive overwrite retry on upload races. Skipping an existing asset is NOT proof that it matches a new local build; final public-byte comparison remains mandatory. The external action may clean empty duplicate draft releases during draft canonicalization; this policy protects published stable releases/tags/assets and is not a promise about transient empty drafts or outside administrators. No GitHub immutable-release/repository setting or backup guarantee is implied. Local edits take effect remotely only after a separately authorized push.

## Native acceptance matrix (overall OPEN; current-host subsets exercised)

[PF-13 native validation](.rpiv/artifacts/validation/2026-12-01_pf13-native-acceptance.md) records real 1.15.1 keyboard/mouse, output/recovery, two-local-editor, basic node editor/storage and narrow light/dark checks. The [Settings follow-up](.rpiv/artifacts/validation/2026-12-02_pf13-settings-focus.md) verifies suggestions/keyboard/draft-only Apply in both native Settings modes with a host-focus guard, without a production patch. These broad checklist rows remain unchecked because the full scenario set and exact minimum host are not complete. The [Settings accessible-names milestone](.rpiv/artifacts/validation/2026-12-02_pf13-settings-accessible-names.md) verifies all seven names in both modes/languages and bounded keyboard/persistence behavior, but leaves the separately observed native checked-state discrepancy open. Actual screen-reader and physical external-sync evidence is still absent. The [bounded node-editor native milestone](.rpiv/artifacts/validation/2026-12-02_pf13-node-editor-native.md) now verifies EN Save/Discard/Cancel, injected prewrite rejection/retry and gated saves, child-picker/backdrop/Tab behavior, node focus return and synthetic managed-path write guards. It also fixes the native-discovered backdrop-origin confirmation focus leak and reruns the 28-observation subset on the fixed bundle. This is not a full editor/type/language/installed-package/host matrix or screen-reader result.

Use synthetic content only; do not load real working/personal vaults or production Library POST transport. Record exact host/installer versions, OS, theme, scenario evidence and limitations. Screenshots/GIFs must come from the actual tested UI with synthetic text, not generated assumptions.

- [ ] Minimum 1.7.2 and current stable host; floating and sidebar: normal/start-from-node run, free-text answer/loop branch, snippets, Back/Redo, completion/self-check.
- [ ] Bound-note output: concurrent edits, two editor tabs, conclusion insertion followed by append, write failure/unknown result/retry, another active note, rename/delete target. The [bounded 1.15.1 target-delete validation](.rpiv/artifacts/validation/2026-12-02_pf13-target-delete-native.md) covers local trash of the original target in both presentations, including queued-before-write cancellation and unchanged unrelated/replacement notes. This does not establish physical-sync or already-started write cancellation.
- [ ] Close button/Escape/native tab gestures with pending output, unsent answer, dirty conclusion and in-flight writes; cancel preserves input. Command/menu close, forced unload/app exit tested separately; no promise of session persistence.
- [ ] Editor Save/Discard/Cancel, failed save, child picker priority, guarded backdrop, focus return, Tab/Shift+Tab, accessible field names, readonly package. Screen-reader result separate from keyboard smoke.
- [ ] Protocol picker native Enter/Arrow/Escape, partial name, duplicate names/paths, create/no-results. Method-level picker callback tests are not these native events.
- [ ] Storage drafts: no per-keystroke rebuild, one Apply, suggestion selection, invalid paths/persist/rebuild failures, installed namespaces after roots change. The [bounded 1.15.1 storage validation](.rpiv/artifacts/validation/2026-12-02_pf13-storage-native.md) verifies real EN Apply across injected save/rebuild failures and the namespace guards with actual local installs; this does not establish minimum-host coverage, audible screen-reader behavior, restart recovery, or old-package runtime usability after changing roots.
- [ ] First result in empty/offline vault; no note/folder/protocols; opt-in/no-overwrite demo; configured user still goes directly to picker.
- [ ] Library with fake/local synthetic transport: interrupted sending → GET reconciliation, explicit retry, rejected URL remains non-clickable; frozen endpoint/request/digest unchanged. The [bounded 1.15.1 Library validation](.rpiv/artifacts/validation/2026-12-02_pf13-library-native.md) verifies that subset through native Library controls and loopback GET, including typed/malformed/degraded responses and a simulated explicit retry with zero HTTP POST. It does not establish exact-minimum, production-registry or actual external navigation behavior.
- [ ] Light/dark, narrow window, long EN/RU labels, keyboard and screen reader; lifecycle cleanup and multi-editor/sync recorded honestly.

No clinical text in settings/workspace/logs/recovery, no new autosave, no patient data to API/LLM. Session drafts remain transient. Preserve plugin ID `radiprotocol`, command/view IDs, `.rp.json` and `.radiprotocol/` compatibility.

## Release checklist — use only after separate authorization

- [ ] Inspect live branch/HEAD/worktree, intended diff and current scripts/workflow; no automatic pull/reset. Preserve unrelated work. Confirm exact permitted push/tag/release/install scope; retain the approved keep-all-stable/no-overwrite policy.
- [ ] Finish native acceptance and report unsupported/unverified host behavior; update truthful new minimum only with evidence. Read the [PF-10 API inventory](.rpiv/artifacts/research/2026-12-01_pf10-host-api-inventory.md) and its limits.
- [ ] Full safe `check:release` exit 0 on the final source; notices source/version/hash review current; dependency lockfile unchanged unless separately scoped. Do not hand-edit main.js/styles.css or approved historical minimum entries.
- [ ] Perform separately approved `npm version X.Y.Z` lifecycle, stable `x.y.z` and numeric exact tag, not a `v` prefix. Validate package/lock/manifest/versions agreement with strict metadata gate; rebuild and rerun full checks after versioning, then `check:publication`. Check real exits, not masked pipelines.
- [ ] Read back versioning diff and freeze the approved source/build assets. Manifest stays desktop-only, nonempty author fields, no empty fundingUrl, concise action-oriented description ending in a period, at most 250 characters. ID remains `radiprotocol`; no incidental migration.
- [ ] Root README.md, LICENSE and manifest.json present; EN/RU use/purpose/desktop/minimum/network/public-submission disclosures accurate. Recheck all current developer policies, copyright notices and review guidelines, not just machine string presence. No client telemetry, self-updating code or obscured purpose; review actual implementation before attesting these properties.
- [ ] Approved keep-all-stable/no-overwrite workflow fingerprint still matches and no destructive retention step has returned. Review any workflow change semantically before updating the gate. Permission for this policy does not permit deletion, asset overwrite, a tag or publication.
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
