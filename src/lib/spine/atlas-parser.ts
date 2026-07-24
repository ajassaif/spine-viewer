/**
 * Atlas text differs between Spine versions — 3.x opens with a blank line and
 * indents region properties, 4.x does not. Rather than depend on that layout,
 * texture pages are found by scanning for image filenames directly, which
 * holds for every version and for nested page paths.
 */

const IMAGE_REF_PATTERN = /[^\s"']+\.(?:png|jpg|jpeg|webp|avif)/gi;

/** Strips the BOM, normalises line endings, and drops leading blank lines. */
export function normalizeAtlasText(text: string): string {
  const lines = text
    .replace(/^﻿/, "")
    .replace(/\r\n?/g, "\n")
    .split("\n");
  while (lines.length > 0 && lines[0].trim() === "") lines.shift();
  return lines.join("\n");
}

function toPosix(value: string): string {
  return value.replace(/\\/g, "/");
}

/** Every texture page filename referenced by the atlas, de-duplicated. */
export function parseAtlasImageRefs(atlasText: string): string[] {
  const matches = atlasText.match(IMAGE_REF_PATTERN) ?? [];
  return Array.from(
    new Set(matches.map((ref) => toPosix(ref).trim()).filter(Boolean)),
  );
}

/**
 * Region names — non-indented, colon-free lines, skipping the first such line
 * in each block because that one is the page header.
 */
export function parseAtlasRegionNames(atlasText: string): string[] {
  const lines = atlasText.replace(/\r\n?/g, "\n").split("\n");
  const regions = new Set<string>();
  let sawPageHeader = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      // A blank line starts a new page block.
      sawPageHeader = false;
      continue;
    }
    if (/^\s/.test(line) || trimmed.includes(":")) continue;

    if (!sawPageHeader) {
      sawPageHeader = true;
      continue;
    }
    regions.add(trimmed);
  }

  return Array.from(regions);
}

/**
 * Texture pages exported with premultiplied alpha are conventionally tagged
 * with a `pma` token in the filename.
 */
export function detectPremultipliedAlpha(imageRefs: string[]): boolean {
  return imageRefs.some((name) => /(^|[_-])pma([_.-]|$)/i.test(name));
}
