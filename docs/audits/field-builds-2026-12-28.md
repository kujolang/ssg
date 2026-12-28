# Kujo SSG build times, December 28, 2026

[Raw timings for 66 checked builds](field-trials-2026-12-28.csv) · [Interactive charts](https://kujo-ssg-field-20261228.devio-digital.workers.dev/)

Kujo took 34.5% less time than Hugo in the paired 10,000-post Markdown
test and won all three runs. With publishing features enabled, Kujo's
median was 113 ms lower and the pair count tied 2–2. Hugo won every
1,000-post pair. These runs do not establish a consistent overall lead.

The new SSG normalizes only supplied frontmatter, reuses common taxonomy
markup and splits listing pages across up to four workers. At 10,000 posts,
the median interval between the first and last listing writes fell from
1,954.5 ms to 662 ms. Rendering posts still took 6.0–7.0 seconds.

## Markdown article medians in seconds

| Generator | 1,000 | 10,000 |
|---|---:|---:|
| Kujo SSG | 0.740 | 3.259 |
| Hugo | 0.573 | 6.986 |
| Astro | 4.203 | 22.458 |
| Eleventy | 1.946 | 25.386 |
| Qwik City | 8.150 | 31.118 |
| Next.js | 11.439 | 29.620 |

## Markdown in the same session

| Posts | Kujo median (s) | Hugo median (s) | Kujo wins |
|---:|---:|---:|---:|
| 1,000 | 0.740 | 0.633 | 0/3 |
| 10,000 | 3.259 | 4.972 | 3/3 |

## Full publishing

| Posts | Kujo median (s) | Hugo median (s) | Kujo wins | Earlier Kujo median (s) | Change in Kujo time |
|---:|---:|---:|---:|---:|---:|
| 1,000 | 1.1875 | 0.9715 | 0/4 | 1.333 | -10.9% |
| 10,000 | 8.4335 | 8.5465 | 2/4 | 9.7645 | -13.6% |

The [Rig fixtures](https://github.com/kujolang/kujo/tree/e7e6bf680c10ad034ff9d3ecd247f734d47f977b/benchmarks/ssg) use Astro 7.5.3, Eleventy 3.2.0, Qwik City 1.20.5 and Next.js 16.5.3. The SSG code is at `a774cdb`.

## Reproducing the full publishing comparison

Run from the SSG checkout with the release build of the experimental
[Kujo VM](https://github.com/kujolang/kujo/commit/09ab7523) in `KUJO_BIN`
and the native Hugo v0.173.2 executable in `HUGO_BIN`. To include the
previous version in every round, supply a trusted local copy of its build
script. The comparison runs that code with the same VM and parallel driver.

```sh
baseline=$(mktemp)
git show 6d6077c:build.kujo > "$baseline"
KUJO_BASELINE="$baseline" TRIALS=4 rig slot run --kind build -- node scripts/benchmark-publishing.mjs 1000 10000
rm "$baseline"
```

Omit `KUJO_BASELINE` for the standard two-engine run. The runner alternates
which generator starts each pair. Over four rounds, the earlier SSG runs
twice before the pair and twice after. The timer includes process startup
and disk writes. Fixture setup, output removal between trials and checks
are outside the timer. The listing interval measures the earliest to latest
home or blog listing write because page ranges can now finish out of order.

The [publishing fixture](publishing-builds-2026-12-27.md) checks frontmatter,
rendered Markdown, categories, tags, redirects, RSS, sitemaps, CSS, robots
and both paginated listings. Hugo adds paginated term archives. Kujo adds
its WebMCP index and llms.txt. Each size uses 25 posts per listing page.

## Reading the six-generator comparison

The original Rig Markdown fixtures use root-level article routes and
minimal wrappers. Each build starts with a fresh project directory. The
runner checks the title, formatting, link and list item in every article.
Kujo uses the parallel driver with the same flags as the original
single-process article test. It skips aliases, listings, auxiliary files
and WebMCP for this workload. Qwik City uses its WebAssembly fallback on
this Mac. Both Hugo sessions launch the executable directly.

The first session rotates the original five generators across three rounds
at each size. The second session alternates Kujo and Hugo for three more
rounds per size. The field table uses the five first-session medians and
the second-session Kujo median. Use the second session for direct
Kujo–Hugo comparisons. The CSV labels the sessions `field`, `matched` and
`publishing` in execution order.

The local Rig host was a shared Intel i7-9750H Mac with 12 logical CPUs,
16 GiB RAM and Node 26.12.1. Other work, including tests, overlapped the
field session. The measured rankings apply to these workloads and this
machine. Close margins merit another run on an idle host.
