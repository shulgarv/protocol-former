# PF-13 — frozen Orca speech evidence

[Validation, provenance and limits](../2026-12-03_pf13-orca.md). The five `cases.jsonl` observations are only from the final native run `n.p4wtTJ`. Separate GTK control: `c.5gDcs3`. Files are synthetic. Read-only verification without Obsidian, Orca or PulseAudio:

```sh
python3 verify_evidence.py
python3 verify_evidence.py --git-commit HEAD
```

`recordings.zip`: original mono 16-bit 22,050 Hz WAV windows from PulseAudio's private null-sink monitor, the raw Orca debug logs, driver stdout, process receipts, host audio/session diagnostics, and synthetic post-quit readbacks. The verifier derives speech lines from full post-exit logs, recomputes waveform metrics and checks final ledger identity. The strings are Orca's own utterance log, not an ASR transcript or an independent human listening test. `diagnostics.zip` is not counted as coverage: it preserves limited earlier evidence showing misclassification from live-buffered logging, a host-layout guard, and exact cleanup of earlier accessibility-bus descendants.

The drivers are reproducer material, not global installers. On Linux ARM64 use a verified local extraction matching `deb.sha256`; they assume Xvfb, bwrap with user/PID namespaces, Openbox, D-Bus, the pre-existing GTK libraries, and an isolated Playwright venv. The repo's earlier native driver layout and exact cached Obsidian 1.15.1 tarball/extraction are also required for `native_orca.py`. The command pattern is `python3 -B isolated_reader.py <sdk> <fresh c.*>` for the GTK control; from the repo, run `<scratch-venv>/bin/python -B <bundle>/native_orca.py <sdk> <fresh n.*>` with the usual `OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH=` guards. Both output directories are fresh siblings of the SDK under a private scratch parent, and CDP 9233 must be free. No package is installed in the host OS; no user vault should be supplied. The namespace, cookie and sockets are per-run and are not committed. Do not mount the sandbox setup into a live desktop session.
