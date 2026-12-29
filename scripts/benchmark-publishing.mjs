// Local benchmark maintenance only. Node supplies a monotonic subprocess timer
// and independent file checks for both generators. Run from the repository root.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'

const site = 'https://example.org'
const trials = Number(process.env.TRIALS ?? 3)
const firstTrial = Number(process.env.FIRST_TRIAL ?? 1)
assert(Number.isSafeInteger(firstTrial) && firstTrial >= 1)
const baseline = process.env.KUJO_BASELINE
const compareArchives = process.env.COMPARE_ARCHIVES === '1'
const mode = process.env.PUBLISHING_MODE || 'standard'
assert(['standard', 'archives', 'full'].includes(mode))
const idleOnly = process.env.IDLE_ONLY === '1'
const avoidSecond = process.env.IDLE_AVOID_SECOND
if (avoidSecond !== undefined) {
  assert(idleOnly && /^[0-5]?\d$/.test(avoidSecond), 'IDLE_AVOID_SECOND requires IDLE_ONLY=1 and 0–59')
}
const retries = Number(process.env.IDLE_RETRIES ?? 0)
assert(Number.isSafeInteger(retries) && retries >= 0 && (idleOnly || retries === 0))
const previous = process.env.KUJO_PREVIOUS
const previousBin = process.env.KUJO_PREVIOUS_BIN
const compareBytes = process.env.COMPARE_BYTES === '1'
assert(!previousBin || previous, 'KUJO_PREVIOUS_BIN requires KUJO_PREVIOUS')
assert(!compareBytes || previous, 'COMPARE_BYTES requires KUJO_PREVIOUS')
assert(!compareArchives || mode === 'standard', 'COMPARE_ARCHIVES requires standard mode')
assert(!idleOnly || process.platform === 'linux', 'IDLE_ONLY requires Linux CPU accounting')
const sizes = process.argv.slice(2).map(Number)
const pad = (i) => String(i).padStart(5, '0')
const slug = (i) => 'article-' + pad(i)
const date = (i) => new Date(Date.UTC(2025, 11, 32 - i)).toISOString().slice(0, 10)
const tags = (i) => ['topic-' + (i % 20), 'topic-' + ((i + 7) % 20)]
const category = (i) => 'section-' + (i % 5)
const css = 'body { max-width: 48rem; margin: auto; font: 18px/1.5 system-ui }'
const layout = `<!doctype html><html><head><title>{{page_title}}</title>
<meta name="description" content="{{meta_description}}">{{canonical_tag}}
{{rss_link_tag}}<link rel="stylesheet" href="/assets/site.css"></head>
<body><nav><a href="/">Field notes</a></nav>{{content}}</body></html>`
const hugoLayout = layout
  .replace('{{page_title}}', '{{ .Title }}')
  .replace('{{meta_description}}', '{{ .Description }}')
  .replace('{{canonical_tag}}', '<link rel="canonical" href="{{ .Permalink }}">')
  .replace(
    '{{rss_link_tag}}',
    '<link rel="alternate" type="application/rss+xml" href="/index.xml">',
  )
const article =
  '<article><h1>{{title}}</h1><time>{{date}}</time> {{author}} {{categories_html}} {{tags_html}} {{body}}</article>'
const hugoArticle =
  '<article><h1>{{ .Title }}</h1><time>{{ .Date.Format "2006-01-02" }}</time> {{ .Params.author }} {{ range .Params.categories }}<span>{{ . }}</span>{{ end }} {{ range .Params.tags }}<span>{{ . }}</span>{{ end }} {{ .Content }}</article>'
const list = `<main>{{ range .Paginator.Pages }}<article><h2><a href="{{ .RelPermalink }}">{{ .Title }}</a></h2>
{{ .Summary }}{{ range .Params.tags }}<span>{{ . }}</span>{{ end }}</article>{{ end }}
{{ template "_internal/pagination.html" . }}</main>`

// Linux accounts for reaped children in /proc/self/stat. Both files count
// CPU time in USER_HZ. Count I/O wait and steal as unavailable capacity.
function cpuSample() {
  const ticks = fs
    .readFileSync('/proc/stat', 'utf8')
    .split('\n', 1)[0]
    .trim()
    .split(/\s+/)
    .slice(1, 9)
    .map(Number)
  const stat = fs.readFileSync('/proc/self/stat', 'utf8').split(') ').at(-1).split(' ')
  return {
    total: ticks.reduce((a, b) => a + b),
    idle: ticks[3],
    wait: ticks[4],
    steal: ticks[7],
    children: Number(stat[13]) + Number(stat[14]),
  }
}

function utilization(a, b) {
  const total = b.total - a.total
  assert(total > 0)
  const idle = (b.idle - a.idle) / total
  const child = (b.children - a.children) / total
  return {
    idle: +(idle * 100).toFixed(2),
    iowait: +(((b.wait - a.wait) / total) * 100).toFixed(2),
    steal: +(((b.steal - a.steal) / total) * 100).toFixed(2),
    other: +(Math.max(0, 1 - idle - child) * 100).toFixed(2),
  }
}

async function waitForIdle() {
  const deadline = Date.now() + Number(process.env.IDLE_TIMEOUT_SECONDS || 300) * 1000
  let consecutive = 0,
    sample = cpuSample()
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 1000))
    const current = cpuSample()
    const { idle } = utilization(sample, current)
    sample = current
    consecutive = idle >= 90 ? consecutive + 1 : 0
    if (consecutive < 3) continue
    // Give either engine the same start window between minute-based jobs.
    // Exclude 12 seconds before the job and five seconds after it.
    if (avoidSecond !== undefined) {
      const elapsed = (new Date().getUTCSeconds() - Number(avoidSecond) + 60) % 60
      if (elapsed < 5 || elapsed >= 48) continue
    }
    return idle
  }
  throw Error('No three consecutive seconds at 90% CPU idle. Next build did not start.')
}

function source(i) {
  return `---
title: Field note ${pad(i)}
description: Survey results for station ${pad(i)}
date: ${date(i)}
author: Alex Rivers
categories: [${category(i)}]
tags: [${tags(i).join(', ')}]
aliases: [/blog/${slug(i)}.html]
---

Station **${pad(i)}** sits on the eastern edge of the watershed. We returned to measure the stream after a week of steady rain and recorded the first signs of spring along the bank.

## Morning observations

We measured the water level at the old bridge and followed the trail downstream. The current was strongest where the channel narrowed between two limestone shelves.

- Water temperature was ${10 + (i % 12)} degrees.
- The gauge rose ${i % 9} centimeters overnight.
- Tracks were visible in the mud below the crossing.

## Next visit

The next survey will cover the bend near the orchard. Bring a spare set of batteries for the recorder and compare the readings with the upstream station. See the [field notes](/blog/) for earlier visits to the watershed.
`
}

function prepare(n, hugo) {
  const cwd = join(root, String(n), hugo ? 'Hugo' : 'Kujo')
  function write(path, data) {
    fs.mkdirSync(dirname(join(cwd, path)), { recursive: true })
    fs.writeFileSync(join(cwd, path), data)
  }
  if (hugo) {
    write(
      'hugo.toml',
      `baseURL = "${site}/"
title = "Field notes"
enableRobotsTXT = true
[pagination]
pagerSize = 25
[taxonomies]
category = "categories"
tag = "tags"
[outputs]
home = ["HTML","RSS"]
section = ["HTML"]
taxonomy = ["HTML"]
term = ["HTML"]
[services.rss]
limit = 20`,
    )
    write('layouts/single.html', hugoLayout.replace('{{content}}', hugoArticle))
    write('layouts/list.html', hugoLayout.replace('{{content}}', list))
    write('layouts/home.html', hugoLayout.replace('{{content}}', list))
    write('static/assets/site.css', css)
  } else {
    if (mode === 'full')
      write(
        'schema.json',
        JSON.stringify({
          posts: {
            required: ['title', 'date', 'categories', 'tags'],
            properties: {
              title: { type: 'string', minLength: 1 },
              tags: { type: 'array', items: { type: 'string' } },
            },
          },
        }),
      )
    write('templates/layout.html', layout)
    write('templates/post.html', article)
    write('assets/site.css', css)
    for (const f of ['build.kujo', 'scripts/build-parallel.sh']) write(f, fs.readFileSync(f))
  }
  for (let i = 1; i <= n; i++) write(`content/${hugo ? 'blog' : 'posts'}/${slug(i)}.md`, source(i))
  return cwd
}

const root = fs.mkdtempSync(join(tmpdir(), 'publishing-'))
console.error('Working directory', root)
for (const n of sizes.length ? sizes : [1000, 10000]) {
  assert(Number.isInteger(n) && n >= 50 && n <= 10000 && Number.isInteger(trials) && trials > 0)
  const dirs = [prepare(n, false), prepare(n, true)]
  let reference
  let attempt = 1
  for (let trial = firstTrial; trial < firstTrial + trials; ) {
    let quietRound = true
    const engines = trial % 2 ? ['Kujo', 'Hugo'] : ['Hugo', 'Kujo']
    // Alternate the pair and balance the baseline before and after it.
    if (baseline) {
      if (trial % 4 < 2) engines.unshift('Before')
      else engines.push('Before')
    }
    if (compareArchives) {
      if (trial % 4 < 2) engines.push('Archives')
      else engines.unshift('Archives')
    }
    if (previous) {
      if (trial % 4 < 2) engines.push('Previous')
      else engines.unshift('Previous')
    }
    for (const engine of engines) {
      const archives = engine === 'Archives' || (mode !== 'standard' && engine !== 'Before')
      const full = mode === 'full' && engine !== 'Before'
      const h = engine === 'Hugo' ? 1 : 0
      if ((baseline || previous) && !h) {
        fs.copyFileSync(
          engine === 'Before' ? baseline : engine === 'Previous' ? previous : 'build.kujo',
          join(dirs[0], 'build.kujo'),
        )
      }
      const cwd = dirs[h]
      const out = join(cwd, h ? 'public' : 'output')
      fs.rmSync(out, { recursive: true, force: true })
      if (full && !h) fs.rmSync(join(cwd, 'AGENTS.md'), { force: true })
      const [cmd, ...args] = h
        ? [process.env.HUGO_BIN || 'hugo', '--noBuildLock']
        : [
            'bash',
            'scripts/build-parallel.sh',
            'auto',
            'auto',
            '--site-url',
            site,
            '--posts-per-page',
            '25',
            ...(archives ? ['--taxonomy-archives'] : []),
            ...(full
              ? ['--content-schema', 'schema.json', '--llms-full', '--generate-agents']
              : []),
          ]
      const env =
        engine === 'Previous' && previousBin
          ? { ...process.env, KUJO_BIN: previousBin }
          : process.env
      const idleBefore = idleOnly ? await waitForIdle() : undefined
      const startedAt = idleOnly ? new Date().toISOString() : undefined
      const cpu = idleOnly ? cpuSample() : undefined
      const start = performance.now()
      const log = execFileSync(cmd, args, { cwd, env, encoding: 'utf8' })
      const ms = Math.round(performance.now() - start)
      const after = idleOnly ? cpuSample() : undefined
      const usage = idleOnly ? utilization(cpu, after) : undefined
      const otherCPU = usage?.other
      if (idleOnly && otherCPU > 10) quietRound = false
      const files = verify(out, n, h, archives)
      let digest
      if (compareBytes && (engine === 'Kujo' || engine === 'Previous')) {
        const hash = createHash('sha256')
        for (const path of fs.readdirSync(out, { recursive: true }).sort()) {
          const file = join(out, path)
          if (!fs.statSync(file).isFile()) continue
          const fileHash = createHash('sha256').update(fs.readFileSync(file)).digest('hex')
          hash.update(JSON.stringify([path, fileHash]))
        }
        if (full) hash.update(fs.readFileSync(join(cwd, 'AGENTS.md')))
        digest = hash.digest('hex')
        reference ??= digest
        assert.equal(digest, reference, 'Kujo output changed at ' + n + ' posts')
      }
      if (full && !h) {
        assert(fs.readFileSync(join(cwd, 'AGENTS.md'), 'utf8').includes('<!-- kujo-ssg:begin -->'))
        assert(!fs.existsSync(join(out, 'AGENTS.md')))
        const corpus = fs.readFileSync(join(out, 'llms-full.txt'), 'utf8')
        assert.equal(corpus.match(/^## Morning observations$/gm)?.length, n)
        assert.deepEqual(
          [...corpus.matchAll(/^## Field note (\d+)$/gm)].map((m) => Number(m[1])),
          Array.from({ length: n }, (_, i) => i + 1),
        )
      }
      const intervals = h ? undefined : outputIntervals(out, n)
      console.log(
        JSON.stringify({
          n,
          trial,
          files,
          digest,
          intervals,
          mode,
          idleBefore,
          startedAt,
          iowait: usage?.iowait,
          steal: usage?.steal,
          attempt: idleOnly ? attempt : undefined,
          childTicks: idleOnly ? after.children - cpu.children : undefined,
          otherCPU,
          quiet: idleOnly ? otherCPU <= 10 : undefined,
          engine,
          ms,
          phases: log.match(/phases:.*/)?.[0],
        }),
      )
    }
    // Keep every observation. Repeat the entire round in the same order,
    // never a single slow engine, and never select a run based on timing.
    if (!quietRound && attempt <= retries) {
      attempt++
      continue
    }
    if (!quietRound && retries) throw Error('Idle retry limit reached for trial ' + trial)
    trial++
    attempt = 1
  }
}

if (!process.env.KEEP_OUTPUT) fs.rmSync(root, { recursive: true, force: true })

// Approximate intervals between output writes, measured after the build.
function outputIntervals(out, n) {
  const time = (file) => fs.statSync(join(out, file)).mtimeMs
  // Pagination ranges can finish out of order. Inspect both listings.
  const writes = []
  for (let page = 1; page <= Math.ceil(n / 25); page++) {
    const path = page === 1 ? 'index.html' : 'page/' + page + '/index.html'
    writes.push(time(path), time('blog/' + path))
  }
  return {
    listingsMs: Math.round(Math.max(...writes) - Math.min(...writes)),
    llmsMs: Math.round(time('llms.txt') - time('robots.txt')),
  }
}

function verify(out, n, hugo, checkArchives) {
  const read = (file) => fs.readFileSync(join(out, file), 'utf8')
  const ids = Array.from({ length: n }, (_, i) => i + 1)
  const urls = ids.map((i) => site + '/blog/' + slug(i) + '/')
  const rss = hugo ? 'index.xml' : 'feed/index.xml'
  execFileSync('xmllint', ['--nonet', '--noout', rss, 'sitemap.xml'], { cwd: out })
  const links = (file, tag) =>
    Array.from(
      read(file).matchAll(new RegExp('<' + tag + '>([^<]+)</' + tag + '>', 'g')),
      (m) => m[1],
    )
  assert.deepEqual(links(rss, 'link').slice(1), urls.slice(0, 20))
  assert.deepEqual(
    links('sitemap.xml', 'loc')
      .filter((u) => u.includes('/blog/article-'))
      .sort(),
    urls,
  )
  assert.equal(read('assets/site.css'), css)
  assert(read('robots.txt').length)
  const archives = new Map()
  for (const i of ids) {
    const html = read('blog/' + slug(i) + '/index.html')
    for (const value of [
      '<h1>Field note ' + pad(i) + '</h1>',
      'Survey results for station ' + pad(i),
      urls[i - 1],
      'Alex Rivers',
      '<strong>' + pad(i) + '</strong>',
      '<li>',
      date(i).slice(0, 4),
      ...[category(i), ...tags(i)].map((t) => '>' + t + '</span>'),
    ]) {
      assert(html.includes(value), slug(i) + ' missing ' + value)
    }
    assert(read('blog/' + slug(i) + '.html').includes('/blog/' + slug(i) + '/'))
    for (const key of ['categories/' + category(i), ...tags(i).map((t) => 'tags/' + t)]) {
      if (!archives.has(key)) archives.set(key, [])
      archives.get(key).push(i)
    }
  }
  function listing(prefix, expected) {
    for (let offset = 0; offset < expected.length; offset += 25) {
      const file = prefix + (offset ? 'page/' + (offset / 25 + 1) + '/' : '') + 'index.html'
      const links = read(file).matchAll(/href="\/blog\/article-(\d+)\/"/g)
      assert.deepEqual(
        [...new Set(Array.from(links, (m) => Number(m[1])))],
        expected.slice(offset, offset + 25),
        file,
      )
    }
  }
  listing('', ids)
  listing('blog/', ids)
  if (hugo || checkArchives) {
    for (const [key, members] of archives) listing(key + '/', members)
  }
  if (!hugo) {
    assert.deepEqual(
      Array.from(
        read('llms.txt').matchAll(/\((https:\/\/example\.org\/blog\/article-\d+\/)\)/g),
        (m) => m[1],
      ),
      urls,
    )
    const items = JSON.parse(read('.well-known/kujo-site-index.json')).items
    assert.equal(items.length, n)
    const index = new Map(items.map((item) => [item.slug, item]))
    for (const i of ids) {
      const item = index.get(slug(i))
      assert.equal(item.published, date(i))
      assert.deepEqual(item.taxonomies, { categories: [category(i)], tags: tags(i).sort() })
    }
  }
  return fs.readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
    .length
}
