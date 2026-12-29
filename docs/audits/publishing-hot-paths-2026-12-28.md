# Full publishing after taxonomy, date and output changes

[Raw timings](publishing-hot-paths-2026-12-28.csv) cover every timed build,
including an incomplete control. Pair results exclude three-way controls.
The comparison uses SSG 7c6a348 on experimental Kujo runtime 71b22b3d
and native Hugo 0.173.2. These measurements do not describe the published
Kujo package.

## 1,000 posts

Kujo won all ten alternating pairs. Seven pairs stayed quiet, with median
times of 512 ms for Kujo and 577 ms for Hugo (11.3% less elapsed time).
Five quiet pairs ran Kujo first. Median CPU time summed across both cores
was 890 ms for Kujo and 860 ms for Hugo. Including the three contested
pairs, elapsed medians were 512.5 and 577 ms respectively.

## 10,000 posts

Kujo won eight of the ten planned pairs. Elapsed medians were 5,408.5 ms
for Kujo and 6,478 ms for Hugo. No pair stayed quiet. Six more alternating
pairs under the same CPU thresholds gave Kujo five more wins and no quiet
pairs. Across all sixteen, the medians were 5,794 ms and 6,508.5 ms
respectively. The first engine alternated evenly. These are contested
measurements. A repeatable idle result at this size still requires a
reserved test window.

## Verification and costs

The control runs used SSG 808a530 and runtime b150948a for Previous.
Kujo's output paths, file hashes and AGENTS.md matched in all four complete
1,000-post and both complete 10,000-post controls. Kujo produced 2,414
and 24,014 output files. Hugo produced 2,235 and 22,035.

The revised stack took less elapsed time and less CPU in each control at
1,000 posts. Median elapsed time was 535 ms versus 580 ms. Only one of
those controls stayed quiet (526 versus 567 ms). Both 10,000-post
controls had contention. Median child CPU time there was 9.695 s for
the new stack and 10.345 s for the old. The comparison combines the
following changes and cannot assign the gains to any one of them.

- Reuse normalized taxonomy arrays for matching raw labels within a
  worker, after validating the original frontmatter.
- Format RSS dates after selecting the first twenty items and newest post.
- Decode sorted post rows once for listing cards, public Markdown links,
  full text and taxonomy membership.
- Use exclusive creation for new text files to avoid a separate existence
  lookup and prevent concurrent writers from replacing each other.

## Method

Use the [same full fixture and host rules](webmcp-rig-2026-12-28.md)
on the shared two-vCPU Linux x86-64 rig. Both engines received the same
posts, frontmatter, category and tag archives, pagination, aliases, feeds,
sitemap, CSS and robots. Kujo also validated the schema and emitted WebMCP,
llms.txt, llms-full.txt and AGENTS.md. Hugo's archive listings included
summaries. Minification, preview and network downloads were outside the
fixture. Fixture setup, output cleanup and verification were untimed.

Each command needed at least 90% idle for three consecutive seconds.
A quiet round also required every build to measure at most 10% other CPU,
including wait and steal time. The first 10,000-post control timed out
after Kujo while waiting up to 420 seconds for Hugo's idle window. The
CSV preserves it as incomplete. The rerun allowed 900 seconds for each
idle window with the same thresholds. Both Kujo binaries used Rust 1.96,
release mode, runtime-network only, LTO disabled and 64 codegen units
for kujolang with 16 for dependencies.

Set KUJO_BIN, HUGO_BIN and OLD_KUJO to the corresponding absolute binary
paths. Run from the SSG checkout with Node 26.12.1 and xmllint available.

```sh
export PUBLISHING_MODE=full IDLE_ONLY=1 IDLE_RETRIES=0
previous=$(mktemp)
git show 808a530:build.kujo > "$previous"
for n in 1000 10000; do
  if [ "$n" = 1000 ]; then
    controls=4
    export IDLE_TIMEOUT_SECONDS=420
  else
    controls=2
    export IDLE_TIMEOUT_SECONDS=900
  fi
  TRIALS=$controls KUJO_PREVIOUS="$previous" KUJO_PREVIOUS_BIN="$OLD_KUJO" COMPARE_BYTES=1 nice -n 10 node scripts/benchmark-publishing.mjs "$n"
  TRIALS=10 nice -n 10 node scripts/benchmark-publishing.mjs "$n"
done
rm "$previous"
```

The additional series used the same environment with
`IDLE_TIMEOUT_SECONDS=420 FIRST_TRIAL=11 TRIALS=6 nice -n 10 node scripts/benchmark-publishing.mjs 10000`.
