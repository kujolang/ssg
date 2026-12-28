# Agent workflow benchmarks, December 28, 2026

[All timed builds](agent-workflow-trials-2026-12-28.csv)

## Median clean build time in seconds

| Workload | Posts | Previous Kujo | Kujo | Hugo | Kujo wins vs Hugo | Kujo time change |
|---|---:|---:|---:|---:|---:|---:|
| Publishing | 1,000 | 1.0405 | 0.963 | 1.3425 | 4/4 | -7.4% |
| Publishing | 10,000 | 9.0475 | 9.951 | 14.8705 | 3/4 | 10.0% |
| Archives | 1,000 | — | 1.591 | 1.3425 | 0/4 | — |
| Archives | 10,000 | — | 15.7105 | 14.8705 | 2/4 | — |
| Markdown | 1,000 | 0.416 | 0.3775 | 0.8025 | 4/4 | -9.3% |
| Markdown | 10,000 | 5.218 | 3.9575 | 9.1075 | 4/4 | -24.2% |

Each median covers four rounds. The comparison uses the same publishing
fixture for both publishing rows. Hugo produced paginated taxonomy archives
in every round. Its four measurements per size appear in both rows. Kujo's
standard configuration renders taxonomy labels and a machine-readable index.
The Archives row also builds paginated HTML term lists. These are simple
links, while Hugo's term template includes summaries. Kujo writes additional
redirects, WebMCP and llms.txt. The counts differ accordingly.

| Posts | Standard Kujo files | Kujo with archives | Hugo files |
|---:|---:|---:|---:|
| 1,000 | 2,169 | 2,413 | 2,235 |
| 10,000 | 21,609 | 24,013 | 22,035 |

The [publishing harness](../../scripts/benchmark-publishing.mjs) checks every
article, all home and blog listings, RSS links, article sitemap coverage,
aliases, taxonomy membership, and each generated term listing. It also checks
the Kujo index and Markdown directory. The separate Markdown fixture uses
the [previous article workload](repeat-builds-2026-12-28.md) with minimal
templates and no indexes, aliases, feeds or WebMCP. Each article was checked
for its heading, emphasis, link, list and unique marker.

The baseline was SSG `4e359a1`. The new builder was `c231529`. Both used
Kujo 1.11.0 with the experimental VM at `09ab7523` and 12 automatic shards.
Hugo v0.173.2 ran as a native executable. On the shared Intel Mac, Node
timed process startup through disk writes. Preparation, deletion and checks
ran outside the timer. Background load varied substantially. For example,
the same 10,000-post archive build took 13.182 to 32.820 seconds. All runs
are included. These samples cannot establish a consistent speed advantage.

Watch mode, local MCP, schema checks, generation of project instructions
and the optional full-text corpus were outside these timed workloads.

## Reproduce the publishing comparison

Run from the SSG root with `KUJO_BIN` and `HUGO_BIN` set to the two executable
paths. Use Node and xmllint on the same host.

```sh
baseline=$(mktemp)
git show 4e359a1:build.kujo > "$baseline"
KUJO_BASELINE="$baseline" COMPARE_ARCHIVES=1 TRIALS=4 \
  node scripts/benchmark-publishing.mjs 1000 10000
```

## Large-site checks

Inspection and readiness counted 24,013 files and 24,004 HTML routes on the
10,000-post archive fixture. Readiness found zero issues. The 64,399,360-byte
tar export matched an independent SHA-256 calculation.

A separate functional run enabled the archive pages, a required-field schema,
managed AGENTS.md and llms-full.txt together. It produced 10,000 article
headings and 10,000 body markers in the 8,010,017-byte corpus. Unlike the
clean comparisons, that run included removal of the previous site. The
builder reported 60.2 seconds for setup, 14.5 for rendering and 78.9 for
finalization. Those figures include heavy background load and cannot isolate
the cost of any one option.

## Output parity

A separate comparison built the standard publishing fixture into two fresh
output directories and used `diff -qr` after each pair. All six pairs were
byte-identical, including the sitemap, feeds and WebMCP index. The times
below are in milliseconds and are separate from the Hugo benchmark.

| Posts | Pair | First | Previous Kujo | Kujo |
|---|---:|---|---:|---:|
| 1,000 | 1 | Kujo | 2205 | 2254 |
| 1,000 | 2 | Previous | 1382 | 1629 |
| 1,000 | 3 | Kujo | 1148 | 1351 |
| 1,000 | 4 | Previous | 1056 | 1179 |
| 10,000 | 1 | Kujo | 13153 | 16201 |
| 10,000 | 2 | Previous | 31273 | 17921 |

The new revision took longer in all four small pairs and in one of the
two large pairs. The one-minute system load average exceeded 300 on this
12-thread host, so the extra comparison stopped after two balanced large
pairs. All four rounds of the main benchmark completed. The difference
between revisions warrants a repeat on an idle host before claiming that
performance is unchanged.
