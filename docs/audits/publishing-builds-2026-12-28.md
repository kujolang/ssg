# Full publishing follow-up, December 28, 2026

## Verification with four pairs per size

**Hugo won seven of eight pairs when launched directly.** Its median build
took 32.2% less time at 1,000 posts and 19.2% less at 10,000 posts.
The original six wins for Kujo did not hold across sessions.

| Hugo invocation | Posts | Kujo median (s) | Hugo median (s) | Kujo wins |
|---|---:|---:|---:|---:|
| Direct executable | 1,000 | 1.6145 | 1.0940 | 0/4 |
| Direct executable | 10,000 | 10.8895 | 8.7940 | 1/4 |
| Original npm launcher, repeat | 1,000 | 1.3815 | 1.7435 | 4/4 |
| Original npm launcher, repeat | 10,000 | 13.4275 | 10.0245 | 0/4 |

All 32 new builds passed the publishing checks. Each generator ran first
twice per size per session. Timing includes process startup and excludes
fixture creation, output cleanup and verification. For future comparisons,
set `TRIALS=4` and point `HUGO_BIN` directly at the Hugo executable.
Both invocations used Hugo v0.173.2. Kujo used the patched VM linked below.

These were separate sessions on a shared Mac. Load varied, so the difference
between sessions cannot isolate launcher overhead. The fixture exercises
frontmatter, pagination, taxonomies, RSS and sitemaps. Hugo also paginates
term archives. Kujo adds WebMCP and llms.txt. At 10,000 posts Kujo wrote
21,609 files and Hugo wrote 22,035.

[All 22 pairs and phase timings](publishing-trials-2026-12-28.csv) ·
[Charts and downloads](https://kujo-ssg-hugo-20261228.devio-digital.workers.dev/)

## Original three-pair session per size

With Kujo SSG `a66ec4c` and the patched VM, Kujo took **11.9% less time**
at 1,000 posts and **12.4% less time** at 10,000 posts than Hugo in the
paired median comparison. Kujo finished first in all six pairs on this Mac.
The 10,000-post ranges overlap across trials.

| Posts | Generator | Run 1 (s) | Run 2 (s) | Run 3 (s) | Median (s) |
|---:|---|---:|---:|---:|---:|
| 1,000 | Kujo | 1.566 | 1.348 | 1.498 | 1.498 |
| 1,000 | Hugo | 2.283 | 1.638 | 1.701 | 1.701 |
| 10,000 | Kujo | 13.563 | 15.387 | 13.032 | 13.563 |
| 10,000 | Hugo | 15.481 | 19.416 | 13.462 | 15.481 |

All 12 builds passed the publishing checks. Comparing the final Kujo outputs
with the previous day's fixtures matched 2,169 files at 1,000 posts and
21,609 files at 10,000 posts. The only difference was the order of sitemap
entries at 10,000 posts. All URL entries matched after sorting.

In the median 10,000-post Kujo build, the driver reported 0.4 s setup,
10.3 s rendering and 2.8 s finalization. The previous day's median build
spent 216.6 s finalizing. Rendering now takes the most time.

The comparison uses the [same publishing fixture and output checks](publishing-builds-2026-12-27.md)
as the previous day. Results require the [Kujo VM change](https://github.com/kujolang/kujo/commit/09ab7523)
compiled with `cargo build --locked --release --bin kujo`. The binary reports
1.11.0, so use the commit to distinguish it from the installed release.
The VM avoids copying all globals on independent string, YAML, HTML and
filesystem calls. Filesystem calls still go through capability checks.

SSG merges frontmatter in batches, reuses normalized terms, and writes up to
256 posts per temporary file append. Each of the 12 workers reads the manifest
once. The former automatic setting started 84 workers in seven batches at
10,000 posts. The new setting can change sitemap entry order. Finalization
checks public IDs and URLs with ordered deduplication and reuses decoded
listing records for llms.txt. Parallel builds can write the WebMCP index
while generating listings. They wait for the index before removing fragments.

## Trial protocol

From the SSG root, set KUJO_BIN and HUGO_BIN to absolute paths and run

```sh
rig slot run --kind build -- node scripts/benchmark-publishing.mjs 1000 10000
```

These are interleaved clean builds on the same shared Intel Mac (12 logical
CPUs, 16 GiB, Node 26.12.1, Hugo 0.173.2 via hugo-bin). The timer includes
launcher startup. Both generators render Markdown, frontmatter, two paginated
listings, tags, categories, redirects, RSS and sitemaps. Hugo also renders
term archives. Kujo builds WebMCP and llms.txt. The benchmark uses synthetic
posts and excludes media transforms and minification. Other workloads ran on
the Mac, including compilation. Small differences can reverse between runs.

## Earlier measurements

| Engine and revision | 1,000 posts | 10,000 posts |
|---|---:|---:|
| Previous Kujo benchmark, installed runtime | 8.260 s | 261.393 s |
| SSG `cb06c04`, installed runtime, one run during compilation | 9.224 s | 75.949 s |
| SSG `2bbcb43`, patched VM | 1.628 s | 13.118 s |
| Hugo paired with `2bbcb43` | 1.766 s | 12.456 s |

These checkpoints have different system loads. Use the paired trials for
comparisons between engines.

The benchmark's optional listing interval now measures first to last
listing writes. The public index can finish during pagination, so its
timestamp no longer marks the start of listings. This diagnostic was
updated after timing and has no effect on elapsed build times.
