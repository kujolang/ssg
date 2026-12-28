#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$root/scripts/test_helpers.sh"
export KUJO_BIN="${KUJO_BIN:-kujo}"
site="$(mktemp -d)"
trap 'rm -rf -- "$site"' EXIT
cp "$root/build.kujo" "$site/"
cd "$site"
mkdir -p content/posts/nested content/pages templates
echo '<html><body>{{content}}</body></html>' > templates/layout.html
echo '<article>{{body}}</article>' > templates/post.html
echo '<main>{{body}}</main>' > templates/page.html
echo '<h2>{{title}}</h2>{{navigation}}{{body}}' > templates/post-feature.html
echo '# Welcome' > content/pages/welcome.md
echo '# Plain **article**' > 'content/posts/nested/Plain Article.md'
echo '# Another' > content/posts/other.md
cat > content/posts/override.md <<'POST'
---
title: A & B
custom_url: custom
date: 2026-12-24
template: feature
excerpt: "Explicit **summary**"
---
## Example
POST
echo '---
draft: true
date: 2026-12-25
---
Hidden' > content/posts/draft.md

build=("$KUJO_BIN" run ./build.kujo -- --site-url https://example.org)
parallel=(bash "$root/scripts/build-parallel.sh")
lean=(--no-index --no-aux --no-webmcp)
run_expect_success "${build[@]}" "${lean[@]}" --output serial
assert_output_contains 'Posts generated: 3'
assert_file_contains serial/blog/plain-article/index.html '<strong>article</strong>'
assert_file_contains serial/blog/custom/index.html 'A &amp; B'
assert_file_contains serial/blog/custom/index.html 'welcome/'
assert_path_exists serial/blog/other.html
assert_path_missing serial/blog/draft
assert_path_missing serial/feed
run_expect_success "${parallel[@]}" auto 5 --site-url https://example.org "${lean[@]}" --output parallel
assert_output_contains '5 shards, 5 concurrent'
assert_output_contains 'Posts generated: 3'
diff -r serial parallel

# UTF-8, padded CRLF delimiters, literal dashes and a body rule.
printf ' ---\r\ntitle: "Café --- 世界"\r\n --- \r\nBefore\r\n---\r\nAfter\r\n' > content/posts/padded.md
run_expect_success "${build[@]}" --phase parallel --shards 32 --output padded
assert_file_contains padded/feed/index.xml 'Café --- 世界'
assert_file_contains padded/blog/padded/index.html 'After'
assert_file_contains padded/blog/padded/index.html '<p>---</p>'
rm content/posts/padded.md

# A rejected automatic task must stop the build before finalization.
printf '\377\376' > content/posts/broken.md
run_expect_failure "${parallel[@]}" auto auto --site-url https://example.org --output rejected
assert_output_contains 'broken.md'
assert_path_missing rejected/index.html
assert_path_missing rejected/sitemap.xml
rm content/posts/broken.md
run_expect_failure "${build[@]}" --phase parallel --shards 65
assert_output_contains 'Parallel worker count must not exceed 64'

# Direct children and nested files above succeeded. Neither an external
# file nor a linked child should be admitted by the manifest reader.
run_expect_success "${build[@]}" --phase setup --output checked
ln -s ../pages/welcome.md content/posts/linked.md
for path in content/pages/welcome.md content/posts/../pages/welcome.md content/posts/linked.md; do
	printf '["%s"]\n' "$path" > checked/.kujo-post-manifest.json
	run_expect_failure "${build[@]}" --phase posts --output checked
	assert_output_contains 'invalid or out-of-root Markdown path'
done
rm content/posts/linked.md

# The search index still consumes excerpts without any listing records.
run_expect_success "${parallel[@]}" 4 2 --site-url https://example.org --no-index --no-aux --webmcp --output search
assert_file_contains search/.well-known/kujo-site-index.json 'Explicit summary'
assert_file_contains search/.well-known/kujo-site-index.json 'Plain article'
assert_file_not_contains search/.well-known/kujo-site-index.json 'Hidden'

# Newest date comes from a shard summary even when the listing sort is by title.
run_expect_success "${build[@]}" --sort-by title --output full
run_expect_success "${parallel[@]}" 5 3 --site-url https://example.org --sort-by title --output shards
assert_file_contains shards/feed/index.xml '<lastBuildDate>Thu, 24 Dec 2026'
assert_file_contains shards/feed/index.xml 'Explicit summary'
for dir in full shards; do
	# Order of sitemap entries is shard-dependent.
	awk '/<url>/ { block = ""; inside = 1 }
		inside { block = block $0 }
		/<\/url>/ { print block; inside = 0 }
		!inside && !/<\/url>/ { print }
	' "$dir/sitemap.xml" | LC_ALL=C sort > "$dir/urls"
	rm "$dir/sitemap.xml"
done
diff -r full shards

# Listing and feed-only builds must agree on decoded links across page breaks.
cat > content/posts/encoded.md <<'POST'
---
title: "One, two %2C"
tags: ["alpha,beta", "sale%25"]
date: 2025-02-01
---
one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty twenty-one twenty-two twenty-three twenty-four twenty-five twenty-six twenty-seven twenty-eight twenty-nine thirty extra
POST
run_expect_success "${build[@]}" --posts-per-page 1 --output listed
run_expect_success "${build[@]}" --no-index --output unlisted
diff listed/llms.txt unlisted/llms.txt
assert_file_contains listed/llms.txt '[One, two %2C](https://example.org/blog/encoded/)'
assert_file_contains listed/feed/index.xml 'twenty-nine thirty...'
assert_file_contains listed/.well-known/kujo-site-index.json '"alpha,beta"'

# Disk rows cannot claim the VM-only field to bypass JSON validation.
for problem in fragment JSON shape unsafe; do
	run_expect_success "${build[@]}" --phase setup
	run_expect_success "${build[@]}" --phase posts
	case "$problem" in
		fragment) payload=$'invalid\ttags' ;;
		JSON) payload='invalid' ;;
		shape) payload='{"url":"/test/","type":"posts"}' ;;
		unsafe) payload='{"url":"/../","id":"posts:test","type":"posts"}' ;;
	esac
	printf 'posts\t/test/\tposts:test\t%s\n' "$payload" >> output/.kujo-webmcp-records-0.tmp
	run_expect_failure "${build[@]}" --phase finalize
	if [[ "$problem" == unsafe ]]; then
		assert_output_contains 'Unsafe WebMCP public record URL or ID'
	else
		assert_output_contains "Invalid WebMCP public record $problem"
	fi
done

# Finalization must reject repeated IDs and URLs in valid record fragments.
for field in ID URL; do
	run_expect_success "${build[@]}" --phase setup
	run_expect_success "${build[@]}" --phase posts
	id='posts:custom'
	url='/blog/custom/'
	if [[ "$field" == URL ]]; then id='posts:other-id'; fi
	printf 'posts\t%s\t%s\t{"id":"%s","url":"%s","type":"posts"}\n' "$url" "$id" "$id" "$url" >> output/.kujo-webmcp-records-0.tmp
	run_expect_failure "${build[@]}" --phase finalize
	assert_output_contains "Duplicate WebMCP public record $field"
done

# Incomplete, corrupt or mixed-mode worker output must not finalize.
run_expect_success "${build[@]}" --phase setup "${lean[@]}"
run_expect_failure "${build[@]}" --phase finalize "${lean[@]}"
assert_output_contains 'missing or invalid post shard summary'
run_expect_success "${build[@]}" --phase posts "${lean[@]}"
assert_path_missing output/.kujo-records-0.tmp
run_expect_failure "${build[@]}" --phase finalize
assert_output_contains 'incompatible post shard summary'
echo broken > output/.kujo-summary-0.tmp
run_expect_failure "${build[@]}" --phase finalize "${lean[@]}"
assert_output_contains 'incompatible post shard summary'

rm -rf content/posts
mkdir content/posts
run_expect_success "${parallel[@]}" 2 2 "${lean[@]}"
assert_output_contains 'Posts generated: 0'
assert_path_missing output/.kujo-summary-0.tmp
# Repeated groups still deduplicate case variants, preserve article order
# and keep a changed author from leaking into the next post.
echo '<article>{{author}} {{categories}} {{body}}</article>' > templates/post.html
for i in 1 2 3; do
	author='Alice'
	category='West'
	if [ "$i" = 3 ]; then author='Bob'; category='East'; fi
	printf '%s\ntitle: Entry %s\nauthor: %s\ntags: [Blue, blue, Green]\ncategories: " Local , News "\ncategory: %s\n%s\nBody\n' \
		--- "$i" "$author" "$category" --- > "content/posts/item-$i.md"
done
archive_args=(--taxonomy-archives --llms-full --posts-per-page 3 --blog-slug journal)
run_expect_success "${build[@]}" "${archive_args[@]}" --output recurring
assert_file_contains recurring/journal/item-2/index.html 'Alice'
assert_file_contains recurring/journal/item-3/index.html 'Bob'
# Reusing scalar categories must preserve normalization and singular overrides.
assert_file_contains recurring/journal/item-2/index.html 'Alice Local, News, West '
assert_file_contains recurring/journal/item-3/index.html 'Bob Local, News, East '
assert_file_contains recurring/categories/west/index.html 'journal/item-2/'
assert_file_not_contains recurring/categories/west/index.html 'journal/item-3/'
assert_file_contains recurring/categories/east/index.html 'journal/item-3/'
assert_path_exists recurring/journal/item-3.html
for tag in blue green; do
	grep -o 'journal/item-[0-9]/' "recurring/tags/$tag/index.html" > links
	diff <(printf 'journal/item-%s/\n' 1 2 3) links
done
# Disabling listing pages must preserve the other outputs from the same rows.
run_expect_success "${build[@]}" "${archive_args[@]}" --no-index --phase parallel --shards 2 --output archives-only
assert_path_missing archives-only/index.html
assert_path_missing archives-only/journal/index.html
for path in tags llms.txt llms-full.txt feed/index.xml; do
	diff -r "recurring/$path" "archives-only/$path"
done
rm content/posts/item-*.md
# Cross the 256-post flush boundary and interleave recurring taxonomies.
echo '<article>{{title}} {{date}} {{tags_html}} {{body}}</article>' > templates/post.html
for ((i=1; i<=257; i++)); do
	printf '%s\ntitle: "Field %s & notes"\ndate: 2024-02-29\ntags: [topic-%s, common]\n%s\nBody\n' \
		--- "$i" "$((i%3))" --- > "content/posts/post-$i.md"
done
run_expect_success "${parallel[@]}" auto 1 --site-url https://example.org --posts-per-page 25 --output batched
assert_output_contains '1 shards, 1 concurrent'
assert_output_contains 'Posts generated: 257'
assert_file_contains batched/blog/post-257/index.html 'Field 257 &amp; notes'
assert_file_contains batched/blog/post-257/index.html 'February 29, 2024'
assert_file_contains batched/llms.txt '[Field 257 & notes](https://example.org/blog/post-257/)'
assert_file_contains batched/sitemap.xml 'https://example.org/blog/post-257/'
assert_path_exists batched/blog/page/11/index.html
node - <<'JS'
const assert = require('node:assert/strict')
const index = require('./batched/.well-known/kujo-site-index.json')
const posts = index.items.filter(item => item.type === 'posts')
assert.equal(posts.length, 257)
for (const post of posts) {
  const id = Number(post.slug.split('-')[1])
  assert.deepEqual(post.taxonomies.tags, ['common', 'topic-' + id % 3])
}
JS
# Eleven pages split unevenly across four workers. Compare ordered fragments
# and every paginated route with the single-worker result.
run_expect_success "${parallel[@]}" 4 4 --site-url https://example.org --posts-per-page 25 --output ranges
for path in llms.txt feed/index.xml .well-known/kujo-site-index.json page blog/page index.html blog/index.html; do
	diff -r "batched/$path" "ranges/$path"
done
diff <(grep '/page/' batched/sitemap.xml) <(grep '/page/' ranges/sitemap.xml)
assert_file_contains ranges/blog/post-257/index.html '<span class="tag">topic-2</span>'
assert_file_not_contains ranges/blog/post-257/index.html '<span class="tag">topic-1</span>'
# Cross the concurrent index threshold with a partial final range.
for ((i=258; i<=513; i++)); do
	printf '%s\ntitle: Field %s\ntags: [topic-%s]\n%s\nBody\n' \
		--- "$i" "$((i%3))" --- > "content/posts/post-$i.md"
done
# Compare the ordered parallel archive and corpus against serial rendering.
extras=(--taxonomy-archives --llms-full)
run_expect_success "${build[@]}" "${extras[@]}" --phase parallel --shards 4 --posts-per-page 25 --output shared
run_expect_success "${build[@]}" "${extras[@]}" --posts-per-page 25 --output reference
assert_path_exists shared/tags/common/page/11/index.html
assert_file_contains shared/llms-full.txt '## Field 513'
diff -qr -x sitemap.xml reference shared
diff <(sort reference/sitemap.xml) <(sort shared/sitemap.xml)
run_expect_success "${parallel[@]}" auto auto --site-url https://example.org "${extras[@]}" --posts-per-page 25 --output automatic
assert_output_contains 'Parallel build complete'
diff -qr -x sitemap.xml reference automatic
diff <(grep '/tags/' reference/sitemap.xml) <(grep '/tags/' automatic/sitemap.xml)
run_expect_success "${build[@]}" "${extras[@]}" --phase parallel --shards 17 --posts-per-page 25 --output waves
assert_output_contains '17 shards, 16 concurrency'
diff -qr -x sitemap.xml reference waves
diff <(sort reference/sitemap.xml) <(sort waves/sitemap.xml)
# Slug collisions in separate ranges must fail during the ordered merge.
printf '%s\ntitle: First\ntags: ["One Two"]\n%s\nA\n' --- --- > content/posts/aaa.md
printf '%s\ntitle: Last\ntags: ["One-Two"]\n%s\nB\n' --- --- > content/posts/zzz.md
run_expect_failure "${build[@]}" --phase parallel --shards 2 --taxonomy-archives --output ambiguous
assert_output_contains 'Ambiguous taxonomy slug tags/one-two/'
echo 'Render path checks passed'
