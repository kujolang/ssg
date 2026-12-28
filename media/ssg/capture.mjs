import { chromium } from "playwright-core";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { unlinkSync } from "node:fs";
const browser = await chromium.launch({
  args: ["--disable-gpu"],
  executablePath:
    process.env.CHROME ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  const page = await browser.newPage({
    viewport: { width: 1050, height: 670 },
  });
  await page.route("http://demo.local/**", (route) =>
    route.fulfill({
      path: resolve(
        route.request().url().endsWith(".woff2")
          ? "DepartureMono-Regular.woff2"
          : "share/public/demo/blog/release/index.html",
      ),
    }),
  );
  await page.goto("http://demo.local/");
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({
    path: "article.pdf",
    width: "1050px",
    height: "670px",
    printBackground: true,
  });
  execFileSync("pdftoppm", [
    "-r",
    "144",
    "-png",
    "-singlefile",
    "article.pdf",
    "article",
  ]);
  unlinkSync("article.pdf");
} finally {
  await browser.close();
}
