# PF-10 — host API inventory / compatibility contract

Date: 2026-12-01 MSK. Baseline `08da68275e4b389060bfca0d1076b4b6b076030a`, `main`. Production TypeScript source is unchanged by PF-10. Owner decision: **source/API-based minimum Obsidian 1.7.2; actual host runtime acceptance remains OPEN**. No latest-stable bump, installation or publication.

**2026-12-03 follow-up:** the inventory below is the historical API analysis. The owner selected the first verifiable public release, **1.7.4**, as the new source minimum after its bounded native runtime check; see [PF-13 public minimum](../validation/2026-12-03_pf13-public-minimum.md). No runtime result for 1.7.2 or change to published history.

## Method and coverage

- Read latest PF-09 handoff, original UX plan, root/area guidance, metadata/build/version/consistency/release scripts.
- Two independent read-only reviews plus parent verification of key declarations/call sites. Official installed npm `obsidian@1.12.3` declarations supply `@since`; historical primary declarations distinguish method existence from changed semantics.[1][2][3]
- Parent TypeScript compiler/checker scan: **92 production TypeScript source files**, **148 distinct compiler-resolved host property APIs**. Excluded tests/mocks and imported JSON locale files (the initial count of 94 mistakenly included the two JSON files; corrected after review). The [machine-readable file-level appendix](2026-12-01_pf10-host-api-accesses.json) contains names, declaration `@since` (null means undocumented, NOT newly introduced), and consuming files. No `@since` above 1.7.2 among these resolved accesses. Imports/constructors, override contracts, casts/any and host DOM were separately reviewed; this is static evidence, not proof of all runtime assumptions.
- Imported host symbols: AbstractInputSuggest, App, Editor, EventRef, ItemView, MarkdownView, Menu, Modal, Notice, Plugin, PluginSettingTab, Setting, SuggestModal, TFile, TFolder, Vault, WorkspaceLeaf, requestUrl, setIcon. All exported names occur in the official 1.7.2 declarations.[3]

## Version-setting boundaries

| Host contract | Source call sites | Evidence / fallback |
| --- | --- | --- |
| `WorkspaceLeaf.isDeferred`, `loadIfDeferred` | `src/main.ts:903` | Public since **1.7.2**. Guard is `if (leaf.isDeferred)`; absence is falsy on an older host, but that is not a tested older-host compatibility promise. No separate method guard. Official docs describe awaiting full view load.[3][4] |
| `Workspace.revealLeaf` async completion | `src/main.ts:338,489,548,563,576,919`; `src/views/sidebar-runner-view.ts:327,335` | Current Promise/deferred-load contract since **1.7.2**. The method itself existed in 1.5.7 and 1.6.6 returning `void`: do NOT claim first introduction in 1.7.2. Chosen minimum preserves intended lifecycle semantics without designing a legacy fallback.[1][2][3][5] |
| `AbstractInputSuggest.selectSuggestion` | `src/views/folder-suggest.ts:62` | **1.6.6**, unconditional `super.selectSuggestion`. It is not `SuggestModal.selectSuggestion`; a same-named method on another class in older types is not evidence of this member.[1][2] |
| `FileManager.trashFile` | `src/protocol/protocol-document-store.ts:169`; `src/snippets/snippet-service.ts:293,336` | **1.6.6**, unconditional. Honors the user's trash preference. Do not substitute permanent delete as a compatibility fallback. Absent from 1.5.7, present in 1.6.6.[1][2] |
| `Vault.getAllFolders` | `src/views/folder-suggest.ts:8,16` | **1.6.6**. Capability-checked, `[]` fallback preserves manual input, not completion behavior of the separate `super.selectSuggestion` call.[2] |
| `AbstractInputSuggest` / `setValue` / `getSuggestions` | `src/views/folder-suggest.ts:39,45,51,60` | Declaration annotations 1.4.10 / 1.4.10 / 1.5.7. Below chosen minimum; no exact earlier implementation guarantee inferred from annotations.[1][2][3] |
| `Vault.process` | `src/views/runner-session-host.ts:222` | Public since **1.1.0**, below minimum. File-output path is unconditional. Editor branch is not a missing-process fallback; read→modify would regress PF-01 atomic output. |
| `Vault.createFolder` | `src/utils/vault-utils.ts:12` | Current declaration annotation **1.4.0**, below minimum. |
| `Vault.configDir` | `src/main.ts` service configuration and PF-09 demo setup | Public since **0.11.1**. Retain configured namespace; no hardcoded real-vault inspection. |

## Remaining public API families

The appendix lists exact names/files, including all resolved members in these groups. These groups do not add a documented boundary above 1.7.2; they are not claims of runtime coverage.

- **Plugin / Component / Events:** lifecycle overrides, registerEvent/registerDomEvent, loadData/saveData, addCommand/addSettingTab/registerView/registerEditorExtension, event offref. Public lifecycle/registration contracts; command IDs unchanged. Avoid persisting runtime clinical drafts.
- **App / Workspace / WorkspaceLeaf / View / ItemView:** active Markdown target, getLeavesOfType, iterateAllLeaves, getLeaf/getRightLeaf, setViewState/openFile/detach, reveal; component containers and file/leaf ownership. Deferred boundary described above. Native user closure and forced lifecycle paths are not equivalent.
- **Ephemeral state:** `main.ts:896,898–902`; overrides in `sidebar-runner-view.ts:99,103`, leaf calls `:372,380,385`. View methods are public with 0.9.7 annotations. Leaf methods are public without exact `@since`; both exist in the official 1.5.7 snapshot, so no first-introduction date is invented.[1] Runner state remains transient.
- **Editor / MarkdownView / TextFileView:** getValue/replaceRange, cursor/offset conversion, getSelection, file/editor/getMode. Editor operations have 0.11.11 annotations; methods without `@since` exist in the historical declarations.[1][3]
- **Save classification correction:** `runner-draft-target.ts:19–39` capability-checks editor/getMode/save; saves in `runner-session-host.ts:233,245,1190`. `TextFileView.save(clear?): Promise<void>` is **PUBLIC**, annotated 0.10.12, and present in the official 1.5.7 declarations. A defensive cast does not make it private. `requestSave` is public but debounced (not an awaitable flush) and is not called in production source. One review initially misclassified `save`; primary declarations resolve the disagreement.[1][3]
- **Vault / TAbstractFile / TFile / TFolder / DataAdapter:** discovery, identity/path, create/read/cachedRead/modify/process, folder and adapter operations. Ordinary file/adapter APIs are old public contracts; user-trash behavior adds the 1.6.6 boundary above. Existing package namespace/recovery safety is unchanged.
- **Modal / SuggestModal / Scope:** open/close/contentEl/modalEl/inputEl/scope, setPlaceholder, selection callbacks, scope registration. Existing in-memory tests do not establish native close-before-selection ordering, focus or keyboard routing. SuggestModal's old `@ince` typo is not a new `@since` date.[1][3]
- **Setting / text/button/dropdown/toggle components:** component chaining, disabled/icon/tooltip/value/events. Highest relevant low annotation: setDisabled 1.2.3; button icon/tooltip 1.1.0. Below minimum.
- **Menu / MenuItem / Notice / setIcon:** existing public UI helpers; imported function/class contracts are present in historical declarations. Icon names and visual rendering require real host acceptance.[3]
- **requestUrl / RequestUrlResponse:** public network transport is present in 1.5.7 declarations; exact first introduction is not supplied by current `requestUrl` declaration. Gates/tests use fake transports and never production POST.[1]
- **Obsidian DOM extensions and merged declarations:** Node/Element/HTMLElement helpers (createEl/createDiv/createSpan/createSvg, empty, text/classes/attributes, setCssProps, etc.); the checker also resolves ordinary String startsWith/endsWith through merged host declarations. Null `@since` in appendix is a documentation gap, not evidence of recent introduction. Helpers exist in historical declarations; global DOM/window/HTMLElement assumptions still require pop-out/window acceptance.[1][3]

## Nonpublic / host-structure dependencies — NOT solved by minimum bump

1. `src/views/plugin-menu-view.ts:85`: `app.commands.executeCommandById` is nonpublic, cast then unconditional call. No public version guarantee or capability fallback. Existing native command registration remains a separate access route. Recorded risk; no incidental command architecture rewrite in PF-10.
2. `src/main.ts:867–869`: `app.setting.open/openTabById` is nonpublic convenience. Both methods are capability-checked; PF-09 visibly provides the manual Settings route. This is not a guarantee against exceptions from an existing but changed implementation.
3. `src/views/sidebar-runner-view.ts:182–185` and `runner-tab-close-guard.ts:14–20`: `leaf.tabHeaderEl` and `.workspace-tab-header-inner-close-button` are host internals. Missing structure means native-tab gesture protection may not install/function. Graceful absence is not protection of unsaved text. Programmatic detach/shutdown remain outside cancellable user guard.
4. `src/views/snippet-fill-in-modal.ts:150`: optional `.modal-close-button` query. `Modal.modalEl` is public; the selector/DOM order is host-specific. Keyboard/focus verification stays open.
5. Global document/window/HTMLElement use, including editor form focus: no pop-out/cross-window safety claim from headless tests.

## Metadata and release-history decision

- Public repository canonical owner/name is `shulgarv/protocol-former`; owner account is `shulgarv`, profile `https://github.com/shulgarv`.[6][7] Manifest author/profile updated accordingly. No identity guess from a redirect alone.
- Remove empty `fundingUrl` because no funding-page URL is configured. Existing donation/wallet UI remains unchanged; do NOT say support is not accepted.
- Source minimum changes to 1.7.2. Package/manifest version stays 3.7.2. **All historical versions.json entries remain untouched**, particularly `3.7.2 → 1.5.7`; this is history, not a fresh compatibility certification of that old release.
- Offline source metadata gate permits only that exact transition. The frozen `scripts/published-version-history.json` baseline protects every pre-PF10 history entry against modification/removal in both gates and the bump script. Strict publication metadata requires equality and refuses the source transition. Tag workflow adds the strict gate before existing checks; triggers/assets/retention unchanged. A future authorized version lifecycle must add a new minimum entry without remapping existing history. No bump/tag/push is performed here.

## Runtime matrix / evidence limitations

- **Obsidian 1.7.2: NOT RUN**. Needs a separately authorized synthetic-vault installation/run.
- **Current stable: NOT RUN**. Primary desktop release feed returned `latestVersion: 1.15.1` during this audit; re-read it when actually scheduling the matrix, because this is changing state.[8] Installed npm types 1.12.3 are not the current runtime version.
- An additional historical-declaration typecheck was attempted with a scratch config only. Direct tsc execution was blocked by the lifecycle guard: `_tsc.js` exceeds its 1 MiB scan cap. **No bypass or system configuration change attempted; this historical typecheck is NOT a pass.** Normal repository build/check results are recorded separately in validation.
- Automated editor/output/lifecycle tests cannot prove Obsidian native insertion/focus/sync/SuggestModal ordering or screen-reader behavior. API minimum is honest but not catalogue readiness.

## Sources

[1] https://raw.githubusercontent.com/obsidianmd/obsidian-api/2218ab285557/obsidian.d.ts
[2] https://raw.githubusercontent.com/obsidianmd/obsidian-api/f20b17e38ccf/obsidian.d.ts
[3] https://raw.githubusercontent.com/obsidianmd/obsidian-api/6933c6227617/obsidian.d.ts
[4] https://docs.obsidian.md/Reference/TypeScript+API/WorkspaceLeaf/loadIfDeferred
[5] https://docs.obsidian.md/Reference/TypeScript+API/Workspace/revealLeaf
[6] https://api.github.com/repos/shulgarv/protocol-former
[7] https://api.github.com/users/shulgarv
[8] https://raw.githubusercontent.com/obsidianmd/obsidian-releases/master/desktop-releases.json
