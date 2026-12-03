# PF-13 public minimum — frozen native evidence

[Validation, provenance and limits](../2026-12-03_pf13-public-minimum.md). `results.jsonl` and `native-run.log` are from only the successful final run `pf13-floor-run.LyudGs` on Obsidian 1.7.4 with the new manifest. Earlier diagnostics are not included in its ledger. Recheck hashes, both raw ZIPs, final counts and persisted bytes without Obsidian:

```sh
python3 verify_evidence.py
python3 verify_evidence.py --git-commit HEAD
```

The native driver requires the source checkout as working directory, its sibling sidebar and close fixtures, the safe built assets, and the original scratch Playwright venv. Provide a pinned `pf13-public-floor.*` directory under `$TMPDIR` with the official ARM64 archive/extraction, standalone ASAR gzip, GitHub `release.json` and `desktop-tag-feed.json`; production registry is not used. Pass a new empty `$TMPDIR/pf13-floor-run.*` as the second argument. It requires the synthetic isolation/authorization and a free loopback CDP port 9233. Do not run against user files. The unchanged historical 1.15.1 launcher itself was not used for this host. The scripts do not install or change system components.

`approach-diagnostics.zip` contains excluded attempts and the pre-change candidate receipt; only the final-run screenshots and full AX trees at the bundle top level count. The official feed and GitHub release JSON are retained as retrieved; upstream binary assets are not committed. The source and strict publication checks have separate stdout and exit receipts.
