# WebMCP publishing comparison on the Linux rig

The [raw observations](webmcp-rig-2026-12-28.csv) include every timed
build. A quiet pair requires three consecutive seconds at least 90% idle
before each build and at most 10% CPU time outside the measured child
process and idle time during each build. That estimate includes I/O wait
and steal time. A quiet control requires all three builds to pass.

## Full publishing results

| Posts | Quiet pairs | Kujo median | Hugo median | Kujo wins |
| ---: | ---: | ---: | ---: | ---: |
| 1,000 | 4/10 | 540 ms | 587.5 ms | 4/4 |
| 10,000 | 0/14 | — | — | — |

Three of the four quiet 1,000-post pairs ran Kujo first. Across all ten
pairs, including six with contention, Kujo won six and the medians were
546.5 ms for Kujo and 623.5 ms for Hugo. The quiet sample is small and
imbalanced by order.

Every complete 10,000-post pair encountered contention. Across these
14 pairs only, Kujo won nine and the medians were 6,172 ms for Kujo and
7,075 ms for Hugo. This cannot establish idle performance. The next
comparison needs reserved time on the machine.

The first 10,000-post series timed out waiting for idle after Hugo ran in
trial 10. The CSV keeps this incomplete attempt. For the repeat series we
ran the paired command with FIRST_TRIAL=10, TRIALS=5 and
IDLE_TIMEOUT_SECONDS=600. Complete pairs ran each engine first seven
times at 10,000 posts and five times at 1,000 posts.

## Controls and interpretation

Four separate three-way rounds per size compared Kujo SSG 881928e,
its predecessor 01b7db2 and Hugo. A SHA-256 digest over sorted output
paths, file hashes and AGENTS.md matched between Kujo versions in every
round at both sizes. Two quiet 1,000-post controls measured 556.5 ms for
the new builder and 556 ms for its predecessor. Neither version won both
rounds. No 10,000-post control stayed quiet. This evidence does not establish
an end-to-end speedup from the WebMCP changes.

The in-process builder retains up to 16 MiB of serialized post rows to
avoid a disk round trip, JSON parsing and re-encoding. Disk fragments
still pass through validation. Script insertion matches original closing
tags without lowercasing HTML, preserving offsets for expanding Unicode
case conversions. The browser adapter and public index schema are unchanged.

## Reproduction

The shared two-vCPU Linux x86-64 rig ran native Hugo 0.173.2 and the same
experimental Kujo runtime b150948a for both SSG revisions. Rust 1.96.0
built the release binary with runtime-network, default features off,
LTO off, 16 codegen units for dependencies and 64 for kujolang. Do not
extrapolate these results to the published Kujo binary.

Use Node 26.12.1 with xmllint and set KUJO_BIN and HUGO_BIN to absolute
binary paths. From the SSG repository run the following for each size.

```sh
export PUBLISHING_MODE=full IDLE_ONLY=1 IDLE_RETRIES=0 IDLE_TIMEOUT_SECONDS=300
previous=$(mktemp)
git show 01b7db2:build.kujo > "$previous"
for n in 1000 10000; do
  TRIALS=4 KUJO_PREVIOUS="$previous" COMPARE_BYTES=1 nice -n 10 node scripts/benchmark-publishing.mjs "$n"
  TRIALS=10 nice -n 10 node scripts/benchmark-publishing.mjs "$n"
done
rm "$previous"
```

Each run starts with empty output. Only the build command is timed.
The fixture covers Markdown, YAML frontmatter, aliases, categories, tags,
paginated listings and archives, RSS, sitemaps, CSS and robots. Kujo also
validates the content schema and emits WebMCP, llms.txt, llms-full.txt and
AGENTS.md. Hugo includes summaries on term pages where Kujo emits links.
Watch mode, minification and network downloads are outside this fixture.
