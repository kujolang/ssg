# Kujo SSG versus Hugo on the full publishing fixture

Kujo finished first in every paired build at both sizes on this rig.
The result supports a claim about this workload and experimental build.
A single shared host cannot establish a general advantage across machines,
other sites or the distributed runtime.

| Source posts | Quiet pairs won | Kujo median | Hugo median | Less elapsed time | Smallest paired lead |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 13/13 | 515 ms | 600 ms | 14.2% | 33 ms |
| 10,000 | 13/13 | 4,891 ms | 6,100 ms | 19.8% | 459 ms |

Percentages use the difference between the two medians divided by the
Hugo median. The median of within-pair differences was 85 ms at 1K and
1,172 ms at 10K.

## Order and contention

The [complete timing record](idle-publishing-2026-12-28.csv) contains 136
builds. Only 13 of 20 pairs at 1K and 13 of 48 at 10K met the quiet rule.
In the full sample each engine went first equally often. Across **all**
pairs, including those with contention, Kujo won 20/20 at 1K (522.5 versus
610.5 ms) and 48/48 at 10K (5,198 versus 6,339.5 ms).

The quiet subset favored Kujo-first runs in count. Kujo also finished
first when Hugo ran first. The 10K Hugo-first subset is small.

| Quiet pairs | First engine | Count | Kujo median | Hugo median |
| --- | --- | ---: | ---: | ---: |
| 1K | Kujo | 8 | 511.5 ms | 610.5 ms |
| 1K | Hugo | 5 | 533 ms | 587 ms |
| 10K | Kujo | 10 | 5,052 ms | 6,188.5 ms |
| 10K | Hugo | 3 | 4,867 ms | 6,039 ms |

This rerun is separate from the [previous series](publishing-hot-paths-2026-12-28.md),
which had no qualifying 10K pairs and three Kujo losses under contention.
The rerun used a freshly compiled binary from the same runtime commit.
The samples are repeated builds on one host, so they should not be treated
as independent tests across environments.

## What was measured

The two-vCPU Linux x86-64 rig ran the same [SSG builder](../../build.kujo)
as 7c6a348 and [experimental Kujo runtime 71b22b3d](https://github.com/kujolang/kujo/commit/71b22b3d6141a0c0622de63bce87772c5e03d095)
against native Hugo 0.173.2. This was a clean Rust 1.96.0 release build
with runtime-network, default features off, LTO off, 64 codegen units for
kujolang and 16 for dependencies. The Kujo binary reported 1.11.0. It was
built from the performance branch, distinct from the distributed package.
Its SHA-256 was
`23db94aff250256698861e64c510038e90b5eec68309d7a18a500f0c361f4f0c`.

The [full publishing fixture](../../scripts/benchmark-publishing.mjs)
uses the same Markdown, YAML metadata, tags, categories, paginated
archives and listings, redirect aliases, RSS, sitemap, stylesheet and
robots file. Kujo additionally validates the schema and builds WebMCP,
llms.txt, llms-full.txt and AGENTS.md. Hugo's term lists include summaries
where Kujo links to posts. At 10,000 source posts the verified builds
contained 24,014 Kujo files and 22,035 Hugo files. Output directories
were empty for each build. The timer includes startup and build execution.
Fixture preparation, cleanup and validation were outside it. Filesystem
caches were not cleared. Preview, watch mode, minification and remote
downloads were outside the fixture.

## How the rig was kept quiet

No services were stopped. We waited for compiler jobs to end, then
required a 12-second sample averaging at least 90% CPU idle before each
series. A once-per-minute synthetic workload ran near second 17. Both
engines avoided starting at seconds 05 through 21 of each minute. This
scheduling option changes start times only. Other work could still start
during a build.

Each build also required three consecutive one-second samples at least
90% idle. A pair qualified only if both builds had at most 10% CPU time
outside idle and the timed child processes, estimated from Linux CPU
ticks. I/O wait and steal time count against that limit. The CSV shows
both separately. The quiet label is a measured threshold on a shared
machine, not a guarantee of dedicated resources.

We started with 12 alternating pairs per size, then added 24 at 10K
and eight at 1K because only two initial 10K pairs qualified. We added
a final 12 at 10K because seven of the first ten qualifying pairs started
with Kujo. The CSV retains every observation. Additional rounds were
chosen by quiet-pair availability and order. No pair was retried or
discarded because of elapsed time.

## Reproduce the build commands

From SSG commit 8f68050 with Node 26.12.1, xmllint and the two binaries
on Linux, set KUJO_BIN and HUGO_BIN to absolute paths. Wait for the host
conditions above before each invocation. Set IDLE_AVOID_SECOND to the
observed job second on that host, or omit it if there is no periodic job.

```sh
export PUBLISHING_MODE=full IDLE_ONLY=1 IDLE_RETRIES=0
export IDLE_TIMEOUT_SECONDS=900 IDLE_AVOID_SECOND=17
run_pairs() {
  TRIALS="$1" FIRST_TRIAL="$2" nice -n 10 node scripts/benchmark-publishing.mjs "$3"
}
run_pairs 12 1 10000
run_pairs 12 1 1000
run_pairs 24 13 10000
run_pairs 8 13 1000
run_pairs 12 37 10000
```
