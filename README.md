# Protocol Former

[Русская версия](README.ru.md)

Protocol Former is an [Obsidian](https://obsidian.md) plugin for radiologists who want to run structured examination protocols inside their reporting vault. It turns a protocol into a guided clinical checklist: choose the relevant branch, insert prepared report text or snippets, repeat sections for multiple findings, and write the generated text into the note bound to the session.

Protocols are authored as **`.rp.json`** files in the built-in visual protocol editor.

## What Protocol Former helps with

- **Standardized radiology reporting.** Encode local protocols, modality workflows, follow-up recommendations, or structured report templates as reusable decision trees.
- **Guided branching.** Question and answer nodes let the radiologist choose the clinically appropriate path without searching through long static templates.
- **Reusable report fragments.** Snippet nodes insert prepared text from a configurable snippet folder. Markdown templates can ask for placeholders such as free text or choice, filled during protocol execution.
- **Repeated findings.** Loop nodes support workflows such as multiple lesions, multiple nodules, repeated measurements, or several anatomical levels.
- **Note-anchored execution.** The runner opens below the note text, in a floating panel or in the right sidebar, and appends the selected protocol output to the bound Markdown note.
- **Visual protocol authoring.** The protocol editor supports start, question, answer, snippet, and loop nodes connected as a graph. (Existing text-block nodes from older versions remain supported — see the compatibility note below.)

## Typical clinical workflow

1. Open or create the Markdown note for the examination report.
2. Choose **Run protocol** from the command palette.
3. Select a protocol from the configured protocol folder.
4. Answer each clinical question in the runner.
5. Fill snippet placeholders when prompted.
6. Review the generated text appended to the note and edit it as needed before final reporting.

Protocol Former is a documentation aid. The radiologist remains responsible for clinical judgment, wording, and final report validation.

## Installation

Protocol Former is a desktop-only plugin.

**Current source compatibility:** Obsidian Desktop **1.7.4 or newer**. See the [compatibility notes](RELEASE_READINESS.md#compatibility-and-native-evidence) for the scope of native testing. Older releases retain the minimum in their own manifests.

### BRAT (recommended)

1. Install the [Obsidian BRAT plugin](https://github.com/TfTHacker/obsidian42-brat).
2. In BRAT settings, choose **Add Beta plugin** and paste the GitHub URL of this repository.
3. Enable **Protocol Former** in Obsidian's Community plugins list.

### Manual installation

1. Download `main.js`, `styles.css`, and `manifest.json` from the [GitHub Releases](https://github.com/shulgarv/protocol-former/releases) page.
2. Copy those files into `<your-vault>/.obsidian/plugins/radiprotocol/`.
3. Reload Obsidian.
4. Enable **Protocol Former** in Obsidian's Community plugins list.

> **Compatibility.** The visible name is **Protocol Former**. The plugin ID and install folder remain `radiprotocol`; settings paths, view and command IDs, and the `.rp.json` schema are preserved.

## Run your first protocol

1. Install and enable the desktop plugin using the steps above.
2. Open or create a Markdown note for output. If no Markdown note is active, **Run protocol** lets you choose an existing one.
3. Set **Protocol folder** in Protocol Former settings and select **Apply paths** (for example `Protocols`).
4. Run **Run protocol** from the command palette or plugin menu. Select a protocol from the picker. If the folder has no protocols, use **Create protocol** to open the editor picker, create and save your protocol, then run **Run protocol** again.
5. Follow the runner prompts; the protocol's output goes into the selected note.

Local authoring and execution work offline. To browse shared protocols, choose **Open Community library**, a separate, optional network-backed action.

## Setup

1. Open Protocol Former settings.
2. Set **Protocol folder** to the vault-relative folder that contains `.rp.json` protocol files. The default is `Protocols`; an empty value disables the protocol picker.
3. Set **Snippet folder** to the vault-relative folder that contains snippet Markdown files. The default is `Snippets`.
4. Choose the preferred text separator for accumulated report text: newline or space.
5. Select the interface language if needed.
6. Choose **Runner position** and optionally enable **Conclusion draft in runner**.

## Commands

Protocol Former adds the following commands. No command has a default global hotkey.

| Command | What it does |
|---|---|
| **Run protocol** | Choose a `.rp.json` file and start a session bound to the active Markdown note. The session uses the configured runner position. |
| **Start from specific node** | Choose a protocol and a start node, then start a session from that node. Useful for testing one branch. Requires an active Markdown note. |
| **Open protocol editor** | Choose or create a `.rp.json` file and open the visual editor. |
| **Insert snippet** | Pick a snippet and insert it at the cursor of the active Markdown note, or append it when no editor is available. |
| **Insert phrase from trigger** | Replace the word before the cursor with a hotkey-mode insertion phrase. Assign a hotkey in Settings → Hotkeys; auto-replacement phrases do not need this command. |
| **Create snippet from selection** | Create a new snippet using the current editor selection as the initial template. |
| **Open snippet manager** | Open the snippet manager view. |
| **Open community library** | Open the community library view. |
| **Export protocol as library package** | Choose a protocol and open the export modal: save a release bundle to the vault, or submit it to the community library. |
| **Open plugin menu** | Reveal the persistent Protocol Former menu in the right sidebar. |
| **Find and customize hotkeys** | Search by action or press a shortcut. Change or reset runner and draft shortcuts, or open Obsidian’s hotkeys for a global command. |
| **Edit current question** | Edit the question or its options (`E`). |
| **Skip the current question** | Advance without a preset answer (`S`). |
| **Focus the bound note** | Move from the runner to the note for this session (`F`). |
| **Focus the conclusion draft** | Reveal the bound draft (`C`). |
| **Close the runner** | Request close, checking for pending work (`Esc`). |
| **Switch focus between note and sidebar** | Toggle between the Markdown editor and its sidebar runner, or the plugin menu when the note has no sidebar runner. Assign a shortcut, e.g. `Ctrl+Shift+J` (`Cmd+Shift+J` on macOS), if it is free. |

To assign a hotkey, open **Settings → Hotkeys**, search for the command name (for example, `Run protocol`), and click the **+** button. Obsidian stores hotkeys separately for each vault.

The accent outline follows keyboard focus except in the integrated note, where the runner background indicates focus. Switching back to the note keeps the caret or selection. The shortcut does not open a closed note or switch it out of reading mode.

### Using the plugin menu

**Open plugin menu** focuses the first visible button. `Tab` / `Shift+Tab` move between buttons and can leave the menu. `j` / `k` move down / up and wrap at the ends; they follow physical key positions. `Enter` or `Space` activates the focused button, which has an accent outline. Under **Settings → Protocol Former → Protocol Former menu items**, uncheck any item to hide it. Hidden items still work from the command palette and installed hotkeys.

### Keyboard shortcuts inside the runner

The runner takes focus when it opens and returns focus to itself after each action, so the next key lands in the runner. It never takes focus back while you are typing in the note. Typing in a text field is never intercepted. Letters and digits match physical key positions, so the Russian layout works without remapping, and a small hint row above the runner buttons lists the shortcuts available right now.

| Key | Action |
|---|---|
| `1`–`9` | Choose the matching option: answers, question transitions, snippet branches, loop body or exit. |
| `Z` | Back one step. |
| `X` | Redo the undone step. |
| `S` | Skip the current question (when it has preset answers). |
| `Backspace` | Alias of `Z`. |
| `Ctrl+←` or `Alt+←` | Back one step (legacy alias). |
| `Ctrl+→` or `Alt+→` | Redo the undone step (legacy alias). |
| `F` | Focus the bound note at any step. In the integrated runner, start a manual answer if Skip is available. |
| `E` | Edit the current question. |
| `C` | Focus the conclusion draft. |
| `Alt+↑` / `Alt+↓` or `Alt+K` / `Alt+J` | Move focus between draft fields and items. |
| `Alt+Shift+↑` / `Alt+Shift+↓` or `Alt+Shift+K` / `Alt+Shift+J` | Move the focused item up or down, including into an adjacent block. Focus follows the item. |
| `Alt+PageUp` / `Alt+PageDown` | Jump to the previous or next draft block, opening it if folded. |
| `Alt+Enter` | Append a draft block and focus its heading. |
| `V` | Insert the conclusion draft into the bound note. |
| `H` | Show or hide the hint row. |
| `Esc` | Close the runner when focus is not in a text field. If the conclusion draft contains uninserted text, Protocol Former asks before discarding it. |
| `Ctrl+Space` | Confirm a manual answer in the integrated runner or confirm snippet fields. |
| `Shift+Enter` | Legacy shortcut to confirm snippet fields. |
| `Enter` | Add the current line as an item in the conclusion draft. |
| `Shift+Enter` in the draft | Insert a line break instead of adding an item. |
| `Tab` / `Shift+Tab` | Move focus forward or backward. |
| `j` / `k` / `Tab` / `Shift+Tab` | Move through snippet picker results when the result list has focus. `Tab` from the last row and `Shift+Tab` from the first row leave the list for the next control (the first row hands focus back to the search field). |

Only the first nine options of a step are numbered; longer lists stay reachable with `Tab` and the mouse. The table lists defaults. Native navigation and legacy aliases are listed for reference. The hint row is shown by default: turn it off in **Settings → Protocol Former → Show keyboard hints in the runner**, and open the full shortcut reference from the same place. `H` still toggles the row for the current session.

Under **Settings → Protocol Former → Find and customize hotkeys**, click **+** beside a runner or draft action to add another shortcut. Click a shortcut to replace it, **×** to remove it, or **Reset** to restore the full default set for that action. If another action in the same context uses the shortcut, the plugin names it and prevents reassignment. Overlaps with global shortcuts that Obsidian exposes are shown as warnings. Edit global shortcuts in Obsidian.

To reorder draft items from the keyboard, press `Alt+↑` after `Enter` to focus the last item instead of the new-item field. Each press of `Alt+Shift+↑` / `↓` or `Alt+Shift+K` / `J` moves the item one position.

Inside the snippet fill-in modal the caret starts in the first question, so no `Tab` is needed to begin typing. Each question is a single `Tab` stop: `Tab`/`Shift+Tab` move between whole questions, and the active question — including a free-text field — is outlined as the focus indicator. Inside a choice question the arrow keys move between its options and the `✎` Custom toggle, `1`–`9` toggle the numbered option without leaving the question (each pill shows its number, and digits still type themselves inside a text field), and `0` opens the Custom override and places the caret in its field. Selecting an option adds no extra stop: the next `Tab` goes straight to the next question. `Ctrl+Space` confirms from anywhere in the modal; `Shift+Enter` keeps working as a legacy alias.

### Runner position

Choose **Settings → Protocol Former → Runner position** for new sessions. Existing floating and sidebar preferences are preserved.

- **In the note.** The current question sits below the last line in editing mode, with the draft on the right. It is not part of Markdown. Scrolling up docks the question at the bottom of the editor. You can turn off **Keep the question in place in the note**. When the editor is unavailable the question moves to the sidebar. Closing that session tab closes the integrated runner too.

- **Floating panel (default).** The runner is a draggable, resizable panel over the note. Its position and size are remembered across sessions. Several sessions for different protocols or notes can be open at once.
- **Right sidebar.** After you select a protocol, focus moves to the runner so you can use the number keys without clicking. Each note gets at most one sidebar runner: launching again focuses the existing session. Close it to start a new one. Switching back to a note reveals its runner without moving focus out of the editor. If the active note differs from the bound note, the runner shows a **Focus note** button.
- **Button size.** In Settings → Protocol Former, set **Menu button size** and **Sidebar runner button size** separately (10–200%, default 100%). Drag the slider or enter a whole percentage and press Enter or leave the field. This does not change the floating runner or Obsidian's zoom.

**Focus the note.** Press `F` in any runner to focus the bound note in editing mode without advancing. In the integrated runner, if Skip is available, `F` also starts a manual answer at the end of the note. Write the answer there, then press `Ctrl+Space` to follow the normal skip path without inserting it again. `Esc` in manual mode keeps both the text and the current question.

**Older protocols.** Free-text Answer nodes block the run. In the protocol editor, open each node marked with a warning, check the button label and choose **Save as regular answer**. Enter only the text you want inserted into the note, or leave it blank to continue without inserting text. Snippet placeholders are unchanged.

The focus switch command also toggles between editor and integrated runner. Use `Z` to go back without removing note text, `C` to focus the draft and `Esc` in the draft to return. Hints start hidden (`H`). The integrated runner puts answers on the same row when possible and omits the action toolbar. Folder snippets open a searchable dialog scoped to that folder. After insertion you can immediately choose the next answer. A completed session closes on its own when there is nothing left to insert, so no empty panel remains in the note; with text in the conclusion draft or a self-check, it stays open until you finish there.

Runner sessions are transient: they are not restored after Obsidian restarts, and their state is not saved in plugin settings.

### Editing a question during a run

Press `E` (or click the **pencil** in floating/sidebar mode). Edit the question and option names directly. Renaming an answer does not change its inserted text. Renaming a shared node affects its other questions too.

**+ Answer** and **+ Snippet** open a separate dialog for the new option. If the options lead to different steps, choose where to continue. In a loop, the new option returns to the current question. Click **Add** to return to the list and make further changes.

The **trash icon** marks an unshared child and its edges for deletion. Undo this with the arrow in the same row before saving. Subtrees and snippet files are not deleted. Deletion is blocked if the graph would become invalid or the session needs the node as a starting point or for Back. Deletion clears Redo, not previously inserted text.

**Save** updates the `.rp.json` file and shows the changes immediately at the same step. Your answers, history and draft stay in the session. Back undoes a step, not a protocol edit. Do not enter patient data in the template. Installed library protocols are read-only.

## Conclusion draft

All three modes support a session-only draft. Give the first block a heading such as `Conclusion:`, click **+ Add block** and name the second `Recommendations:`. Headings are optional; type the colon if needed. Press **Enter** to add an item. Drag the handle to move items within or across blocks. Use the arrows to reorder blocks; only empty blocks can be removed.

Under **Settings → Protocol Former → Conclusion draft size**, use the slider or enter a percentage (**10–200%**, default **100%**). This scales the draft text and controls in all runner modes without resizing the menu or the answer buttons.

**Insert conclusion** inserts the entire draft, including uncommitted input, **in the note bound to this runner**. That note must be open in editing mode. The integrated runner appends after a blank line; other modes insert at the last cursor position. Headings go above items. Items are joined with newlines and blocks with a blank line. Empty blocks are omitted. The draft remains visible after insertion; pressing the button again inserts the entire text again rather than updating an earlier insertion.

Protocol navigation, Back and Redo leave the draft unchanged. Uninserted text prevents automatic close on protocol or self-check completion. Closing through the Runner button, Escape outside a text field, the tab X or middle-click asks before discarding uninserted text. The native tab gesture guard depends on Obsidian's UI; command/menu closes, plugin unload and application exit are not intercepted.

A protocol can provide a **conclusion draft preset**. Open the protocol in the Protocol Editor, click the pencil button in the floating toolbar, and set up headings and items (one per line). Blocks may start empty. Older presets open as one block without a heading. The blocks appear in the draft as soon as a Runner session for that protocol starts and are stored in the `.rp.json` file. An untouched preset is treated as the starting template: it does not block completion and does not trigger the discard confirmation. Any edit after startup makes the draft uninserted again.

The session draft itself exists **only for the current run**. It is not saved in protocol files or settings and does not survive a restart. The feature is enabled by default; the **Conclusion draft in runner** setting applies to new runs.

## Text expansion

Protocol Former can insert longer text from a short trigger, so a separate Substitutions or Text Snippets plugin is no longer needed. It works in the conclusion draft, snippet fill-in fields, and — optionally — the note editor.

Enable it in **Settings → Protocol Former → Text expansion**, then open **Insertion phrases**. Each row is a pair: the trigger on the left and the insertion on the right. The search field at the top filters a long list by trigger or insertion; **Add phrase** adds a new row at the top. The icon button switches the row between two modes:

- **Auto-replacement** — the trigger is replaced as soon as it is complete: `-->` becomes `→`. Press **Backspace** immediately to bring back the typed trigger and keep typing. The next Backspace deletes normally.
- **Hotkey insertion** — the typed word stays as it is until you run **Insert phrase from trigger** from the command palette or its hotkey. Type the trigger, press the chord, and the word is replaced. The command matches any phrase, including auto-replacement ones; assign the chord in **Settings → Hotkeys** (no default is set).

In a replacement, `\n`, `\t`, `\b` and `\\` are character escapes, `$nl$` inserts a line break, and `$end$` marks where the caret lands after expansion (default: the end). Triggers cannot contain spaces; a row with an empty or multi-word trigger is marked invalid and ignored.

Notes and limits:

- Expansion applies to direct typing only; pasted text is never rewritten.
- Hotkey insertion touches only Protocol Former's own fields and the note editor. It cannot rewrite a search box or another plugin's input, and it follows the **Expand in the note editor** toggle.
- In plugin text fields the replacement bypasses the browser's native undo (one Ctrl+Z does not restore the trigger). The note editor keeps its normal undo history.
- The 3.6.21 `trigger => replacement` list is migrated automatically: rows become auto-replacement phrases, except rows from the old **On Space** mode, which become hotkey phrases.
- If another expansion plugin is still enabled, turn it off to avoid double expansion in the note editor.

## Self-check

A protocol can define a completion checklist. In the protocol editor, open the checklist button in the floating toolbar to enable the self-check and add items. After the final question, the runner shows the checklist instead of closing immediately. The floating and sidebar runners close when every item is checked unless the draft still has uninserted text. The integrated runner keeps the checked list visible with a colored background.

## Community library

The community library lets you browse and install published protocols without leaving Obsidian. The catalog and moderation service are external to this repository: Protocol Former is the client, not the registry host.

Protocol Former ships with bundled catalog endpoints (`https://library.radiprotocol.pro`, with `https://radiprotocol.pages.dev` as a mirror), so the library works without configuration. An explicit **Advanced → Library registry URL** replaces the bundled endpoints; leave it empty to use them. Invalid or non-HTTPS values make the catalog unavailable.

If the registry cannot be reached, the view shows an unavailable banner and serves the last cached catalog when one exists.

### Installing a package

1. Run **Open community library**.
2. Browse, search, or filter the catalog, then open a package to review its protocol title and snippet paths with their SHA-256 hashes.
3. Choose **Install**. Protocol Former downloads the full release again, verifies its hashes and protocol graph, and commits snippets, protocol, then the Installed marker.
4. Wait for the progress dialog to report success. The package appears under **Installed**, and its protocol becomes available in the normal protocol pickers once Obsidian indexes the new file.
5. If the dialog reports that indexing is still pending, the package is already committed; do not reinstall it. It may appear in the picker shortly. Refresh the Community library view to confirm the Installed record.

Installed package files live under a managed `library/<package>/<version>/` namespace inside the configured protocol and snippet folders. They are read-only in Protocol Former; use **Uninstall** from the Installed section to remove only package-owned files.

**Import from file…** installs a release bundle JSON from the vault through the same verification and transaction path. This is useful for offline sharing and for reviewing a package before publication.

### Publishing a package

**Export protocol as library package** opens the export modal for a selected protocol. The modal offers two paths:

- **Save to this vault** writes the release bundle as a JSON file into the chosen folder.
- **Send to the Community Library** submits the bundle for moderation.

Submission requires explicit confirmation that the package may be published publicly and that you hold the rights to distribute it. The Community Library is public: never include patient data or real case identifiers. A moderator reviews every submission; the plugin records the submission locally and links to the moderation PR.

The **My submissions** section of the library view shows attempts made from this vault. It is local bookkeeping, not an account sync. Use **Check status** to reconcile an attempt against the registry, **Retry** for a failed or unknown attempt, and **Delete record** to remove only the local record; it does not affect the moderation PR.

> **Trust boundary.** SHA-256 verifies that downloaded contents match the release manifest. It does **not** authenticate the publisher or prove who created the package.

## Creating a protocol

1. Run **Open protocol editor**.
2. Create or open a `.rp.json` protocol file in the configured protocol folder. New protocols already contain a Start node.
3. Add clinical **Question** nodes and connect them to **Answer** nodes or other protocol nodes.
4. Chain **Answer** nodes for fixed pass-through report text (`Question → Answer1 → Answer2`): select Answer1 to append it, and downstream Answer2 is appended automatically without another click.
5. Use **Snippet** nodes to insert reusable report fragments from a file or folder.
6. Use **Loop** nodes when the same reporting section may need to be repeated.
7. Optionally define a self-check checklist in the editor toolbar.
8. Optionally define a conclusion draft preset with the pencil button in the editor toolbar; its lines prefill the Runner draft on every new run.
9. Save the protocol and test it with **Run protocol** on a Markdown note.

> **Text block compatibility.** New protocols no longer offer a **Text block** node type in the creation menu — chain **Answer** nodes instead. Existing protocols that contain `text-block` nodes (including snippet-backed ones) continue to load, run, edit, and appear in **Start from specific node**; you do not need to migrate them.

## Snippets

Select a description in a note and run **Create snippet from selection**. In the builder, select the words to replace and choose **Text** or **Choice**. Use **+ Field** to insert a field at the cursor. Paste choices one per line. Remove patient-specific text from the template and its options before saving.

Choice fields display their first option and text fields display their label. These are hints, not default answers. Click a field to edit it, change question order or turn it back into text. **Preview** lets you try filling the draft without saving or inserting anything into the note. **Esc** returns to editing.

Protocol Former supports two Markdown snippet formats, both stored as `.md` files in the snippet folder:

- **Plain Markdown snippets**: the file contents are inserted as written, with no placeholder substitution.
- **Markdown templates**: a `.md` file with a YAML-like frontmatter block that declares placeholders. Supported placeholder types are **free text** and **choice** (with optional predefined options). Placeholders are filled during protocol execution and substituted into the template body via `{{id}}` tokens.

A snippet node can point to a specific snippet file or to a directory. When it points to a directory, the runner lets the user choose one snippet from that directory during execution.

> **Legacy JSON snippets.** Older versions stored snippets as `.json` files. These legacy files are **not converted or deleted** — they are left untouched on disk but are no longer listed, searchable, or insertable. To keep using their content, recreate them as frontmatter-backed Markdown templates and update the protocol's snippet references.

## Network and privacy

Local protocol authoring and execution work offline, without a plugin account. The optional Community Library uses `https://library.radiprotocol.pro` and the mirror `https://radiprotocol.pages.dev` (or your explicit HTTPS registry override) to retrieve the catalog and package contents. Library views/actions can refresh these remote resources; core note output does not require the library.

**Send to the Community Library** sends the selected package, metadata and request ID by `POST /api/submit` to the chosen registry for moderation through a public GitHub pull request. **Check status** uses `GET /api/submissions/<requestId>`; opening the PR link contacts GitHub. Interrupted submissions are reconciled by GET, not automatically posted again. Public submission requires explicit consent: never include patient data or real case identifiers. Saving an export to this vault is a separate local action.

Clinical note output and session drafts are not submission payloads. Review the selected package before consenting; the plugin cannot establish that user-authored protocol/snippet content is anonymized. Session answers/conclusion drafts are not saved to plugin settings or workspace recovery and do not survive restart. This client documentation does not attest to an external registry's retention, logs or privacy policy. The Community Library is not the official Obsidian Community Plugins directory.

## Where data lives

- Protocol files live in the configured **Protocol folder**; snippets live in the configured **Snippet folder**.
- Installed library packages live in `library/<package>/<version>/` inside those folders.
- Library bookkeeping (installed records, catalog cache, submissions, transaction journal) lives in `.radiprotocol/library/`.
- Plugin settings live in `.obsidian/plugins/radiprotocol/data.json` and are managed by Obsidian.

Back up the vault normally; Protocol Former keeps no separate database.

## For contributors

Requirements: Node.js 22 and npm.

```bash
npm ci
export OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=
npm run check   # build, lint, tests, metadata, locale and README checks
```

For a live development vault, copy `.env.example` to `.env` and set `OBSIDIAN_DEV_VAULT_PATH`. `npm run dev` watches the source and copies `main.js`, `styles.css`, and `manifest.json` into that vault's plugin folder. The dev build does not run `tsc`; run `npm run build` before committing.

Repository hooks live in `.githooks/` and are optional for each local clone. To enable them, run:

`git config core.hooksPath .githooks`

The pre-commit hook runs staged TypeScript/CSS lint plus affected Vitest tests. The pre-push hook runs `npm run check`. Bypass hooks only when you have a clear reason and run the equivalent checks manually before opening a pull request.

See [the project map](AGENTS.md) for architecture and development conventions, and the [release checklist](RELEASE_READINESS.md) for compatibility testing, automated preflight and publication.

### Bundled third-party code

[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) records the notices for bundled dependencies. The same text is embedded in `main.js`; no fourth install file is required. Run `npm run check:notices` to verify the built bundle and its local esbuild report.

## License

Released under the terms of the [LICENSE](LICENSE) file in this repository.
