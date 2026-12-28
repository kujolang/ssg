# Full publishing on the two-vCPU Linux rig

**Kujo led at the median at 1,000 posts, with seven wins, two losses
and one tie in ten quiet pairs.** Median elapsed times were 561.5 ms for
Kujo and 589 ms for Hugo (4.7% less time for Kujo). The tie was 561 ms
at integer millisecond resolution. Median child CPU time was higher for
Kujo, 950 ms versus 860 ms across both CPUs. This is a workload-specific
comparison on an experimental build. It does not support an unconditional
speed claim for the shipped generator.

[Raw timings and all retries](rig-publishing-2026-12-28.csv) include initial
checks, warm-ups, controls and incomplete rounds. Use the series name,
trial and attempt together as the round identifier.

## What the 1,000-post tests isolate

- The initial sample used SSG fba4749 and the published Linux Kujo
  1.11.0 package. It took 1,651 ms versus Hugo's 576 ms. The same SSG
  revision took 618 ms at the median on experimental runtime 089af6bd in
  the later control series. There are multiple runtime and build differences.
  A single package run cannot attribute their individual effects.
- In `original-compare`, four quiet three-way rounds compared both SSG
  revisions on 089af6bd. Kujo fell from 618 to 585 ms and median CPU from
  1,090 to 1,025 ms. Hugo took 583 ms. The new builder reuses term bucket
  assignments and author lookups, joins each listing's cards once and skips
  redundant normalization of already clean post routes.
- In `pairs-1000`, runtime b150948a routes common calls directly after
  capability checks and avoids cloning globals for argument-only schema
  validation. Kujo spent roughly 0.4 s rendering posts and 0.1 s finalizing
  per build. Phase timers round to tenths. This was a separate series,
  so elapsed differences include changes in machine conditions.
- In `diagnostic`, four quiet alternating Kujo-only pairs isolated the
  WebMCP feature. Median elapsed time was 560.5 ms enabled and 467.5 ms
  disabled. CPU time was 940 versus 805 ms. The 93 ms wall-time difference
  includes HTML script insertion, record projection, fragment validation
  and final index construction. It does not identify which dominates.
  These runs used the same full fixture and added only `--no-webmcp` to
  the second variant, checking absence of its two artifacts instead of
  validating their contents. All head-to-head comparisons kept WebMCP on.

## Method and reproducibility

Ubuntu x86-64, two vCPUs, 4 GB RAM, regular filesystem under /var/tmp,
native Hugo 0.173.2, Node 26.12.1, Kujo SSG 226f4ec and harness 5d31679.
Both experimental Linux runtimes used Rust 1.96.0, locked release builds
with `--no-default-features --features runtime-network --bin kujo`,
LTO off and 16 codegen units. The fixture needs no runtime database,
PDF or image processing. Both engines inherited nice level 10.
The CSV records child CPU ticks at 100 Hz. Three consecutive one-second
samples at or above 90% CPU idle were required before each timed build.
An entire round qualifies only if estimated other CPU usage, including
I/O wait and steal time, stays at or below 10% averaged over each build.
This measures quiet intervals on a shared host, without exclusive access.

From the SSG root, set KUJO_BIN and HUGO_BIN to the absolute executable
paths. The main run used a warm-up at each size with the previous builder
and runtime as an output control. The complete output hashes matched,
including generated AGENTS.md. Hashes are specific to shard count because
sitemap order varies. The timed pairs then ran with the following settings.

```sh
export IDLE_ONLY=1 IDLE_RETRIES=16 IDLE_TIMEOUT_SECONDS=600
export PUBLISHING_MODE=full TRIALS=10
nice -n 10 node scripts/benchmark-publishing.mjs 1000 10000
```

The initial and original warm-up controls used the published package
for the old builder. Later warm-ups used 089af6bd for the old builder.
Each timed run started with empty output. Fixture preparation, cleanup
and validation fall outside the timer. Both generators processed the same
Markdown and YAML, aliases, category and tag archives, pagination, RSS,
sitemap, CSS and robots. Kujo also checked schemas and generated WebMCP,
llms.txt, full text and AGENTS.md. Hugo's term lists included summaries
while Kujo's linked to posts. Preview, watch, minification and network
downloads were outside the full publishing fixture.

## Why the 10,000-post comparison is inconclusive

Zero of 27 complete measured pairs met the quiet-host rule. The following
medians describe contested runs only. They cannot establish idle performance.

| Series | Kujo median | Hugo median | Kujo wins |
|---|---:|---:|---:|
| Initial trial and 16 retries, Kujo first every time | 6,018 ms | 6,904 ms | 14/17 |
| Alternating order, five starts each | 8,912 ms | 11,669.5 ms | 5/10 |

The first series exhausted its retry allowance on trial 1. For the second,
we used IDLE_RETRIES=0 and FIRST_TRIAL=2 to alternate even after a noisy
pair. A 600-second wait for an idle window expired halfway through trial 3.
The CSV retains this incomplete round in `balanced`. The `resumed` series
restarted trial 3 with a 300-second wait limit and finished through trial 11.
The alternating comparison counts only the ten complete rounds across these
two files. High background CPU and I/O contention during builds make these
results unsuitable for promotion. The next comparison needs reserved CPU
and storage time for both engines.
