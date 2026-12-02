# PF-13 — first native pass and recovery visibility fix

Date: 2026-12-01 MSK. Baseline `9c9c9d16bd41015c74dd09240497518769cc8134`. Code milestone **`2a4c9bb6f43b484dc3ac5a442aad81b3ddfaa940`**, local main.

**Result: recovery defect fixed and verified in a real current Obsidian host. PF-13 as a whole remains OPEN. No publication readiness claim.**

**2026-12-02 follow-up:** the Settings-popout `OPEN_DEFECT` below is no longer established as a plugin defect. Focus-guarded native rechecks on the unchanged build pass in both modes; see [follow-up investigation and limits](2026-12-02_pf13-settings-focus.md). Original observations and unrelated open items are preserved.

## Authorization / actual environment

Роман explicitly authorized downloading/running isolated Obsidian instances and installing the local build only into synthetic vaults. This did not authorize push/tag/version/release/catalogue, production Library transport, real vault access or system/Hermes changes. Retention remains the approved keep-all-stable/no-overwrite policy; this work does not change it.

- Official desktop feed returned **1.15.1**; official ARM64 tarball downloaded from GitHub, SHA-256 **`acc219e57e2630c4936e7655126572b62167ea02c2e66f8c25c948ad072b4e70`**, matching GitHub asset digest. [Release metadata snapshot](2026-12-01_pf13-native/current-release.json).
- Real native title reports Obsidian **1.15.1**; renderer reports Electron **43.8.9**, Chromium **150.0.7871.250**. Linux aarch64, stock light/dark themes, initially 1024×800 and later a 650×850 window.
- Scratch root `/home/hermes/.hermes/cache/scratch/pf13-native-20261201`; separate `home-current`, `config-current`, `cache-current`, user-data-dir and `vault-current`. Xvfb owns a private display; CDP listens only on 127.0.0.1:9233. No `--no-sandbox`, sudo, system service or system configuration change.
- Playwright in a scratch-only venv attached to the real Electron renderer. API calls seeded synthetic notes/protocols and configured scenarios; checks used actual mouse/keyboard events. Faults were explicitly injected into real editor-save Promises, not represented as physical disk failures.
- These are isolated application data/profiles, **not an OS filesystem/network sandbox**. DNS resolver flags are not a firewall. Auto-update was disabled for the isolated host; no production Library action/transport was exercised. Real working/personal vaults were not read or modified.
- Ordinary builds/tests retained `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=`. Built assets were copied explicitly only to the scoped synthetic install; installed bytes were compared to the build.

## Exact minimum: blocked, not replaced by a nearby version

Public GitHub release API `.../releases/tags/v1.7.2` and direct `.../v1.7.2/obsidian-1.7.2.asar.gz` returned **404**. The official [1.7.2 changelog](https://obsidian.md/changelog/2024-09-19-desktop-v1.7.2/) identifies **Catalyst early access**. No account login, download-access workaround or security bypass was attempted. Public 1.7.4 availability was observed but it was **not run** and would not certify 1.7.2. Source minimum remains 1.7.2; any decision to choose a public-release floor is separate.

## Native defect and minimal implementation

Injected rejection **after a real editor save** produced the correct uncertain-write state and one persisted insertion, but Retry saving / Copy protocol result had zero layout boxes. Root had both `rp-state-content-only` and `rp-state-actions`; `runner-session.css` hides the actions container under content-only. [Before screenshot](2026-12-01_pf13-native/current-recovery-hidden-buttons-before.png).

Changed only two production lines in `RunnerSessionHost.renderState()`:

- Output failed/uncertain recovery clears content-only when enabling actions.
- Uncertain conclusion insertion also clears it, including after content-only completion.

No CSS, write/retry algorithm, protocol identity/schema, locale, dependency or metadata changes. Added two behavioral tests for writing → recovery → completion and completed runner → uncertain conclusion insertion → recovery. They assert class exclusivity, recovery controls, return to content-only and no repeated editor mutation.

## Verification evidence

- **RED:** both new tests failed on original source at content-only=false assertions; targeted run exit 1.
- **GREEN:** focused `runner-session-host.test.ts` **77 PASS**, exit 0. Independent read-only reviewer reran **77/77** and found no concrete blocker. Reviewer notes unit tests alone do not prove computed CSS visibility/clipboard, which native rechecks cover for this patch.
- Safe full **`npm run check:release` exit 0**, suite start **19:24:30 MSK**, **2007 PASS / 2 opt-in skipped; 114 passed suites / 1 skipped**. Build/typecheck/lint/planning/consistency/agent docs/CSS/i18n/notices/readiness passed. [Full log](2026-12-01_pf13-native/check-release.log).
- `check:publication` actual **exit 1**, captured explicitly, only the existing `3.7.2 → 1.5.7` history vs source minimum `1.7.2` transition. [Log](2026-12-01_pf13-native/check-publication.log). Neither this check nor a green source gate authorizes publishing.
- Native fixed build: automatic output **and** conclusion after completion expose visible recovery controls; actual Copy clipboard readback matches the injected synthetic text; actual Retry persists exactly **one** insertion. [Output screenshot](2026-12-01_pf13-native/current-recovery-visible-buttons-after.png), [completed conclusion screenshot](2026-12-01_pf13-native/current-completed-draft-recovery-after.png).
- Fixed `main.js`: **624130 bytes**, SHA-256 **`0ebadea23b7352628f7a6d0fa1454842f7ca35f2f4e9d6089c3411ed79ee7bee`**. `styles.css`: 96426 bytes, SHA-256 `274e0dc26b92f74204b36895c0469c729e7c62b5c5bed49a97073671d55cad37`. Manifest remains version 3.7.2, source minimum 1.7.2. Generated outputs were rebuilt, not hand-edited.

## Current-host scenarios actually exercised

See the [raw observation ledger](2026-12-01_pf13-native/native-results.jsonl) and [file/hash manifest](2026-12-01_pf13-native/evidence-manifest.json). Its **39 unique observations** include **33 PASS**, one historical FAIL resolved by the two fixed recovery observations, one NOT_AVAILABLE, one OPEN_DEFECT, one BLOCKED, one OBSERVATION and one OPEN. These counts are **not a fully repeated native test suite**; some PASS entries are setup/bounded checks, and pre-fix unaffected flows were not all repeated after the two-line patch.

- Empty vault / no target / no protocols: actionable guidance; explicit demo creation and first persisted output; demo reuse preserves existing note and protocol bytes before a new answer.
- Run picker: partial name, duplicate filename paths, ArrowDown / Escape / Enter. Editor picker: existing matches precede Create; exact match and empty query suppress Create; no-results Create is visible. No new user protocol was created via that action.
- Floating runner: ordinary free-text answer, plain Enter multiline, Shift+Enter submit; loop free text, loop exit, snippet fill with Shift+Enter; Back/Redo across loop-entry boundary preserves independent draft and note bytes.
- Cursor conclusion insertion including pending input; subsequent automatic append; two local editor buffers for one note agree with persisted bytes. Sidebar conclusion while another note is active writes only to the bound note; real target rename is followed correctly.
- Dirty close-button and focused-control Escape confirmation Cancel retain input. Escape within the answer textarea returns editor focus without closing. Completion and both self-check checkboxes retain dirty conclusion. This is not a promise of persistence on forced shutdown.
- Actual middle-button sidebar-tab close gesture is vetoed; Cancel retains leaf/answer/draft. **Native sidebar tab X is display:none in this host**, so no force-DOM click was used or claimed.
- Actual start-node picker halts at configured free-text Answer without writing its prompt. Gated real save blocks user-close during in-flight output; releasing it persists once and restores loop controls.
- Forced plugin unload disposes runner; bounded sentinel scan of seven synthetic workspace/plugin JSON files found no unsent/uncertain draft markers. This scan is not an exhaustive persistence audit or a claim about physical external sync.
- Node editor: named Question text field, native Tab wrap/Shift+Tab containment, dirty Escape → Cancel retention, Save persisted synthetic node text, Discard preserved saved protocol. Focus-return, child-picker, backdrop and injected editor-save failure were **not** verified.
- Storage in native Settings popout: typing does not persist/rebuild; Apply invokes one settings save and rebuild, invalid traversal leaves saved settings unchanged. Same-window Settings mode: actual folder suggestion ArrowDown+Enter selects only a draft without persisting it.
- Russian runner in narrow light/dark windows: after actual header drag, full panel fits the viewport and each textarea satisfies scrollHeight ≤ clientHeight+1. The existing clamp intentionally preserves only 160 px of header when an old position is restored into a narrower viewport; no new whole-panel clamping policy was implemented. Large draft content still uses its parent scroll area. [Dark](2026-12-01_pf13-native/current-narrow-ru-dark.png), [light](2026-12-01_pf13-native/current-narrow-ru-light.png).

## Concrete open findings / limits

1. **Current default Settings popout folder suggestions: OPEN_DEFECT.** Typing `Proto` / `Protocols` produced no suggestion DOM in either main or Settings window, despite four existing folders and no pageerror. Same plugin/vault in native same-window Settings mode displayed suggestions and accepted real ArrowDown+Enter. Cross-window construction/adoption/lifecycle root cause is not established; do not guess a fix. Manual paths + Apply work. [Actual popout screenshot](2026-12-01_pf13-native/current-popout-folder-suggest.png).
2. **Settings accessibility observation:** AX snapshots show named protocol/snippet path fields, but five checkbox controls and two comboboxes without AX names. This is not an actual screen-reader test and has not been remediated in this recovery patch.
3. Exact minimum, actual screen reader, physical external sync, full two-host matrix, readonly package editor, editor child-picker/backdrop/save-failure/focus return, namespace/persist/rebuild failures, target delete and fake Library reconciliation remain OPEN. No complete catalogue readiness or clinical approval claim.
4. Driver snapshots under this evidence directory capture actual executed subsets. They are **not a turnkey end-to-end rerunner**: they assume the scoped scratch root, host and scenario state; `seed_native.py` refuses overwriting fixtures. Do not execute them from an artifact directory or against a real vault.

## End state

Isolated native app was quit gracefully; tracked process **exit 0**, port **9233 no longer listening**. No lingering native-test continuation. Scratch downloads/venv/synthetic data remain temporary cache; durable evidence above is in the repository. No push, tag, bump, release, real-vault install or catalogue action. Package/lock/manifest, frozen version history, retention workflow and backend/web siblings remain unchanged.
