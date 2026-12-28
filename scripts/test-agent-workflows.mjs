// Integration contract. Test from a disposable project, including real stdio.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'

const cwd = fs.mkdtempSync(join(tmpdir(), 'kujo-watch-'))
const bin = process.env.KUJO_BIN || 'kujo'
const read = (path) => fs.readFileSync(join(cwd, path), 'utf8')
const write = (path, text) => fs.writeFileSync(join(cwd, path), text)
const exists = (path) => fs.existsSync(join(cwd, path))
const build = (...args) =>
  execFileSync(bin, ['run', 'build.kujo', ...(args.length ? ['--', ...args] : [])], {
    cwd,
    encoding: 'utf8',
    stdio: 'pipe',
    timeout: 60000,
  })
let watcher, server
try {
  for (const dir of ['content/posts', 'content/pages', 'content/guides', 'scripts'])
    fs.mkdirSync(join(cwd, dir), { recursive: true })
  for (const file of ['build.kujo', 'scripts/mcp.kujo', 'scripts/ability-inspect.py'])
    fs.copyFileSync(file, join(cwd, file))
  write('AGENTS.md', 'Human instructions\n')
  write(
    'kujo-ssg.yml',
    [
      'site_url: https://example.org',
      'posts_per_page: 1',
      'taxonomy_archives: true',
      'generate_agents: true',
      'llms_full: true',
      'content_schema: schema.json',
    ].join('\n'),
  )
  const schema = { required: ['title'], properties: { title: { type: 'string', minLength: 1 } } }
  write('schema.json', JSON.stringify({ posts: schema, guides: schema, pages: schema }))
  const post = (title, flags = '') =>
    `---\ntitle: "${title}"\ntags: [Example]\ncategories: [News]\ntaxonomies:\n  series: [Reading]\nprivate_note: SECRET\n${flags}\n---\nBody ${title}`
  write('content/posts/a.md', post('A & B'))
  write('content/posts/b.md', post('Beta'))
  write('content/posts/c.md', post('Hidden', 'search_exclude: true'))
  write('content/posts/d.md', post('Draft', 'draft: true'))
  write('content/pages/info.md', post('Info'))
  write('content/guides/tutorial.md', post('Tutorial'))
  build('--drafts')
  const agents = read('AGENTS.md')
  assert(agents.startsWith('Human instructions\n'))
  assert(!exists('output/AGENTS.md'))
  const full = read('output/llms-full.txt')
  for (const name of ['A & B', 'Beta', 'Info', 'Tutorial']) assert(full.includes('Body ' + name))
  assert(!/SECRET|Hidden|Draft/.test(full))
  const archives = ['tags/example', 'categories/news', 'series/reading']
  for (const path of archives) {
    const first = read('output/' + path + '/index.html')
    const second = read('output/' + path + '/page/2/index.html')
    assert((first + second).includes('A &amp; B') && (first + second).includes('Beta'))
    assert(!exists('output/' + path + '/page/3'))
    assert(read('output/sitemap.xml').includes('/' + path + '/page/2/'))
  }
  build('--phase', 'parallel', '--shards', '2')
  assert.equal(read('output/llms-full.txt'), full)
  assert.equal(read('AGENTS.md'), agents)
  build('--llms', 'private', '--no-webmcp')
  assert(!exists('output/llms-full.txt'))
  write('AGENTS.md', '<!-- kujo-ssg:begin -->')
  assert.throws(
    () => build(),
    (error) => /Ambiguous managed block/.test(error.stdout),
  )
  assert.equal(read('AGENTS.md'), '<!-- kujo-ssg:begin -->')
  fs.unlinkSync(join(cwd, 'AGENTS.md'))
  fs.symlinkSync('missing', join(cwd, 'AGENTS.md'))
  assert.throws(
    () => build(),
    (error) => /symlink/.test(error.stdout),
  )
  assert(!exists('missing'))
  fs.unlinkSync(join(cwd, 'AGENTS.md'))
  write('content/pages/tags.md', post('Conflict'))
  assert.throws(
    () => build(),
    (error) => /conflicts with existing route/.test(error.stdout),
  )
  fs.unlinkSync(join(cwd, 'content/pages/tags.md'))
  for (const dir of ['posts', 'pages', 'guides']) {
    const path = 'content/' + dir + '/broken.md'
    write(path, 'No frontmatter')
    assert.throws(
      () => build(),
      (error) => /broken\.md.*title/.test(error.stdout),
    )
    fs.unlinkSync(join(cwd, path))
  }
  server = spawn(bin, ['run', 'scripts/mcp.kujo'], { cwd, stdio: ['pipe', 'pipe', 'inherit'] })
  const lines = createInterface({ input: server.stdout })[Symbol.asyncIterator]()
  let id = 0
  async function request(method, params = {}) {
    server.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) + '\n')
    const response = JSON.parse((await lines.next()).value)
    assert.equal(response.id, id)
    return response
  }
  const call = (name) => request('tools/call', { name })
  const init = await request('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'test', version: '1' },
  })
  assert.equal(init.result.protocolVersion, '2025-06-18')
  server.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n')
  assert.equal((await request('tools/list')).result.tools.length, 4)
  assert.equal((await call('build')).error.code, -32602)
  assert.equal(
    (await request('tools/call', { name: 'readiness', arguments: { path: '..' } })).error.code,
    -32602,
  )
  assert.equal((await call('project')).result.structuredContent.settings.output, 'output')
  assert.equal((await call('validate_sources')).result.structuredContent.scanned, 6)
  assert.equal((await call('diagnostics')).result.structuredContent.status, 'unavailable')
  const startWatch = () =>
    spawn(bin, ['run', 'build.kujo', '--', '--watch'], {
      cwd,
      stdio: 'inherit',
      env: { ...process.env, KUJO_BIN: bin, KUJO_SSG_PERSIST_CACHE: '1' },
    })
  watcher = startWatch()
  let last = 0
  async function until(status) {
    const end = Date.now() + 45000
    while (Date.now() < end) {
      await delay(200)
      const data = (await call('diagnostics')).result.structuredContent
      if (data.finished_ms > last) {
        assert.equal(data.status, status, data.message)
        last = data.finished_ms
        return data.message
      }
    }
    throw Error('Missing watch diagnostics for ' + status)
  }
  await until('ok')
  assert((await call('readiness')).result.structuredContent.file_count > 0)
  write('content/posts/a.md', 'Missing title')
  assert.match(await until('failed'), /a.md.*title/)
  write('content/posts/a.md', post('Repaired'))
  assert.match(await until('ok'), /Cached posts reused: 2/)
  assert(read('output/llms-full.txt').includes('Repaired'))
  fs.unlinkSync(join(cwd, 'content/posts/b.md'))
  await until('ok')
  assert(!exists('output/blog/b') && !exists('output/tags/example/page/2'))
  write('content/posts/e.md', post('New'))
  await until('ok')
  assert(exists('output/blog/e/index.html'))
  write('content/pages/info.md', post('New navigation'))
  assert.match(await until('ok'), /Cached posts reused: 0/)
  const stopped = new Promise((resolve) => watcher.once('exit', resolve))
  watcher.kill('SIGINT')
  const timeout = delay(6000, -1, { ref: false })
  assert.equal(await Promise.race([stopped, timeout]), 0)
  if (fs.existsSync(bin)) {
    watcher = startWatch()
    assert.match(await until('ok'), /Cached posts reused: 3/)
    const exited = new Promise((resolve) => watcher.once('exit', resolve))
    watcher.kill('SIGINT')
    assert.equal(await Promise.race([exited, delay(6000, -1, { ref: false })]), 0)
  }
  console.log('Agent workflow contracts passed')
} finally {
  watcher?.kill('SIGKILL')
  server?.stdin.end()
  fs.rmSync(cwd, { recursive: true, force: true })
}
