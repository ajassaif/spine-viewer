/**
 * Downloads the official Esoteric Software Spine runtimes into
 * `public/vendor/spine/<series>/`.
 *
 * 3.x predates the npm packages, so those come from the versioned branches of
 * the spine-runtimes repo. 4.x come from the published npm package via unpkg.
 *
 * Note: the Spine Runtimes are licensed under the Spine Runtimes License and
 * require a valid Spine licence to use in a product.
 */
import { mkdir, writeFile, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "vendor", "spine");

const GH = (branch, path) =>
  `https://raw.githubusercontent.com/EsotericSoftware/spine-runtimes/${branch}/${path}`;
const NPM = (version, path) =>
  `https://unpkg.com/@esotericsoftware/spine-player@${version}/${path}`;

/**
 * Each target lists candidate URLs; the first that responds 200 wins. This
 * absorbs the package-layout changes between 4.0 and 4.3.
 */
const TARGETS = [
  {
    series: "3.6",
    files: [
      {
        out: "spine-widget.js",
        urls: [GH("3.6", "spine-ts/build/spine-widget.js")],
      },
    ],
  },
  {
    series: "3.7",
    files: [
      { out: "spine-player.js", urls: [GH("3.7", "spine-ts/build/spine-player.js")] },
      {
        out: "spine-player.css",
        urls: [GH("3.7", "spine-ts/player/css/spine-player.css")],
      },
    ],
  },
  {
    series: "3.8",
    files: [
      { out: "spine-player.js", urls: [GH("3.8", "spine-ts/build/spine-player.js")] },
      {
        out: "spine-player.css",
        urls: [GH("3.8", "spine-ts/player/css/spine-player.css")],
      },
    ],
  },
  {
    series: "4.0",
    version: "4.0.31",
    files: [
      {
        out: "spine-player.min.js",
        urls: [
          NPM("4.0.31", "dist/iife/spine-player.min.js"),
          NPM("4.0.31", "dist/iife/spine-player.js"),
          GH("4.0", "spine-ts/spine-player/dist/iife/spine-player.js"),
        ],
      },
      {
        out: "spine-player.css",
        urls: [
          NPM("4.0.31", "dist/spine-player.css"),
          NPM("4.0.31", "css/spine-player.css"),
          GH("4.0", "spine-ts/spine-player/css/spine-player.css"),
        ],
      },
    ],
  },
  {
    series: "4.1",
    version: "4.1.56",
    files: [
      {
        out: "spine-player.min.js",
        urls: [
          NPM("4.1.56", "dist/iife/spine-player.min.js"),
          NPM("4.1.56", "dist/iife/spine-player.js"),
        ],
      },
      {
        out: "spine-player.min.css",
        urls: [
          NPM("4.1.56", "dist/spine-player.min.css"),
          NPM("4.1.56", "dist/spine-player.css"),
          GH("4.1", "spine-ts/spine-player/css/spine-player.css"),
        ],
      },
    ],
  },
  {
    series: "4.2",
    version: "4.2.119",
    files: [
      {
        out: "spine-player.min.js",
        urls: [
          NPM("4.2.119", "dist/iife/spine-player.min.js"),
          NPM("4.2.119", "dist/iife/spine-player.js"),
        ],
      },
      {
        out: "spine-player.min.css",
        urls: [
          NPM("4.2.119", "dist/spine-player.min.css"),
          NPM("4.2.119", "dist/spine-player.css"),
        ],
      },
    ],
  },
  {
    series: "4.3",
    version: "4.3.11",
    files: [
      {
        out: "spine-player.min.js",
        urls: [
          NPM("4.3.11", "dist/iife/spine-player.min.js"),
          NPM("4.3.11", "dist/iife/spine-player.js"),
        ],
      },
      {
        out: "spine-player.min.css",
        urls: [
          NPM("4.3.11", "dist/spine-player.min.css"),
          NPM("4.3.11", "dist/spine-player.css"),
        ],
      },
    ],
  },
];

async function fetchFirst(urls) {
  const failures = [];
  for (const url of urls) {
    try {
      const response = await fetch(url, { redirect: "follow" });
      if (!response.ok) {
        failures.push(`${response.status} ${url}`);
        continue;
      }
      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.length < 512) {
        failures.push(`too small (${buffer.length}B) ${url}`);
        continue;
      }
      return { buffer, url };
    } catch (error) {
      failures.push(`${error.message} ${url}`);
    }
  }
  throw new Error(`All candidates failed:\n  ${failures.join("\n  ")}`);
}

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

const force = process.argv.includes("--force");
let downloaded = 0;
let skipped = 0;
let failed = 0;

for (const target of TARGETS) {
  const dir = join(OUT, target.series);
  await mkdir(dir, { recursive: true });

  for (const file of target.files) {
    const dest = join(dir, file.out);
    if (!force && (await exists(dest))) {
      console.log(`  skip  ${target.series}/${file.out}`);
      skipped += 1;
      continue;
    }
    try {
      const { buffer, url } = await fetchFirst(file.urls);
      await writeFile(dest, buffer);
      console.log(
        `  ok    ${target.series}/${file.out}  ${(buffer.length / 1024).toFixed(0)} KB  <- ${url}`,
      );
      downloaded += 1;
    } catch (error) {
      console.error(`  FAIL  ${target.series}/${file.out}\n${error.message}`);
      failed += 1;
    }
  }
}

console.log(
  `\nSpine runtimes: ${downloaded} downloaded, ${skipped} skipped, ${failed} failed.`,
);
if (failed > 0) process.exitCode = 1;
