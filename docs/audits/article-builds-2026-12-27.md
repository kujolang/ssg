# Clean article builds compared with Hugo

On December 27, 2026, Kujo SSG at `8ffc4e8` built 10,000 articles in
**6.520 seconds** with automatic sharding. Hugo took **6.322 seconds**.
The median gap was 198 ms (3.1%). At 1,000 articles, Kujo's parallel
median was 266 ms lower (21.5%). The ranges overlap at both sizes.
Three runs on a shared workstation cannot establish a consistent winner.

## Wall time in seconds

| Articles | Generator | Run 1 | Run 2 | Run 3 | Median |
|---:|---|---:|---:|---:|---:|
| 1,000 | Hugo | 1.524 | 1.236 | 1.215 | 1.236 |
| 1,000 | Kujo VM | 1.811 | 1.888 | 1.573 | 1.811 |
| 1,000 | Kujo parallel | 0.970 | 1.605 | 0.946 | 0.970 |
| 10,000 | Hugo | 7.491 | 6.322 | 5.604 | 6.322 |
| 10,000 | Kujo VM | 16.729 | 15.094 | 19.390 | 16.729 |
| 10,000 | Kujo parallel | 6.520 | 8.845 | 5.948 | 6.520 |

In the median 10,000-article parallel run, the driver reported about
2.0 seconds in setup, 4.2 seconds rendering and 0.1 seconds finalizing.
Those rounded phase measurements exclude some driver overhead. Setup
includes scanning the content directory and writing the worker manifest.

The earlier single-process Kujo SSG 1.2.1 measurements were 11.041 s
and 117.733 s on this machine. The new single-process medians are 6.1×
and 7.0× faster. Enabling parallel rendering brings the total improvement
to 11.4× and 18.1× respectively. Those historical measurements were
taken separately. Only the table above uses interleaved trials.

## Workload and checks

- Local Rig build slot on macOS (Darwin 25.6.0), Intel Core i7-9750H,
  12 logical CPUs, 16 GiB RAM. Kujo 1.11.0 and Hugo 0.173.2 via hugo-bin.
- Use the [article source and templates](https://github.com/kujolang/kujo/tree/e7e6bf680c10ad034ff9d3ecd247f734d47f977b/benchmarks/ssg).
  The historical runner pins an older generator. Reuse its fixtures and
  Markdown generation loop with the commands below. Copy this revision's
  `build.kujo` and `scripts/build-parallel.sh` into the Kujo fixture before
  timing, preserving the script path. Run each generator in a fresh project
  directory. The measured driver was copied to the fixture root.
- Use matching zero-padded filenames and identical Markdown bytes in
  `content/posts/` for Kujo and `content/` for Hugo. Each source has a
  numbered heading, eight paragraphs with emphasis and a link, and two
  list items. No YAML metadata, images or custom configuration for Kujo.
  The Kujo post template contains only `{{body}}` and its layout wraps
  `{{content}}`. Hugo renders `.Content` in a single layout.
- For each size run Hugo, parallel, VM, then parallel, VM, Hugo, then
  VM, Hugo, parallel. Time one command at a time from process launch
  through exit. Exclude fixture setup, dependency installs and validation.
  Leave OS caches warm. Auto selected 12 shards and 12 workers.
- Check the expected article count and compare every generated file
  against that generator's earlier output for the same route. All 99,000
  article comparisons passed. Kujo also matched its 404, favicon and
  font stylesheet in each trial. The CLI reported the expected post totals.

From the corresponding project directories with the dependencies on PATH:

```bash
hugo --noBuildLock

flags=(--site-url https://example.org --posts-at-root --no-index --no-aux --no-webmcp --no-aliases)
kujo run ./build.kujo -- "${flags[@]}"
bash scripts/build-parallel.sh auto auto "${flags[@]}"
```

These results measure clean article builds. Metadata-heavy sites, navigation,
listings, search indexes, feeds, and asset processing require additional work.
The article timings do not predict their throughput. For correctness, a
separate comparison against `6e7d9d5` produced identical file trees in 12
combinations of starter and minimal templates, draft and sorting options,
WebMCP, and index and auxiliary output settings.
