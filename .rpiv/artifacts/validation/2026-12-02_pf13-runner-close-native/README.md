# Frozen PF-13 Runner lifecycle evidence

See the [acceptance report](../2026-12-02_pf13-runner-close-native.md) and [handoff](../../handoffs/2026-12-02_pf13-runner-close-native-checkpoint.md). All test notes, protocols, profiles and screenshots here contain synthetic test data only. `results.jsonl` and `native-run.log` are from the single final run `5scr1k`; diagnostics are not counted. `raw-readbacks.zip` contains exact note, protocol and `.obsidian` JSON bytes read after real window closure and again after the clean exit following restart. `raw-ax.zip` contains full renderer accessibility trees, not a screen-reader report.

```bash
python3 verify_evidence.py
python3 verify_evidence.py --git-commit HEAD
```

This checks saved evidence, not the live host. The actual driver `native_close.py` requires the existing official ARM64 archive/extraction and scratch-only Playwright venv from the [prior setup](../2026-12-01_pf13-native-acceptance.md), the safe built local assets, and a **fresh** `mktemp -d "$TMPDIR/pf13-close.XXXXXX"` directory as its argument. It creates and then restarts only its own two synthetic profiles. `app.quit()` is used for clean teardown after restart and on failed diagnostics, not to simulate the dirty window-close scenarios.
