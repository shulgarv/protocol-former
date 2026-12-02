# Frozen PF-13 onboarding evidence

[Validation, reconciled scope, and limits](../2026-12-02_pf13-onboarding-native.md). Run `wegfqb`, tested commit `2be40a2d23fb8adb61638e084d8ec79a1f888b88`. Production code unchanged. Only the single fresh successful run counts: `native-run.log` and `results.jsonl` agree byte-for-byte. `diagnostics.zip` preserves three excluded harness attempts (Settings close selector; answer exact accessible name was actually `1 Insert example`; guidance close selector). Their repeated observations are not combined with the seven final observations.

- `identity.json`, `fresh-{host,launch,exit}.json`, raw host/Xvfb logs: verified ARM64 Obsidian 1.15.1, pinned build/install hashes, owned-process teardown.
- `fixture.json`, initial/final tree, post-quit readback, preserved/created protocol bytes, target note and exact synthetic settings: SHA-256 snapshots and independently comparable bytes. `transport.json` records zero attempts on three guarded synthetic registry clients and zero renderer HTTP(S) events in the bounded offline test.
- Seven native captures (`*.png`) and lossless full Chromium AX trees (`raw-ax.zip`) do not establish audible screen-reader behavior.
- `focused.log`, `check-release.log`, `check-publication.log`: safe local CLI verification. The strict publication check remains intentionally blocked at unchanged metadata.

Read-only proof validation from any directory (stdlib only):

```sh
python3 /path/to/this/directory/verify_evidence.py
```

This is not another live run. To rerun the documented synthetic subset, use the [authorized isolated native setup](../2026-12-01_pf13-native-acceptance.md) and its verified tarball, extracted app and scratch Playwright venv. Complete the safe build (`OBSIDIAN_DEV_VAULT_COPY=0 PROTOCOL_FORMER_TEST_PROTOCOL_PATH= npm run build`), ensure 9233 is free and pass a fresh empty directory under `$TMPDIR`:

```sh
root=$(mktemp -d "$TMPDIR/pf13-onboarding.XXXXXX")
"$TMPDIR/pf13-native-20261201/venv/bin/python" \
  .rpiv/artifacts/validation/2026-12-02_pf13-onboarding-native/native_onboarding.py "$root"
```

The driver requires the sibling Runner-close launch helper in the repository. It installs explicitly only in its own synthetic vault, refuses overwriting fixtures, and does not access the production Library or real vaults. No system networking settings are changed.
