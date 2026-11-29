#!/usr/bin/env node
// Self-hosts the site's Chinese webfonts so no page ever touches
// fonts.googleapis.com / fonts.gstatic.com at run time: mainland visitors
// cannot reach Google hosts, and a failed fetch used to leave most Chinese
// rendered as tofu glyphs (QA run_72f0f246, page.home.fonts).
//
// Source of truth: the @fontsource npm packages pinned in package.json —
// the same subsetted unicode-range woff2 builds Google serves, SIL OFL
// licensed. This script copies the weights the site uses into
// public/fonts/files/ and writes public/fonts/fonts.css with the same
// @font-face rules rewritten to same-origin /fonts/files/ URLs.
// site-config.json's fontLinks points at that one file, so the committed
// woff2 files are what every build ships; neither the build nor the page
// needs Google. Run manually after a font bump:
//   npm install && node scripts/sync-fonts.mjs
import { access, copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const FONTS = [
  { pkg: "@fontsource/noto-sans-sc", weights: ["400", "700"] },
  { pkg: "@fontsource/zcool-xiaowei", weights: ["400"] },
];
const OUT = join("public", "fonts");

await mkdir(join(OUT, "files"), { recursive: true });
let css = "";
let files = 0;
for (const { pkg, weights } of FONTS) {
  const base = join("node_modules", pkg);
  try {
    await access(join(base, "package.json"));
  } catch {
    throw new Error(`${pkg} is not installed — run npm install first`);
  }
  for (const weight of weights) {
    let text = await readFile(join(base, `${weight}.css`), "utf8");
    // Ship woff2 only: drop the legacy .woff fallback refs, then copy every
    // woff2 subset the rules reference.
    text = text.replace(/,\s*url\((['"]?)\.\/files\/[^)'"]+\.woff\1\)\s*format\((['"])woff\2\)/g, "");
    const refs = [...new Set([...text.matchAll(/url\((['"]?)\.\/files\/([^)'"]+)\1\)/g)].map((m) => m[2]))];
    for (const name of refs) {
      await copyFile(join(base, "files", name), join(OUT, "files", name));
      files += 1;
    }
    text = text.replaceAll("./files/", "/fonts/files/");
    css += `/* ${pkg} weight ${weight} — self-hosted from the pinned @fontsource package (SIL OFL 1.1) */\n${text.trim()}\n`;
  }
}
await writeFile(join(OUT, "fonts.css"), css);
console.log(`sync-fonts: ${files} woff2 files, fonts.css ${(css.length / 1024).toFixed(1)} KB`);
