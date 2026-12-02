#!/usr/bin/env node
/**
 * Rasterize scene/ribbon-pin-scene.svg -> scene/ribbon-pin-scene.png (2x).
 *
 * Prefers @resvg/resvg-js (installed anywhere resolvable, including the
 * isolated tool prefix at /tmp/resvg-tool) with the bundled Chinese subset
 * font NotoSansSC-subset.otf, so the labels render here. Falls back to
 * ImageMagick `convert` if resvg is unavailable.
 *
 * Run:  node scene/render-png.mjs
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SVG = join(HERE, "ribbon-pin-scene.svg");
const PNG = join(HERE, "ribbon-pin-scene.png");
const FONT_FILE = join(HERE, "NotoSansSC-subset.otf");
const WIDTH = 1920;

const require = createRequire(import.meta.url);

let Resvg = null;
for (const spec of [
  "@resvg/resvg-js",
  "/tmp/resvg-tool/node_modules/@resvg/resvg-js",
]) {
  try {
    ({ Resvg } = require(spec));
    if (Resvg) break;
  } catch {
    /* try next */
  }
}

if (Resvg) {
  const svg = readFileSync(SVG, "utf8");
  const font = existsSync(FONT_FILE)
    ? {
        fontFiles: [FONT_FILE],
        loadSystemFonts: false,
        defaultFontFamily: "Noto Sans SC",
      }
    : { loadSystemFonts: true };
  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: WIDTH },
    background: "white",
    font,
  });
  const png = resvg.render().asPng();
  writeFileSync(PNG, png);
  console.log(`wrote ${PNG} (${png.length} bytes, width ${WIDTH}) via resvg`);
} else {
  try {
    execFileSync(
      "convert",
      [SVG, "-background", "white", "-resize", `${WIDTH}x`, PNG],
      { stdio: "inherit" },
    );
    console.log(`wrote ${PNG} via ImageMagick`);
  } catch (err) {
    console.error(
      "No SVG rasterizer available. Install @resvg/resvg-js or ImageMagick.",
    );
    console.error(err.message);
    process.exit(1);
  }
}

if (!existsSync(PNG)) process.exit(1);
