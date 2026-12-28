import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  cpSync,
  rmSync,
  existsSync,
  mkdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
const cwd = mkdtempSync(tmpdir() + "/ssg-demo-");
try {
  cpSync("../../templates", cwd + "/templates", { recursive: true });
  cpSync("../../build.kujo", cwd + "/build.kujo");
  cpSync("example", cwd, { recursive: true });
  mkdirSync(cwd + "/assets");
  const read = (file) => readFileSync(cwd + "/" + file, "utf8").trim();
  function build(...args) {
    const output = execFileSync(
      process.env.KUJO_BIN || "kujo",
      ["run", "build.kujo", ...args],
      { cwd, encoding: "utf8" },
    );
    return output
      .split("\n")
      .map((s) => s.trim())
      .filter((s) =>
        /^(Build complete|Posts generated|Output directory)/.test(s),
      );
  }
  const preview = build("--", "--drafts", "--output", "preview"),
    production = build();
  assert.equal(preview[1], "Posts generated: 2");
  assert.equal(production[1], "Posts generated: 1");
  const release = "blog/release/index.html",
    draft = "blog/roadmap/index.html";
  assert(read("preview/" + draft).includes("Saved searches"));
  assert(read("preview/" + release).includes("Search every page"));
  assert(!existsSync(cwd + "/output/" + draft));
  const files = [release, "feed/index.xml", "sitemap.xml"];
  const checks = files.map((file) => {
    const body = read("output/" + file);
    assert(body.includes("https://example.com/blog/release/"));
    assert(!/roadmap|Next release|Saved searches/i.test(body));
    if (process.argv.includes("--share"))
      cpSync(cwd + "/output/" + file, "share/public/demo/" + file);
    return { file, release: true, roadmap: false };
  });
  const article = read("output/" + release)
    .split("<main>")[1]
    .split("</main>")[0]
    .trim();
  assert(article.includes("Search every page"));
  const rss = read("output/feed/index.xml").match(
    /<item><title>.*?<\/title>/,
  )[0];
  const loc = read("output/sitemap.xml").match(/<loc>[^<]+release\/<\/loc>/)[0];
  console.log(
    JSON.stringify(
      {
        release: read("content/posts/release.md"),
        draft: read("content/posts/roadmap.md"),
        preview,
        production,
        article,
        rss,
        loc,
        checks,
      },
      null,
      2,
    ),
  );
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
