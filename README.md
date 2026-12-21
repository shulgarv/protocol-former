# Protocol Former

[Русская версия](README.ru.md) · [User guide](docs/guide.md) · [Releases](https://github.com/shulgarv/protocol-former/releases)

Protocol Former is a desktop-only [Obsidian](https://obsidian.md) plugin for radiologists. Build a reusable examination protocol in the visual editor, then answer questions, repeat sections and fill in Markdown snippets. The runner writes the selected text to the **note you started with**, even if you switch tabs.

The plugin helps prepare documentation. The clinician makes the clinical decisions and reviews the final report.

## Installation

Requires **Obsidian Desktop 1.7.4 or newer**. For older releases, check the minimum in that release’s `manifest.json`. See [compatibility and native testing](RELEASE_READINESS.md#compatibility-and-native-evidence).

- **BRAT:** install [BRAT](https://github.com/TfTHacker/obsidian42-brat), choose **Add Beta plugin** and enter `https://github.com/shulgarv/protocol-former`.
- **Manual:** download `main.js`, `styles.css` and `manifest.json` from the [same release](https://github.com/shulgarv/protocol-former/releases). Copy all three into `<vault>/.obsidian/plugins/radiprotocol/` and reload Obsidian.

Enable **Protocol Former** under **Settings → Community plugins**. The plugin ID and folder name are still `radiprotocol`.

## Run your first protocol

1. Open a Markdown note for the report. If no note is active, **Run protocol** can prompt you to choose one.
2. In **Settings → Protocol Former**, check the vault-relative folders: `Protocols` for `.rp.json` files and `Snippets` for `.md` snippets. **Apply paths** saves both paths without moving files. A blank protocol folder disables the picker.
3. Choose **Run protocol** in the command palette. If the folder is empty, choose **Create protocol**, [build a short example](docs/guide.md#creating-a-protocol), save it and run the command again.
4. Choose an answer with `1`–`9` or click it. Review the text in the note. If you used the conclusion draft, **insert it before closing**: sessions do not survive a restart.

[Runner in the note](docs/guide.md#runner-position) · [Shortcuts](docs/guide.md#keyboard-shortcuts) · [Conclusion draft](docs/guide.md#conclusion-draft) · [Snippets](docs/guide.md#snippets) · [Text expansion](docs/guide.md#text-expansion) · [Community library](docs/guide.md#community-library)

## Commands

These are command palette names. No global hotkeys are assigned by default. Set them in **Settings → Hotkeys** for each vault.

| Command | Action |
| --- | --- |
| **Run protocol** | Choose a protocol and bind it to a note. |
| **Open protocol editor** | Create or edit a `.rp.json` file. |
| **Start from specific node** | Test a branch from an enabled start point with a Markdown note active. |
| **Edit current question** | [Change the template during a run](docs/guide.md#editing-a-question-during-a-run). |
| **Skip the current question** | Continue without a preset answer. |
| **Focus the bound note** | Return to this session’s note. |
| **Focus the conclusion draft** | Open the draft for this session. |
| **Close the runner** | Request closure and check for pending work. |
| **Insert snippet** | Insert at the cursor or append if the editor is unavailable. |
| **Create snippet from selection** | Turn selected text into a reusable template. |
| **Open snippet manager** | Organize snippet files and folders. |
| **Insert phrase from trigger** | Expand the word before the cursor. |
| **Open community library** | Browse or install shared protocols. |
| **Export protocol as library package** | Save a local bundle or submit it for public review. |
| **Open plugin menu** | Focus the menu in the right sidebar. |
| **Switch focus between note and sidebar** | Toggle between the editor and its runner or the plugin menu. |
| **Find and customize hotkeys** | Search by action or key, change runner shortcuts or open Obsidian’s hotkeys. |

## Network and privacy

Authoring and running local protocols work offline without an account. The optional Community Library can refresh the catalog and download packages from `https://library.radiprotocol.pro` and its mirror `https://radiprotocol.pages.dev`, or your configured HTTPS registry. This is separate from the Obsidian Community Plugins directory.

**Send to the Community Library** requires explicit consent. It sends the package, metadata and request ID to the registry via `POST /api/submit` for moderation in a **public GitHub pull request**. **Check status** uses `GET /api/submissions/<requestId>`. Interrupted submissions are checked, not automatically posted again. Opening the pull request contacts GitHub. Saving an export locally does not submit it.

**Never include patient data or real case identifiers in a package.** Note output and session drafts are not sent, but the plugin cannot verify that your templates are anonymous. Review them before submitting. The external registry controls its own logs, retention and privacy policy.

## Where data lives

- Protocols and snippets live in the configured vault folders. Installed packages are read-only under `library/<package>/<version>/` in each folder.
- `.radiprotocol/library/` holds install records, the catalog cache, submission records and the transaction journal.
- Obsidian stores settings in `.obsidian/plugins/radiprotocol/data.json`. Session answers and drafts are not saved to settings or workspace recovery. Text already written to the note remains there.

## For contributors

[Project map, setup and checks](AGENTS.md) · [Release checklist](RELEASE_READINESS.md) · [Bundled notices](THIRD-PARTY-NOTICES.md) (also embedded in `main.js`)

## License

[MIT](LICENSE)
