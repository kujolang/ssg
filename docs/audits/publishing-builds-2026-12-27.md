# Publishing benchmark against Hugo

## Clean build times in seconds

| Posts | Generator | Run 1 | Run 2 | Run 3 | Median | Kujo time / Hugo time |
|---:|---|---:|---:|---:|---:|---:|
| 1,000 | Hugo | 1.404 | 1.268 | 1.633 | 1.404 | |
| 1,000 | Kujo | 8.260 | 8.255 | 8.310 | 8.260 | 5.88× |
| 10,000 | Hugo | 22.779 | 21.707 | 25.879 | 22.779 | |
| 10,000 | Kujo | 261.393 | 291.172 | 253.482 | 261.393 | 11.48× |

At ten times the post count, Kujo took 31.6 times as long and Hugo took
16.2 times as long. Kujo's largest phase in every run was finalization.
The driver reports rounded seconds and excludes some overhead.

| Posts | Phase | Run 1 | Run 2 | Run 3 |
|---:|---|---:|---:|---:|
| 1,000 | Setup | 0.2 | 0.2 | 0.2 |
| 1,000 | Render | 3.0 | 3.2 | 3.2 |
| 1,000 | Finalize | 5.0 | 4.8 | 4.8 |
| 10,000 | Setup | 1.9 | 4.4 | 4.2 |
| 10,000 | Render | 42.7 | 97.1 | 75.3 |
| 10,000 | Finalize | 216.6 | 189.0 | 173.4 |

In the median 10,000-post run, 216.6 seconds (83%) went to finalization.
Output timestamps place the public index write about 101 seconds into that
phase, the last blog listing another 54 seconds later, and the end of
llms.txt about 61 seconds after the sitemap. The feed and sitemap appeared
within half a second of the last listing. These intervals include other work
between writes and cannot isolate individual functions. The first places
to profile are record merging and public index construction, then repeated
post parsing in the listing and llms.txt loops in `build.kujo`.

## What each build publishes

Counts refer to source posts. Each generator reads the same deterministic
Markdown (about 940 bytes per post) from disk. Each file contains YAML
frontmatter with title, description, author, unique date, category, two tags
and an alias. The body has paragraphs, headings, emphasis, a list and a link.
The synthetic site uses a shared article structure and one CSS file. It
exercises the publishing features below, without image processing, minification,
remote resources, or a production theme.

| Output | Kujo SSG | Hugo |
|---|:---:|:---:|
| Metadata, canonical URL and rendered Markdown | ✓ | ✓ |
| Five categories and 20 tags displayed on posts | ✓ | ✓ |
| Paginated archives for individual taxonomy terms | ✗ | ✓ |
| Home and blog listings, 25 posts per page | ✓ | ✓ |
| Site RSS with the latest 20 posts | ✓ | ✓ |
| XML sitemap with every post and a separate robots.txt | ✓ | ✓ |
| Flat HTML redirects for posts | ✓ | ✓ |
| WebMCP public index and llms.txt | ✓ | ✗ |

These are outputs for this configuration. Hugo groups posts into taxonomy
archives automatically. Kujo exposes taxonomy membership in the public index.
The generators also differ in listing markup, summaries, redirects and
auxiliary files. Kujo wrote 2,169 and 21,609 files. Hugo wrote 2,235 and
22,035. The [article-only comparison](article-builds-2026-12-27.md) uses a
different workload.

## Reproduction

On December 27, 2026 the local Rig build slot ran on an Intel Mac with 12
logical CPUs and 16 GiB RAM. Kujo SSG at `185dd19` used Kujo 1.11.0 with
`build-parallel.sh auto auto` (12 workers, 12 or 84 shards). Hugo 0.173.2
used the benchmark project's hugo-bin launcher with `--noBuildLock`.
Node 26.12.1 timed the complete command including launcher startup. Output
removal, fixture creation and validation are outside the timer. Builds run
serially in alternating order with fresh output and normal OS filesystem
caches. Three trials on a shared workstation give a local comparison.

From the SSG root with Kujo, Hugo, Node and xmllint on PATH, run

```sh
rig slot run --kind build -- node scripts/benchmark-publishing.mjs 1000 10000
```

Without Rig, run the Node command directly. Optional KUJO_BIN and HUGO_BIN
must be absolute paths. For a smoke test use `TRIALS=1 node scripts/benchmark-publishing.mjs 100`.
Set KEEP_OUTPUT=1 to retain the generated temporary directory.

After each run the harness checks every article and redirect, the ordered
membership of each home and blog page, XML well-formedness, RSS order,
sitemap coverage, CSS and robots output. It checks all Hugo term listings
and every Kujo public index record's date and taxonomy membership.
