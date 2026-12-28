import { createCanvas, loadImage } from "@napi-rs/canvas";
import { readFileSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import { logo } from "./brand.mjs";

const W = 1920,
  H = 1080,
  canvas = createCanvas(W, H),
  c = canvas.getContext("2d");
const hero = await loadImage("hero.webp");
const proof = JSON.parse(readFileSync("proof.json", "utf8"));
const ink = "#090909",
  white = "#fff",
  gray = "#dedede";
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => 1 - (1 - clamp(x)) ** 4;
function box(x, y, w, h, col = ink) {
  c.fillStyle = col;
  c.fillRect(x, y, w, h);
}
function text(str, x, y, size, col = ink, align = "left") {
  c.font = size + 'px "Departure Mono"';
  c.fillStyle = col;
  c.textAlign = align;
  c.fillText(String(str), x, y);
}
function tag(str, x, y, size = 40) {
  c.font = size + 'px "Departure Mono"';
  box(x, y, c.measureText(str).width + 42, size + 32);
  text(str, x + 21, y + size + 8, size, white);
}
function title(t, end) {
  // Reveal the website's print in alternating bands.
  for (let i = 0; i < 54; i++) {
    const x = 1920 * (1 - ease((t - 0.12 * (i % 3) - 0.003 * i) / 0.7));
    c.save();
    c.beginPath();
    c.rect(x, 20 * i, 1920, 20);
    c.clip();
    c.drawImage(hero, 0, 0, W, H);
    c.restore();
  }
  const grad = c.createLinearGradient(920, 0, 1250, 0);
  grad.addColorStop(0, white);
  grad.addColorStop(1, "rgba(255,255,255,0)");
  box(0, 0, 1250, H, grad);
  const y = 439 + 92 * (1 - ease(t / 0.57));
  if (end) logo(c, 112, y - 111, 118);
  else tag("KUJO  /  STATIC SITES", 111, 180, 33);
  text("SSG", end ? 261 : 103, y, end ? 148 : 202);
  if (t > 0.26) {
    if (end) {
      tag("github.com/kujolang/ssg", 112, 551, 39);
      text("BUILT WITH KUJO", 113, 759, 37);
    } else {
      text("Preview the draft.", 111, 600, 73);
      tag("Keep it offline.", 110, 661, 59);
      text("MARKDOWN   →   HTML", 111, 884, 40);
    }
  }
}
function heading(a, b) {
  text(a, 107, 114, 37);
  text(b, 1813, 114, 34, ink, "right");
  box(110, 151, 1700, 4);
}
const article = await loadImage("article.png");
function sheet(x, y, w, h) {
  box(x + 14, y + 14, w, h);
  box(x - 4, y - 4, w + 8, h + 8);
  box(x, y, w, h, white);
}
function cards(u) {
  for (let i = 0; i < 2; i++) {
    const x = 112 + 883 * i,
      y = 238 + 825 * (1 - ease((u - i * 0.19) / 0.7));
    sheet(x, y, 806, 660);
    box(x, y, 806, 113);
    text(i ? "PUBLIC BUILD" : "PREVIEW", x + 49, y + 77, 49, white);
    text(i ? "01" : "02", x + 750, y + 77, 48, white, "right");
    ["Release notes", "Next release"].slice(0, 2 - i).forEach((a, j) => {
      const h = y + 190 + j * 202;
      box(x + 51, h, 698, 148, gray);
      text(a, x + 82, h + 96, 56);
      if (j) tag("DRAFT", x + 563, h + 43, 28);
    });
  }
}
async function draw(t) {
  box(0, 0, W, H, white);
  if (t < 4 || t >= 45) return title(t < 4 ? t : t - 45, t >= 45);
  const u = t % 4;
  if (t < 8) {
    heading("KUJO SSG   /   ONE SOURCE", "TWO BUILDS");
    cards(u);
  } else if (t < 16) {
    const draft = t >= 12;
    heading(
      "AGENT   /   MARKDOWN",
      "content/posts/" + (draft ? "roadmap" : "release") + ".md",
    );
    sheet(112, 224, 1685, 725);
    const lines = (draft ? proof.draft : proof.release).split("\n");
    lines.forEach((l, i) => {
      let y = 315 + i * 71;
      let focus = draft ? i === 3 : i === 1;
      if (focus && u > 0.52)
        box(148, y - 52, 740 * ease((u - 0.52) / 0.52), 67);
      text(
        l,
        171,
        y + 44 * (1 - ease((u - i * 0.038) / 0.43)),
        44,
        focus && u > 0.64 ? white : ink,
      );
    });
  } else if (t < 20 || (t >= 24 && t < 28)) {
    const preview = t < 20;
    heading(
      "AGENT   /   " + (preview ? "PREVIEW" : "PUBLIC BUILD"),
      "LOCAL CLI",
    );
    const cmd =
      "kujo run build.kujo" + (preview ? " -- --drafts --output preview" : "");
    box(110, 243, 1700, 572);
    text("$ " + cmd.slice(0, Math.floor(u * 45)), 160, 369, 48, white);
    (preview ? proof.preview : proof.production).forEach((l, i) => {
      if (u > 1.23 + i * 0.27) text(l, 160, 523 + i * 104, 54, white);
    });
    if (u > 2.1)
      tag(preview ? "Include drafts" : "Default build", 110, 888, 45);
  } else if (t < 24) {
    heading("PREVIEW   /   REVIEW BOTH POSTS", "02   /   02");
    const x = 113 + 1730 * (1 - ease(u / 0.7));
    sheet(x, 229, 1070, 692);
    c.drawImage(article, x, 229, 1070, 684);
    const a = 910 + 1110 * (1 - ease((u - 0.53) / 0.74));
    sheet(a, 458, 883, 500);
    tag("DRAFT", a + 61, 501, 36);
    text("Next release", a + 61, 710, 75);
    text("Saved searches", a + 61, 863, 45);
  } else if (t < 32) {
    const f = await loadImage("frames/" + Math.floor(u * 30) + ".png");
    c.drawImage(f, 580, 0, 830, 1080, 1050, 170, 680, 885);
    heading("PUBLIC BUILD   /   OUTPUT", "01   /   02");
    text("01", 100, 590, 320);
    text("post generated", 113, 723, 76);
    tag("Release notes", 111, 824, 59);
  } else if (t < 36) {
    heading("AGENT   /   CHECK HTML + RSS", "output/");
    sheet(111, 209, 1120, 715);
    c.drawImage(article, 111, 209, 1120, 715);
    const x = 1280 + 712 * (1 - ease((u - 1.18) / 0.6));
    tag("feed/index.xml", x, 306, 40);
    [proof.rss.slice(0, 6), "<title>", " Release notes", "</title>"].forEach(
      (s, i) => text(s, x, 526 + 84 * i, 46),
    );
  } else if (t < 40) {
    heading("AGENT   /   CHECK SITEMAP", "output/sitemap.xml");
    box(110, 260, 1700, 218);
    text(proof.loc, 164, 394, 54, white);
    [
      ["/blog/release/", "FOUND"],
      ["/blog/roadmap/", "ABSENT"],
    ].forEach(([l, v], i) => {
      text(l, 110, 672 + 184 * i, 64);
      if (u > 0.85 + i * 0.76) tag(v, 1500, 593 + i * 184, 54);
    });
  } else {
    heading("AGENT   /   PUBLIC FILES", "DRAFT CHECK");
    proof.checks.forEach(({ file }, i) => {
      let y = 300 + i * 137;
      text(file, 110, y, 51);
      if (t > 40.15 + i * 0.27) tag("PASS", 1590, y - 69, 47);
      box(110, y + 42, 1700, 3);
    });
    if (t > 41.15) {
      text("3 / 3", 105, 917, 199);
      text("You decide when", 960, 816, 63);
      text("to deploy.", 960, 909, 63);
    }
  }
}
if (process.argv.includes("preview")) {
  for (const t of [3, 7, 11, 15, 19, 23, 27, 31, 35, 39, 44, 47]) {
    await draw(t);
    writeFileSync(
      "preview" + String(t).padStart(2, "0") + ".png",
      canvas.toBuffer("image/png"),
    );
  }
} else
  for (let frame = 0; frame < 1152; frame++) {
    await draw(frame / 24);
    if (!process.stdout.write(canvas.data()))
      await once(process.stdout, "drain");
  }
