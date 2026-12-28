# Local development and publishing for agents

Run these commands in a trusted project root with Kujo 1.11.0. The options
below are independent. Existing sites keep their routes and output files
until you enable each feature.

## Start a watch session

```sh
kujo run build.kujo -- --watch
```

Use `KUJO_BIN` to pin the child runtime. Use the repository root containing
`build.kujo`. A watcher builds immediately and polls input hashes between
builds. It follows edits, additions, moves and removals under content,
templates and assets, including the static fallback. Changes to config,
the schema file or the builder trigger a rebuild. Restart to change output
directories. Use one watcher per project. Stop with Ctrl+C on POSIX.

During a session the watcher reuses rendered HTML and excerpts for unchanged
posts. Changing shared inputs such as navigation pages, templates, lookups
or site configuration invalidates all post renders. Remote image downloads
disable reuse. Each build still scans frontmatter, writes the output tree and
regenerates listings, feeds and indexes so deleted routes disappear. Build
failures can leave partial output. Publish only a successful clean build.
The watcher does not serve HTTP or refresh a browser.

For a trusted project, opt into reuse across watcher restarts with

```bash
KUJO_BIN="$(command -v kujo)" KUJO_SSG_PERSIST_CACHE=1 kujo run build.kujo -- --watch
```

This requires a file path for KUJO_BIN. The cache key includes the runtime
file hash, command arguments, settings, shared input hashes and post source.
Keep the executable fixed while watching. Clear the cache after moving
the project or changing external dependencies. Clean builds bypass it.

Keep `.kujo-ssg-cache/` private and out of deployment artifacts. It contains
rendered content, possibly drafts, and the last build log. Delete it between
sessions to reclaim space. The JSON snapshot at
`.kujo-ssg-cache/diagnostics.json` records `building`, `ok` or `failed`,
Unix millisecond timestamps, exit status and bounded process output.
Use timestamps to distinguish an old snapshot after the watcher exits.

## Connect an MCP client

Run `kujo run scripts/mcp.kujo` as a stdio server from the same project root.
Use a separate process for the watcher. The server uses the
[MCP initialization handshake](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle)
and [tool calls](https://modelcontextprotocol.io/specification/2025-11-25/server/tools).
A client that supports a working directory can use this configuration.

```json
{
  "mcpServers": {
    "kujo-ssg": {
      "command": "kujo",
      "args": ["run", "scripts/mcp.kujo"],
      "cwd": "/absolute/path/to/ssg"
    }
  }
}
```

| Read-only tool | Result |
|---|---|
| `project` | Allowlisted settings from `--inspect-config` |
| `validate_sources` | Markdown size and frontmatter boundary checks |
| `readiness` | Generated link, title and auxiliary file checks |
| `diagnostics` | Latest watcher snapshot or `unavailable` before the first build |

Each tool accepts an empty object. Poll `diagnostics` for live build and
schema errors. Source and readiness checks use the existing Python 3
inspection helper and require project-relative paths. They use the saved
project configuration. Watch-only CLI overrides apply to that watch session.
Only connect trusted clients because errors can contain project paths and
content. No tool can trigger builds, export files or supply shell commands.
The server is independent of public browser WebMCP.

## Validate frontmatter

Save the following as `schema.json` and build with
`kujo run build.kujo -- --content-schema schema.json`.

```json
{
  "posts": {
    "required": ["title"],
    "properties": {
      "title": {"type": "string", "minLength": 1},
      "tags": {"type": "array", "items": {"type": "string"}}
    }
  },
  "pages": {"required": ["title"]},
  "guides": {"required": ["title", "audience"]}
}
```

Keys are collection slugs. Kujo's `json_schema_validate` subset checks raw
YAML fields before defaults and draft filtering. A missing header supplies
an empty object. Invalid frontmatter stops the build with the source path.
Schema violations include the keyword and field path. Unlisted collections
retain the normal permissive behavior.

## Configure automatic publishing

Add whichever settings you need to `kujo-ssg.yml`.

```yaml
site_url: https://example.org
content_schema: schema.json
taxonomy_archives: true
llms_full: true
generate_agents: true
```

- `--taxonomy-archives` builds post taxonomy indexes and term pages such as
  `/tags/`, `/tags/kujo/` and `/categories/news/`. Custom post taxonomies
  use the same pattern. Term pages follow post order and `posts_per_page`.
  Archives use a minimal HTML list with previous and next links, honor
  `--no-aliases` and join the sitemap when enabled. Conflicting routes
  or ambiguous term slugs stop the build.
- `--llms-full` publishes titles, URLs and Markdown bodies from pages, posts
  and custom collections into `llms-full.txt`. It requires a site URL and
  public LLM output. `--no-aux` or `--llms private` suppresses it. Review
  the entire Markdown body, including comments, before opting in.
- Both additions omit drafts and entries with `search_exclude: true`, even
  in preview builds. Those flags do not provide access control for HTML.
- `--generate-agents` creates or updates the region between
  `<!-- kujo-ssg:begin -->` and `<!-- kujo-ssg:end -->` in the project
  root's `AGENTS.md` after a successful build. Handwritten text outside the
  block survives. Symlinks and unmatched or repeated markers are rejected.
  The file stays outside generated site output.

For large projects, see the [bounded inspection and export limits](ability-integration.md).

## Building large archives

Use automatic sharding to reuse Markdown from the post workers.

```sh
bash scripts/build-parallel.sh auto auto --site-url https://example.org \
  --taxonomy-archives --llms-full --content-schema schema.json --generate-agents
```

In-process workers retain up to 32 MiB of full-text document strings across
all shards. Above that budget, the builder rereads the remaining eligible
sources. Serial and separate-process builds also use source files. Drafts
and search exclusions apply to both paths.

For at least 256 records and multiple shards, up to four tasks group
contiguous ranges in listing order while the site index and listings build.
The coordinator merges ranges in order and checks collisions across ranges.
Up to four writers own separate term directories. Only the coordinator
appends archive sitemap entries, in the same order as the serial build.
