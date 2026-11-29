#!/usr/bin/env node
// Regenerate the self-hosted heading font subset (public/fonts/zcool-xiaowei-400.woff2).
// Run manually when site copy changes:  node scripts/make-font-subsets.mjs
// Body text needs no subset: layout.tsx links /fonts/fonts.css, the committed
// @fontsource Noto Sans SC slice set (full unicode coverage, same-origin).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const CACHE = ".cache/fonts";
const OUT = "public/fonts";
const SOURCE = {
  file: "ZCOOLXiaoWei-Regular.ttf",
  url: "https://github.com/google/fonts/raw/main/ofl/zcoolxiaowei/ZCOOLXiaoWei-Regular.ttf",
  sha256: "a42b620140f493db42f741351dfbf343c0936d58588ee8004b8b2a218d997ff1",
};

function collectCharset() {
  const chars = new Set();
  const roots = ["content", "lib", "components", "app"];
  const skip = new Set(["node_modules", ".next", "dist", "shots", ".cache"]);
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (skip.has(e.name)) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(tsx?|json|mjs|css)$/.test(e.name)) {
        for (const ch of fs.readFileSync(p, "utf8")) chars.add(ch);
      }
    }
  };
  roots.forEach(walk);
  return [...chars].join("");
}

fs.mkdirSync(CACHE, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

if (!fs.existsSync(path.join(OUT, "fonts.css"))) {
  throw new Error("public/fonts/fonts.css (self-hosted Noto Sans SC) is missing — restore it before subsetting");
}

const src = path.join(CACHE, SOURCE.file);
if (!fs.existsSync(src)) {
  console.log("download", SOURCE.url);
  execFileSync("curl", ["-sL", "-o", src, SOURCE.url]);
}
const hash = createHash("sha256").update(fs.readFileSync(src)).digest("hex");
if (hash !== SOURCE.sha256) throw new Error(`${SOURCE.file}: sha256 ${hash} != ${SOURCE.sha256}`);

const textFile = path.join(CACHE, "charset.txt");
fs.writeFileSync(textFile, collectCharset());

const out = path.join(OUT, "zcool-xiaowei-400.woff2");
execFileSync(
  "python3",
  [
    "-m", "fontTools.subset", src,
    `--text-file=${textFile}`,
    "--flavor=woff2",
    `--output-file=${out}`,
    "--layout-features=*",
    "--no-hinting",
    "--desubroutinize",
  ],
  { stdio: "inherit" },
);
console.log(out, `${(fs.statSync(out).size / 1024).toFixed(0)}KB`);
