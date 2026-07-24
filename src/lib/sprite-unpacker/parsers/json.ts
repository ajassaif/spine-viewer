import {
  dedupeFrameNames,
  isRecord,
  normalizeFrame,
  pivotFromAlignment,
  toBoolean,
  toNumber,
} from "../frame";
import type { ParsedConfig, SpriteFrame } from "../types";

/** Rect keys vary by exporter: `{x,y,w,h}` or `{x,y,width,height}`. */
function rectWidth(rect: Record<string, unknown>): number {
  return toNumber("w" in rect ? rect.w : rect.width);
}

function rectHeight(rect: Record<string, unknown>): number {
  return toNumber("h" in rect ? rect.h : rect.height);
}

/**
 * The generic TexturePacker-family entry: a packed `frame` rect, an optional
 * `spriteSourceSize` describing where it sits in the untrimmed sprite, and an
 * optional `sourceSize` giving the untrimmed dimensions.
 */
function parseGenericEntry(name: string, entry: unknown): SpriteFrame | null {
  if (!isRecord(entry)) return null;

  const rect = isRecord(entry.frame)
    ? entry.frame
    : isRecord(entry.rect)
      ? entry.rect
      : entry;
  if (!isRecord(rect)) return null;

  const trim = isRecord(entry.spriteSourceSize)
    ? entry.spriteSourceSize
    : isRecord(entry.trimmedRect)
      ? entry.trimmedRect
      : null;
  const source = isRecord(entry.sourceSize)
    ? entry.sourceSize
    : isRecord(entry.originalSize)
      ? entry.originalSize
      : null;

  const packedWidth = rectWidth(rect);
  const packedHeight = rectHeight(rect);

  return normalizeFrame(name, {
    atlasPage:
      typeof entry.atlas === "string"
        ? entry.atlas
        : typeof entry.image === "string"
          ? entry.image
          : null,
    x: toNumber(rect.x),
    y: toNumber(rect.y),
    width: packedWidth,
    height: packedHeight,
    rotated: toBoolean(entry.rotated),
    trimmed: toBoolean(entry.trimmed),
    sourceX: trim ? toNumber(trim.x) : 0,
    sourceY: trim ? toNumber(trim.y) : 0,
    trimmedWidth: trim ? rectWidth(trim) : packedWidth,
    trimmedHeight: trim ? rectHeight(trim) : packedHeight,
    sourceWidth: source
      ? rectWidth(source)
      : trim
        ? rectWidth(trim)
        : packedWidth,
    sourceHeight: source
      ? rectHeight(source)
      : trim
        ? rectHeight(trim)
        : packedHeight,
  });
}

/** Unity `SpriteMetaData` — untrimmed rects plus an alignment/pivot. */
function parseUnitySprite(
  entry: unknown,
  page: string | null,
): SpriteFrame | null {
  if (!isRecord(entry)) return null;
  const name = typeof entry.name === "string" ? entry.name : "";
  if (!name) return null;

  const rectRaw = entry.rect;
  if (!isRecord(rectRaw)) return null;
  const width = toNumber(rectRaw.width);
  const height = toNumber(rectRaw.height);
  if (!width || !height) return null;

  const pivot = isRecord(entry.pivot)
    ? { x: toNumber(entry.pivot.x, 0.5), y: toNumber(entry.pivot.y, 0.5) }
    : pivotFromAlignment(toNumber(entry.alignment));

  return normalizeFrame(name, {
    atlasPage: page,
    x: toNumber(rectRaw.x),
    y: toNumber(rectRaw.y),
    width,
    height,
    rotated: false,
    trimmed: false,
    sourceX: 0,
    sourceY: 0,
    sourceWidth: width,
    sourceHeight: height,
    trimmedWidth: width,
    trimmedHeight: height,
    originalWidth: width,
    originalHeight: height,
    trimX: 0,
    trimY: 0,
    trimWidth: width,
    trimHeight: height,
    pivotX: pivot.x,
    pivotY: pivot.y,
    offsetX: 0,
    offsetY: 0,
  });
}

/**
 * Tries each known JSON schema in turn, most specific first, so a
 * multipack file is never mistaken for a flat frame map.
 */
export function parseJsonConfig(text: string): ParsedConfig {
  const json = JSON.parse(text) as unknown;
  const frames: SpriteFrame[] = [];
  const pages = new Set<string>();
  const warnings: string[] = [];

  // 1. Multipack array-of-textures (TexturePacker "array" output).
  if (isRecord(json) && Array.isArray(json.textures)) {
    for (const texture of json.textures) {
      if (!isRecord(texture) || !Array.isArray(texture.frames)) continue;
      const page = typeof texture.image === "string" ? texture.image : null;
      if (page) pages.add(page);
      for (const entry of texture.frames) {
        if (!isRecord(entry) || typeof entry.filename !== "string") continue;
        const frame = parseGenericEntry(entry.filename, entry);
        if (frame) frames.push({ ...frame, atlasPage: frame.atlasPage ?? page });
      }
    }
    if (frames.length) {
      return {
        format: "json",
        frames: dedupeFrameNames(frames),
        atlasPages: [...pages],
        warnings,
      };
    }
  }

  // 2. Unity sprite sheets, in any of the three shapes Unity emits.
  if (isRecord(json)) {
    const page = typeof json.image === "string" ? json.image : null;
    const candidates: unknown[] = [];
    if (Array.isArray(json.sprites)) candidates.push(...json.sprites);
    if (Array.isArray(json.SpriteMetaData)) candidates.push(...json.SpriteMetaData);
    const importer = isRecord(json.TextureImporter) ? json.TextureImporter : null;
    const sheet = importer && isRecord(importer.spriteSheet) ? importer.spriteSheet : null;
    if (sheet && Array.isArray(sheet.sprites)) candidates.push(...sheet.sprites);

    for (const entry of candidates) {
      const frame = parseUnitySprite(entry, page);
      if (frame) frames.push(frame);
    }
    if (frames.length) {
      if (page) pages.add(page);
      return {
        format: "json",
        frames: dedupeFrameNames(frames),
        atlasPages: [...pages],
        warnings,
      };
    }
  }

  // 3. Flat `frames` map (hash format).
  if (isRecord(json) && isRecord(json.frames)) {
    for (const [name, entry] of Object.entries(json.frames)) {
      const frame = parseGenericEntry(name, entry);
      if (!frame) continue;
      frames.push(frame);
      if (frame.atlasPage) pages.add(frame.atlasPage);
    }
    return {
      format: "json",
      frames: dedupeFrameNames(frames),
      atlasPages: [...pages],
      warnings,
    };
  }

  // 4. Bare array of frame entries.
  if (Array.isArray(json)) {
    json.forEach((entry, index) => {
      const frame = parseGenericEntry(`sprite-${index + 1}`, entry);
      if (!frame) return;
      frames.push(frame);
      if (frame.atlasPage) pages.add(frame.atlasPage);
    });
    return {
      format: "json",
      frames: dedupeFrameNames(frames),
      atlasPages: [...pages],
      warnings,
    };
  }

  throw new Error("Unsupported JSON atlas schema.");
}
