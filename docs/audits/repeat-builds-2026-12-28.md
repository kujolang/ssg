# Kujo SSG and Hugo repeat trials, December 28, 2026

[64 verified builds in 32 pairs](repeat-trials-2026-12-28.csv) · [Chart and individual runs](https://kujo-ssg-retest-20261228.devio-digital.workers.dev/)

Kujo won 28 of the 32 new pairs. These results exclude the [previous 16 pairs](parallel-builds-2026-12-28.md).

## Clean build medians in seconds

| Workload | Posts | Kujo | Hugo | Kujo wins | Median paired saving (ms) |
|---|---:|---:|---:|---:|---:|
| Publishing | 1,000 | 1.165 | 1.193 | 6/8 | 126 |
| Publishing | 10,000 | 8.8145 | 11.137 | 6/8 | 2923 |
| Markdown | 1,000 | 0.3435 | 0.608 | 8/8 | 264 |
| Markdown | 10,000 | 2.9185 | 5.690 | 8/8 | 2377.5 |

Each median uses eight builds per engine. The paired saving is the median
of Hugo time minus Kujo time within each pair. It can differ from the
difference between the two medians. The chart rounds times to milliseconds.

## Repeatability by block and execution order

Each block column gives the Kujo and Hugo medians in seconds, in that order.
The last two columns show Kujo wins depending on which engine went first.

| Workload | Posts | Block 1 | Block 2 | Kujo first | Hugo first |
|---|---:|---:|---:|---:|---:|
| Publishing | 1,000 | 0.999 / 1.031 | 1.2265 / 1.478 | 4/4 | 2/4 |
| Publishing | 10,000 | 8.8145 / 12.447 | 9.588 / 9.775 | 3/4 | 3/4 |
| Markdown | 1,000 | 0.234 / 0.411 | 0.438 / 0.7435 | 4/4 | 4/4 |
| Markdown | 10,000 | 2.493 / 4.309 | 4.0285 / 7.7965 | 4/4 | 4/4 |

## Scope

Both blocks used the same SSG revision 94b5c20, automatic parallel driver,
experimental Kujo VM 09ab7523 and native Hugo v0.173.2 executable as the
previous test. Each block ran four alternating pairs per size per workload.
Publishing ran at 1,000 then 10,000 posts in block one and in reverse order
in block two. Markdown followed publishing in both blocks. No runs were dropped.

The shared Intel i7-9750H Mac had 12 logical CPUs and 16 GiB RAM. Node
26.12.1 timed process startup through disk output. Rig serialized these
builds locally. Background load varied, including other rendering work.
This tests repeatability on this host with these fixtures. It cannot establish
a universal lead across hardware, runtimes, content or production sites.

The [publishing runner](../../scripts/benchmark-publishing.mjs) checked every
post, frontmatter, tags, categories, redirects, both paginated listings,
RSS, sitemap, CSS and robots. Hugo also builds paginated term archives.
Kujo also builds a WebMCP index and llms.txt. The Markdown fixture checks
titles, formatting, links and list content for every article. See the
[original method](parallel-builds-2026-12-28.md) for the article flags.
Fixture creation, clearing prior output and verification were outside the timer.

To repeat, set KUJO_BIN and HUGO_BIN to the release executables above.
Leave KUJO_BASELINE unset. Run the publishing command once in each block.

    TRIALS=4 rig slot run --kind build -- node scripts/benchmark-publishing.mjs 1000 10000
    TRIALS=4 rig slot run --kind build -- node scripts/benchmark-publishing.mjs 10000 1000
