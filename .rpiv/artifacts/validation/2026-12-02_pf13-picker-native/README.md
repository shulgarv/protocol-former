# Frozen PF-13 native protocol-picker evidence

See the [acceptance report](../2026-12-02_pf13-picker-native.md) and [handoff](../../handoffs/2026-12-02_pf13-picker-native-checkpoint.md). All vault text and paths are synthetic. `results.jsonl` and `native-run.log` represent one fresh accepted attempt, `ffbz1q`. The first diagnostic attempt in `diagnostics/` is separate and contributes no PASS. Archived source gate logs used the same `f040419` plugin assets; no source fix was needed.

```bash
python3 verify_evidence.py
python3 verify_evidence.py --git-commit HEAD
```

This checks the frozen evidence, not a live Obsidian host. `native_picker.py` is the actual driver. It requires the already verified official ARM64 archive/extraction and scratch-only Playwright venv from the [prior setup](../2026-12-01_pf13-native-acceptance.md), and a safe build from the checkout. The driver requires a fresh `mktemp -d "$TMPDIR/pf13-picker.XXXXXX"` directory and never uses an existing vault. Do not copy built assets to a real vault. Four raw native accessibility trees are preserved losslessly; they do not prove spoken screen-reader behavior.
