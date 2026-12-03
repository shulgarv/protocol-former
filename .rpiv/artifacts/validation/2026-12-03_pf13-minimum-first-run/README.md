# PF-13 minimum-host first run — frozen native evidence

[Validation, provenance and limits](../2026-12-03_pf13-minimum-first-run.md). The ledger, driver stdout, six screenshots, full AX archive and raw byte readbacks derive from the same successful run `pf13-first-run.pKAQba`. Prior configured-vault results are not included. `bytes.zip` includes the no-result marker note, the actual demo graph, the immediate first result, both pre-collision fixtures, all four content files after quit, and the exact isolated settings bytes. `check-*.log` and `gates.json` record local command results separately from native evidence.

Run the standard-library read-only verifier without Obsidian:

```sh
python3 verify_evidence.py
python3 verify_evidence.py --git-commit HEAD
```

To repeat the live check, use the repository as the working directory. Requirements: the [pinned cached official ARM64 1.7.4 installer/extraction and metadata](../2026-12-03_pf13-public-minimum/README.md) under `$TMPDIR/pf13-public-floor.*`, scratch-only Playwright Python environment, Xvfb, clean loopback port 9233, and safe built assets (`OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH= npm run build`). Invoke `native_first_run.py` with the verified cache directory and a newly created empty `$TMPDIR/pf13-first-run.*` directory. Put any redirected stdout **outside** that empty directory. The script reuses the tracked prior 1.7.4 asset verifier and native trust/enable helper, not its configured-vault scenario. Only the new synthetic vault may be installed or modified. No system install, real vault, registry or release operations are needed.
