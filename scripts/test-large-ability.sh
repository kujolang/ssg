#!/usr/bin/env bash
# Exercise the former scan ceiling without checking a large fixture into Git.
set -euo pipefail
tool="$(cd "$(dirname "$0")" && pwd)/ability-inspect.py"
site=$(mktemp -d)
trap 'rm -rf -- "$site"' EXIT
cd "$site"
mkdir -p output/feed
touch output/feed/index.xml output/sitemap.xml output/robots.txt output/llms.txt
node -e 'for(let i=0;i<10001;i++)require("fs").writeFileSync("output/"+i+".html","<title>Example</title>")'
python3 "$tool" output-inspect output >inspect.json
python3 "$tool" readiness output >ready.json
python3 "$tool" export output site.tar >archive.json
node - <<'JS'
const assert = require('node:assert/strict')
for (const file of ['inspect', 'ready', 'archive']) assert.equal(require('./'+file+'.json').file_count,10005)
assert.equal(require('./ready.json').ready,true)
assert.equal(require('./inspect.json').details.length,200)
assert.equal(require('./archive.json').sha256,require('crypto').createHash('sha256').update(require('fs').readFileSync('site.tar')).digest('hex'))
JS
