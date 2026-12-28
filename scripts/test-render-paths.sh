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
echo 'Render path checks passed'
