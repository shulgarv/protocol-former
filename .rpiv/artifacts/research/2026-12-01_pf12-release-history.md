# PF-12 — public release-history audit and retention proposal

Baseline: `9a41e489d49280d34a465acde4eca03eaed3c044` (`main`).
Fetch window (UTC): **2026-12-01T15:27:50.159938+00:00 → 2026-12-01T15:27:51.431167+00:00**.

## Scope and coverage

Read-only local inspection of `versions.json` and `.github/workflows/release.yml`; unauthenticated public GitHub REST GET for all releases and tags. No remote or workflow mutations, builds, installations, commits, vault/catalog/backend access, retention changes or asset downloads. The companion JSON contains every mapping, per-asset metadata and page provenance. Raw public API batches are retained in scratch (ephemeral, not committed).

`versions.json`: **150** mappings, no duplicate keys; SHA-256 `0723bc5556d1efa18fea22b69df91b21179fd47348ad2bb272fc97afc815388b`.

- releases: **3** unique / 3 raw, 1 page, 0 duplicates; fetched `2026-12-01T15:27:50.777057+00:00`. Endpoint: `https://api.github.com/repos/shulgarv/protocol-former/releases?per_page=100&page=1`. HTTP 200; no Link/next, so complete public pagination, not a default 30/100 truncation.
- tags: **3** unique / 3 raw, 1 page, 0 duplicates; fetched `2026-12-01T15:27:51.431145+00:00`. Endpoint: `https://api.github.com/repos/shulgarv/protocol-former/tags?per_page=100&page=1`. HTTP 200; no Link/next, so complete public pagination, not a default 30/100 truncation.

## Availability results

Of 150 mappings: **3** exact tags, **3** public stable releases, **3** releases with all three required assets. **147** mappings have neither an exact public tag nor a public release. No unmapped tags or releases were returned.

Stable means neither draft nor prerelease. Asset availability below means GitHub API reports state `uploaded` and a positive size; it does not prove downloadable bytes, content validity or runtime compatibility. Public API does not expose private/draft history. Absence does not establish that pruning caused it. No cause is inferred.

### Public stable releases and assets

| Exact tag / version | main.js bytes | styles.css bytes | manifest.json bytes |
|---|---:|---:|---:|
| 3.7.0 | 581584 | 93743 | 301 |
| 3.7.1 | 582486 | 95643 | 301 |
| 3.7.2 | 582598 | 96436 | 301 |

### Complete missing mapping list

Each entry below has declared `minAppVersion=1.5.7`, no exact public tag, no public release, and therefore no release-attached required assets visible in this snapshot. This is a complete explicit list, including historical prerelease mappings.

`1.0.0`, `1.1.0`, `1.2.0`, `1.3.0`, `1.4.0`, `1.5.0`, `1.6.0`, `1.7.0`, `1.8.0`, `1.9.0`, `1.10.0`, `1.11.0`, `1.12.0`, `1.13.0`, `1.14.0`, `1.15.0-beta.1`, `1.15.0-beta.2`, `1.15.0`, `1.16.0-beta.1`, `1.16.0-beta.2`, `1.16.0-beta.3`, `1.16.0-beta.4`, `1.16.0-beta.5`, `1.16.0-beta.6`, `1.16.0-beta.7`, `1.16.0-beta.8`, `1.16.0-beta.9`, `1.16.0`, `1.17.0`, `1.17.1`, `1.17.2`, `1.17.3-beta.0`, `1.17.3`, `1.17.4`, `1.17.5`, `1.17.6`, `1.17.7`, `1.17.8`, `1.17.9`, `1.17.10`, `1.17.11`, `1.17.12`, `1.17.13`, `1.17.14`, `1.17.15`, `1.18.0`, `1.18.1`, `1.18.2`, `1.18.3`, `1.18.4`, `1.18.5`, `1.19.0`, `1.19.1`, `1.19.2`, `1.19.3`, `1.19.4`, `1.19.5`, `1.19.6`, `1.19.7`, `1.19.8`, `1.19.9`, `1.19.10`, `1.19.11`, `1.19.12`, `1.19.13`, `1.19.14`, `1.19.15`, `1.19.16`, `1.20.0`, `1.21.0`, `1.22.0-beta.0`, `1.22.0`, `1.22.1`, `1.22.2`, `1.22.3`, `1.22.4`, `1.22.5`, `1.22.6`, `1.22.7-beta.0`, `1.22.8`, `1.22.9`, `1.22.10`, `1.22.11`, `1.22.12`, `1.22.13`, `1.22.14`, `1.22.15`, `1.23.0`, `1.23.1`, `1.23.2`, `1.23.3`, `1.23.4`, `2.0.0`, `2.0.1`, `2.0.2`, `2.0.3`, `2.0.4`, `2.0.5`, `2.1.0`, `2.2.0`, `2.3.0`, `2.4.0`, `2.5.0`, `2.6.0`, `3.0.0`, `3.1.0`, `3.2.0`, `3.2.1`, `3.2.2`, `3.2.3`, `3.3.0`, `3.3.1`, `3.4.0`, `3.5.0`, `3.5.1`, `3.5.2`, `3.5.3`, `3.5.4`, `3.5.5`, `3.5.6`, `3.5.7`, `3.5.8`, `3.6.0`, `3.6.1`, `3.6.2`, `3.6.3`, `3.6.4`, `3.6.5`, `3.6.6`, `3.6.7`, `3.6.8`, `3.6.9`, `3.6.10`, `3.6.11`, `3.6.12`, `3.6.13`, `3.6.14`, `3.6.15`, `3.6.16`, `3.6.17`, `3.6.18`, `3.6.19`, `3.6.20`, `3.6.21`, `3.6.22`, `3.6.23`, `3.6.24`.

## Compatibility interpretation

- Historical threshold `1.5.7`: 136 non-prerelease mappings are declaration-eligible; newest declared mapping and newest available stable complete mapping are both **3.7.2**.

This is metadata-based selection, **not native compatibility certification**. All 150 frozen historical declarations say `1.5.7`; that alone is not proof of execution on Obsidian 1.5.7. The supplied PF-12 context records source 3.7.2 transitioning to minAppVersion 1.7.2 with strict release metadata intentionally failing. This audit neither downloads nor inspects published manifest contents and must not equate that source transition with the published asset. No 1.7.2 threshold exists in the live historical mapping file. Do not repair history by rewriting these declarations.

## Actual workflow risks

`.github/workflows/release.yml` lines 59–80 currently run pruning after successful publication. Lines 64–77 set `KEEP=3`, list at most 100 releases, sort tags with `sort -V`, and delete older listed releases **and tags** via `gh release delete --yes --cleanup-tag`. If that fails, the fallback attempts `git push origin ":refs/tags/$TAG"`. This audit did not execute those commands.

- Automatic deletion can remove the last release usable by an older declared host threshold while leaving its versions.json mapping intact. The policy does not consult mapping compatibility or asset completeness.
- `--limit 100` is not complete pagination: larger histories can be omitted from retention decisions. This audit uses complete API pagination instead.
- No stable/prerelease/draft filter is specified by the pruning step; mixed release channels can compete for the same three positions.
- `sort -V` is version sorting, not an explicit validated SemVer/channel policy; mixed v-prefixes and prerelease tags can produce unintended retention order.
- The fallback may delete a tag even when release deletion failed, leaving inconsistent release/tag state. The loop is not transactional and does not verify each final release/tag state.
- The observed three releases/tags are consistent with a keep-three inventory, but this snapshot is **not evidence of why any historical entry is absent**.
- Strict publication metadata (line 31–32) gates current publication before pruning, but it does not remove the latent destructive step after a future successful publish.

## Retention proposal — not implemented

1. Keep **all stable releases**, exact tags, and `main.js`, `styles.css`, `manifest.json`; no automatic deletions. Require separate explicit authorization for any exceptional destructive action.
2. Preserve `versions.json` append-only, including all 150 historical entries. Do not remove mappings merely because public artifacts are absent and do not retroactively claim corrected runtime support.
3. Under a separately approved implementation task, disable/remove the prune step; replace it with read-only completeness reporting if desired. Until then, a successful tag-triggered workflow still carries the documented deletion risk.
4. For future releases, validate native host support and truthful new minAppVersion, publish a matching stable release with three nonempty assets, and verify public availability. Review coverage for every historical host threshold before changing policy.
5. Any historical recovery requires separate provenance and authorization review; never synthesize replacement artifacts or assert missing releases were deleted without evidence.

## Verification and limitations

All page batches were read back and aggregated/deduplicated in Python. Mapping count was checked against the live file (150); the JSON contains exactly one row per original key in original order. Required asset checks are metadata-only. No API blockers encountered. No runtime tests were requested or run. No retention implementation or commit was made.
