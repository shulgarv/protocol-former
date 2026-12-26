# Protocol Former user guide

[Installation and first run](../README.md) · [Commands](../README.md#commands) · [Русская версия](guide.ru.md)

[Create a protocol](#creating-a-protocol) · [Runner](#runner-position) · [Shortcuts](#keyboard-shortcuts) · [Edit a question](#editing-a-question-during-a-run) · [Draft](#conclusion-draft) · [Self-check](#self-check) · [Snippets](#snippets) · [Text expansion](#text-expansion) · [Library](#community-library)

## Creating a protocol

Try a two-answer protocol in a test note:

1. Run **Open protocol editor**, type a name and create a `.rp.json` file. It already has a **Start** node.
2. Connect **Start** to a **Question** named `Comparison available?`. In the question dialog, click **Add answer** twice.
3. Set the first button label to `Yes` and its answer text to `Comparison available.` Set the other to `No` and `No comparison available.` The label appears in the runner; only the answer text goes into the note.
4. Click **Save**. Two answer cards appear on the canvas, already connected to the question. Open the test note and choose **Run protocol**. Select `No` and check that the note contains `No comparison available.`

Double-click an existing answer card to edit it. For a button that continues without inserting text, enter a label and leave the text to insert blank. You can still draw connections manually. Look under **Advanced** on the relevant node for the separator, loop and start point settings.

**On the canvas.** Hover over a card or use `Tab` to focus it and highlight its connections. On a question, click **+** to start typing a new answer. The numbered arrow collapses or expands answer branches on the canvas. The number counts only the options you can collapse. Shared nodes, start points and answers with warnings stay visible. Collapsing branches does not change the file or affect a run.

**Navigating.** Click the compass icon **Overview** in the editor toolbar to search visible nodes by text or kind and jump to one; the editor centers the node and flashes its outline. **Show all** fits the whole protocol into the canvas. Hold `Ctrl` (`Cmd` on Mac) and scroll to zoom; the current percentage appears briefly in the corner.

**Builder.** Click the tree icon **Builder: show answers inside questions** in the editor toolbar. Simple answers appear inside their question in the specified order. Drag from the dot beside an answer (below it in vertical layout) to continue its branch. The editor makes room for expanded cards without changing saved coordinates.

Click the question text or an answer row to edit it on the canvas. Choose **Save** or press `Ctrl+Enter` (`Cmd+Enter` on Mac) to confirm, or `Esc` to cancel. Choose **…** for all answer settings. Shared nodes, answers with warnings, start points and loop options stay separate. To edit the connection between a question and an embedded answer, turn off Builder with the same button.

To extend the example:

- **Fixed text:** chain answers (`Question → Answer 1 → Answer 2`). Choosing the first inserts both in sequence. Set the default **Text separator** to newline or space in settings, or override it per node.
- **Reusable text:** connect a [snippet](#snippets) to a file or folder.
- **Repeated findings:** enable **Loop** on a question. Mark at least one outgoing connection **This edge exits the loop** and leave at least one unmarked for the loop body.
- **Test one branch:** enable **Show in “start from node” command** on a node, save, then use **Start from specific node** with a Markdown note active.

**Older protocols:** free-text Answer nodes block launch. Open each flagged node, check its label, enter only the text to insert (or leave it blank to continue silently) and choose **Save as regular answer**. Snippet fields are unaffected. Existing `text-block` nodes, including snippet-backed ones, still work and can be edited or enabled as start points. Use chained answers for new ones.

## Runner position

Open the note in editing mode. The question appears below the last line, outside the Markdown text. The conclusion draft stays on the right. In reading mode or while the note is closed, the question is hidden. Reopen the same note in editing mode to continue.

Each note has one session. Launching again focuses that session. Close its tab on the right to end it before starting another.

The question docks at the bottom when you scroll up. Disable **Keep the question in place in the note** to change how it follows the text. Answers share a row when possible; there is no action toolbar. Folder snippets open a searchable dialog scoped to that folder.

**Manual answer:** `F` focuses the bound note without advancing. When Skip is available, it also starts a manual answer on a new line at the end of the note. Type there and press `Ctrl+Space` to follow the skip path without inserting the answer twice. `Esc` keeps the text and returns to the same question; without typing it also removes the empty line.

**Focus:** switch between the editor and the question without losing the caret or selection. The command does not reopen a closed note or exit reading mode.

**Sizing:** adjust menu buttons and draft size independently (10–200%, default 100%). These settings do not change Obsidian’s zoom.

## Keyboard shortcuts

Letters and digits follow physical keys across keyboard layouts. Runner shortcuts do not take over ordinary typing. `H` toggles hints for this session. Hints start hidden unless enabled in settings.

| Default | Action |
| --- | --- |
| `1`–`9` | Choose an answer, transition, snippet or loop branch. Use `Tab` or the mouse for later options. |
| `Z` / `X` | Back / Redo. Going back does not remove text already written to the note. |
| `Backspace`, `Ctrl+←` or `Alt+←` | Also go back. `Ctrl+→` or `Alt+→` redo. |
| `S` / `E` | Skip a question with preset answers / edit the current question. |
| `F` / `C` / `V` | Focus the bound note / focus the draft / insert the draft. |
| `Esc` | Close outside text fields. In the draft or manual answer, return to the runner. |
| `Tab` / `Shift+Tab` | Move forward / backward through controls. |
| `Enter` / `Shift+Enter` in the draft | Add an item / insert a line break. |
| `Alt+Enter` | Add a block at the end and focus its heading. |
| `Alt+↑` / `Alt+↓` or `Alt+K` / `Alt+J` | Move between draft fields and items. After adding an item, `Alt+↑` focuses it. |
| `Alt+Shift+↑` / `Alt+Shift+↓` or `Alt+Shift+K` / `Alt+Shift+J` | Move the focused item one place, including across blocks. |
| `Alt+PageUp` / `Alt+PageDown` | Jump to the previous / next block, opening it if folded. |

**Find and customize hotkeys:** use **+** to add another shortcut, click one to replace it, **×** to remove it or **Reset** to restore all defaults for the action. Conflicts in the same context are blocked. Known global overlaps give a warning; edit those shortcuts in Obsidian.

**Open plugin menu** focuses its first visible button. `j` / `k` wrap through buttons; `Tab` / `Shift+Tab` can leave the menu. `Enter` or `Space` activates the button. Hiding an item in **Protocol Former menu items** does not disable its command or hotkey.

## Editing a question during a run

Press `E`. Change the question or option labels. Renaming an answer does not change its inserted text. Renaming a shared node changes its label for other questions too.

- **+ Answer** or **+ Snippet** opens a dialog. Choose a continuation if routes differ. A new loop option returns to the current question. **Add** returns to the list for more edits.
- The trash icon marks an unshared child and its connections for deletion. Undo with the row arrow before saving. Subtrees and snippet files are not deleted. The editor protects graph validity, the starting point and Back history. Deletion clears Redo.
- **Save** updates the `.rp.json` template for future runs and refreshes the current step without resetting answers, history or draft. Back does not undo template edits. Keep patient data out of templates. Installed library protocols are read-only.

## Conclusion draft

**Conclusion draft in runner** is enabled by default for new runs. Give the first block a heading such as `Conclusion:` and use **+ Add block** for `Recommendations:`. Headings are optional; type the colon if needed. Drag items between blocks or use the [keyboard](#keyboard-shortcuts). Arrows reorder blocks. Only empty blocks can be removed.

**Insert conclusion** inserts the entire draft, including the current input, into the bound note. Keep that note open in editing mode. The draft is appended after a blank line. Headings come first, items use separate lines and nonempty blocks are separated by a blank line. **Inserting again duplicates the text** rather than updating it.

Back and Redo leave the draft alone. Uninserted text prevents automatic closure. The runner asks before discarding it on close. The tab X and middle-click guard depends on Obsidian’s UI; native commands, menus, plugin unload or application exit can bypass it. A session draft is not saved or restored.

**Preset:** use the pencil in the protocol editor toolbar to store headings and items (one per line) in `.rp.json`. Blocks can start empty. Older presets open as one untitled block. An untouched preset does not block completion or prompt on close; editing it marks the session draft as uninserted.

## Self-check

Use the checklist button in the protocol editor toolbar to enable a final checklist and add items. When all items are checked, the list stays visible with a colored background. Without a checklist or pending draft, it closes automatically on completion.

## Snippets

Select text in a note and run **Create snippet from selection**. Select variable words and choose **Text** or **Choice**, or insert **+ Field** at the cursor. Paste choices one per line. Remove patient-specific text from both the template and its options.

The first choice or field label is a hint, not a default answer. Click a field to edit it, reorder questions or turn it back into text. **Preview** lets you rehearse without saving or inserting. `Esc` returns to editing.

- A **file** node target uses that snippet directly. A **folder** lets you choose at runtime. In picker results `j` / `k` and `Tab` / `Shift+Tab` navigate; tabbing past the ends leaves the list.
- In the fill dialog the first question has focus. `Tab` / `Shift+Tab` move by question. Arrows navigate choices, `1`–`9` toggle them and `0` opens a custom answer. Digits still type normally in text fields. `Ctrl+Space` or `Shift+Enter` confirms.
- Plain `.md` files insert as written. Markdown templates declare text and choice fields in frontmatter and reference them with `{{id}}` in the body. Old `.json` snippets are neither listed nor converted or deleted. Recreate them as Markdown templates and update the protocol references.

## Text expansion

Enable **Text expansion** in settings and open **Insertion phrases**. Search by trigger or replacement. **Add phrase** adds a row at the top; use its icon to choose a mode. Expansion works in the draft and snippet fields, and optionally in the note editor.

- **Auto-replacement** expands as you type, for example `-->` to `→`. Press `Backspace` immediately to restore the trigger. Pasting does not trigger expansion.
- **Hotkey insertion** waits for **Insert phrase from trigger**. Assign a shortcut in Obsidian. The command also matches automatic phrases, respects **Expand in the note editor** and ignores unrelated inputs.

Triggers must be nonempty and contain no spaces. Replacements support `\n`, `\t`, `\b` and `\\`. `$nl$` inserts a line break; `$end$` places the caret (otherwise at the end).

The editor keeps normal undo history. Plugin fields bypass browser undo, so `Ctrl+Z` will not restore the trigger. Disable competing expansion plugins to avoid double replacements. Old `trigger => replacement` rules migrate to automatic phrases, except **On Space** rules, which become hotkey phrases.

## Community library

The library is optional. See [network and privacy](../README.md#network-and-privacy) before using it. Leave **Advanced → Library registry URL** blank for the bundled registry and mirror. An override must be a valid HTTPS URL. If the registry is unreachable, the library shows a warning and the last cached catalog if available.

### Installing a package

1. Run **Open community library**, search for a package and review its protocol, snippet paths and SHA-256 hashes. **Install** downloads the full release, checks the hashes and graph, then writes snippets, protocol and the installed marker in that order. **Import from file…** applies the same checks to a local JSON bundle.
2. Check **Installed**. If indexing is pending, the package is already installed. Wait for Obsidian to index the protocol rather than reinstalling.
3. Use **Uninstall** to remove only package-owned files. The plugin does not edit installed templates in place.

Hashes verify the contents against the manifest, **not the publisher’s identity**.

### Publishing a package

Run **Export protocol as library package**. **Save to this vault** creates a local JSON bundle. **Send to the Community Library** starts public moderation. Review all files and confirm that you have distribution rights and the package contains no patient data.

**My submissions** lists attempts from this vault, not an account history. After an interruption use **Check status** before **Retry**. **Delete record** removes only the local entry, not the moderation pull request.
