# Automatic parallel builds, December 28, 2026

[All 40 timings](parallel-trials-2026-12-28.csv) · [Charts](https://kujo-ssg-parallel-20261228.devio-digital.workers.dev/)

## Median elapsed seconds

| Workload | Posts | Kujo | Hugo | Kujo wins | Prior Kujo | Kujo time change |
|---|---:|---:|---:|---:|---:|---:|
| Full publishing | 1,000 | 0.771 | 0.910 | 4/4 | 1.121 | -31.2% |
| Full publishing | 10,000 | 7.3945 | 8.289 | 4/4 | 8.192 | -9.7% |
| Markdown | 1,000 | 0.355 | 0.6255 | 4/4 | — | — |
| Markdown | 10,000 | 2.8085 | 6.009 | 4/4 | — | — |

Automatic builds at `550a6a6` share one process and a sorted list of post paths.
The WebMCP index decodes large sets of records in four ordered ranges,
then checks IDs and URLs across the entire set. Numeric worker settings
continue to use separate processes. The [earlier comparison](field-builds-2026-12-28.md)
includes the other four generators on the previous SSG version.

## Method

Each size has four clean pairs, alternating which engine runs first.
The publishing test also ran the earlier SSG at `8ee44b3` in each round,
twice before the pair and twice after. The automatic driver uses separate
processes for that earlier script. Both revisions used the same experimental
[VM build](https://github.com/kujolang/kujo/commit/09ab7523) and 12 workers.
Hugo v0.173.2 ran directly. Timings include startup and disk writes.
Output removal, fixture preparation and verification are excluded.
Phase times are rounded internal diagnostics and exclude process startup.

The [publishing fixture](publishing-builds-2026-12-27.md) exercises
frontmatter, taxonomy labels, two paginated listings, aliases, CSS, RSS,
robots and sitemaps. Hugo also emits paginated term archives. Kujo includes
WebMCP and llms.txt. The workload sizes refer to input posts.

The [Rig article fixtures](https://github.com/kujolang/kujo/tree/e7e6bf680c10ad034ff9d3ecd247f734d47f977b/benchmarks/ssg)
use root-level Markdown pages and minimal templates. The paired run uses
the current parallel driver with `auto auto --site-url https://example.org
--posts-at-root --no-index --no-aux --no-webmcp --no-aliases`.
All articles were checked for title, markup, links and list content.

These are local Rig results from a shared Intel i7-9750H Mac with 12
logical CPUs, 16 GiB RAM and Node 26.12.1. Timing can vary with background
activity, content, hardware and runtime version.

## Repeat the publishing comparison

Set `KUJO_BIN` and `HUGO_BIN` to absolute paths to the executables described above.
Run from the SSG checkout.

```sh
baseline=$(mktemp)
git show 8ee44b3:build.kujo > "$baseline"
KUJO_BASELINE="$baseline" TRIALS=4 rig slot run --kind build -- node scripts/benchmark-publishing.mjs 1000 10000
rm "$baseline"
```
