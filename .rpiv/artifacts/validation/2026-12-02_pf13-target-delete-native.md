# PF-13 — Native Runner target deletion

Date: 2026-12-02 (MSK). Clean entry `ee5f4d3f58b3d33935006cd828b1c8950f939f16`. Unchanged runtime source `6cda4ce9cf19d15f99468db4a12c9ef7b4274250`; no runtime change was needed.

## Observed behavior

**4 unique PASS** in the final `accepted` run: floating and sidebar, once at a ready question and once with a submitted answer queued behind the real per-note mutex. Official **Obsidian 1.15.1 ARM64**, Electron **43.8.9**. The build was byte-verified, with only local `radiprotocol` in a fresh isolated synthetic vault. The command/menu, protocol picker keyboard and answer buttons were driven through the real UI. The test switched the active editor for setup and moved only the known original target `TFile` to the vault’s local `.trash` via the native `Vault.trash(file, false)` API; it did not replay a synthetic event, exercise the delete menu gesture, use system trash, or delete permanently.

- In all four cases, the first answer was a positive control: exactly one append to the bound editor and one persisted write. After selecting the other note as the active editor, the real vault delete event closed only the bound session. Its delete listener and registry entry were removed, the floating panel or sidebar leaf disappeared, and the same other editor and its file retained their exact contents. The deleted target’s local trash copy retained the already saved first answer byte-for-byte.
- In both queued cases, the second answer was demonstrably waiting at the real mutex, without a write. After deletion, the driver created a distinct `TFile` at the same path while the request was still queued. Releasing the mutex let that request finish without any editor or adapter mutation. The pending text was not written to the replacement, the trash copy or the other note. The closed session does not preserve that pending result. This checks cancellation **before** mutation, not interruption of a write already underway or external sync deletion.
- An early assertion counted every `MarkdownView.save()` call as a write. The final recheck classified the observed calls using a real host stack: one stock `onUnloadFile` save invocation on the deleted editor per case, with no editor or adapter mutation. The positive control and explicit creation of the replacement both recorded actual writes. `probe1` (accessible label includes the option number) and `probe2` (save-call classification) are diagnostics, not acceptance passes.

## Verification

- Six focused Vitest suites: **116 passed**, exit 0. Safe full `check:release`: **2016 passed, 2 opt-in skipped; 114 suites passed, 1 skipped**, exit 0. No work-vault inputs or dev-vault copies.
- [Evidence and read-only verifier](2026-12-02_pf13-target-delete-native/README.md): 36 frozen files, four raw AX trees, two synthetic screenshots, final driver log and exact note readbacks. Installed `main.js` **624669 bytes**, SHA-256 `d1ec77ec4fd8658c0a0348946c2aa3cb011c49790851c968e4915fde534b0429`; styles and manifest match the local build.
- Synthetic host quit 0; host PID `366121` and Xvfb PID `366117` absent, CDP `9233` free. All 14 named persisted fixture files matched the final readbacks after shutdown. The temporary trash copies remain in the synthetic vault. No real vault, registry traffic, production action, push, version change or release.

PF-13 remains OPEN. This result is neither the exact-minimum 1.7.2 matrix nor actual screen-reader or physical sync verification. Next: explicit Library GET reconciliation through a fake/local transport only.
