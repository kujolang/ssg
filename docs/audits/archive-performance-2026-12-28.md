# Taxonomy archives and the 10,000-post timing change

## What the earlier 10% measured

The [original trials](agent-workflow-trials-2026-12-28.csv) measured a
9.0475 s median with SSG `4e359a1` and 9.951 s with `d3d15e0`. Both used
the experimental VM `09ab7523`. Neither standard build enabled archives,
schema validation, full-text generation, agent instructions or watch mode.
The archive loop did not run in that comparison.

For both revisions the two middle wall times came from rounds 1 and 3.
Averaging the rounded internal phase times for exactly those two rounds
locates most of the difference in rendering.

| Phase | Earlier seconds | Previous seconds | Change |
|---|---:|---:|---:|
| Setup | 0.35 | 0.40 | +0.05 |
| Rendering | 7.25 | 7.85 | +0.60 |
| Finalization | 1.25 | 1.50 | +0.25 |

These counters exclude startup and have 0.1 s resolution. The later
[output parity check](agent-workflow-builds-2026-12-28.md#output-parity)
had identical files with opposing results for the two large pairs. There
was no CPU isolation or per-build CPU accounting in the original trials.

## Worker diagnostics

A separate experiment on the same busy Intel Mac used 300 publishing
articles and the same experimental VM. Each of the six permutations of
the three revisions ran once. Each process ran either `--inspect-config`
or `--phase posts` against a fresh output path. The figures below are
medians of user plus system CPU seconds from macOS `/usr/bin/time -lp`.
They cover one worker, including startup, without page listings or archive
finalization. They cannot identify the cause of a wall-time difference on
a busy machine.

| SSG | Config CPU seconds | Post worker CPU seconds |
|---|---:|---:|
| 4e359a1 | 0.10 | 1.44 |
| d3d15e0 | 0.12 | 1.56 |
| a00e8a6 | 0.12 | 1.46 |

[Raw worker samples](archive-worker-samples-2026-12-28.csv) include elapsed
time. The optimized worker precomputes the WebMCP script for its fixed post
depth. It also shares resolved terms between the public index and archives.
The latter applies only to archive builds.

## Reproduction on an idle Linux host

Set `KUJO_BIN` and `HUGO_BIN` to absolute paths. Run from the repository
root with Node, Bash and xmllint installed.

```sh
work=$(mktemp -d)
git show 4e359a1:build.kujo > "$work/early"
git show d3d15e0:build.kujo > "$work/previous"
export TRIALS=4 IDLE_ONLY=1 IDLE_TIMEOUT_SECONDS=600
export KUJO_PREVIOUS="$work/previous"
PUBLISHING_MODE=full node scripts/benchmark-publishing.mjs 1000 10000
KUJO_BASELINE="$work/early" node scripts/benchmark-publishing.mjs 1000 10000
```

The full workload uses the standard publishing fixture with frontmatter,
taxonomy archives, pagination, aliases, assets, RSS, robots and sitemap.
Kujo also emits WebMCP and both LLM files, validates the posts against a
schema and generates project instructions. Hugo uses its standard term
template with summaries. Kujo emits simpler link lists. Neither generator
runs a development server, watches, fetches images, publishes drafts or
minifies assets. Use `PUBLISHING_MODE=archives` to isolate archives without
the other Kujo additions. Use the default mode for the original workload.

The harness requires three consecutive seconds at or above 90% idle before
each timed process. Linux CPU counters estimate unavailable capacity during
the build by subtracting idle ticks and reaped child CPU ticks from total
ticks. Steal time and I/O wait count against the limit. Only compare complete
rounds with `quiet: true` for every included build (at most 10% unavailable).
The harness retains interrupted measurements and fails when the idle wait
expires. Separate fixture preparation, removal of previous output and
verification are outside the timer.
