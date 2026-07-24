import { dedupeFrameNames, normalizeFrame, toBoolean, toNumber } from "../frame";
import type { ParsedConfig, SpriteFrame } from "../types";

const ELEMENT = /<(SubTexture|sprite|Sprite|frame)\b([^/>]*?)(?:\/>|>(?:[\s\S]*?)<\/\1>)/gmu;
const ATTRIBUTE = /([A-Za-z_:][A-Za-z0-9_.:-]*)=["']([^"']*)["']/gmu;

/**
 * Starling / Sparrow style atlases.
 *
 * Attribute names differ across exporters, so they are read generically and
 * resolved by alias. Starling encodes trim as negative `frameX`/`frameY`,
 * which become positive source offsets.
 */
export function parseXmlConfig(text: string): ParsedConfig {
  const pages = new Set<string>();
  const frames: SpriteFrame[] = [];

  const documentPage =
    text.match(/(?:imagePath|image|texture|atlasImage)=["']([^"']+)["']/u)?.[1] ??
    null;
  if (documentPage) pages.add(documentPage);

  for (const match of text.matchAll(ELEMENT)) {
    const attributes = Object.fromEntries(
      [...(match[2] ?? "").matchAll(ATTRIBUTE)].map((a) => [a[1], a[2]]),
    ) as Record<string, string | undefined>;

    const name =
      attributes.name ?? attributes.n ?? attributes.id ?? attributes.filename;
    if (!name) continue;

    const page =
      attributes.image ?? attributes.texture ?? attributes.page ?? documentPage;
    if (page) pages.add(page);

    const width = toNumber(attributes.width ?? attributes.w);
    const height = toNumber(attributes.height ?? attributes.h);
    if (!width || !height) continue;

    const frameX = toNumber(attributes.frameX);
    const frameY = toNumber(attributes.frameY);
    const frameWidth = toNumber(attributes.frameWidth, width);
    const frameHeight = toNumber(attributes.frameHeight, height);

    frames.push(
      normalizeFrame(name, {
        atlasPage: page ?? null,
        x: toNumber(attributes.x),
        y: toNumber(attributes.y),
        width,
        height,
        rotated: toBoolean(attributes.rotated ?? attributes.r),
        trimmed:
          frameX !== 0 ||
          frameY !== 0 ||
          frameWidth !== width ||
          frameHeight !== height,
        sourceX: frameX < 0 ? Math.abs(frameX) : toNumber(attributes.sourceX),
        sourceY: frameY < 0 ? Math.abs(frameY) : toNumber(attributes.sourceY),
        sourceWidth: frameWidth,
        sourceHeight: frameHeight,
        trimmedWidth: width,
        trimmedHeight: height,
      }),
    );
  }

  if (!frames.length) throw new Error("Unsupported XML atlas schema.");

  return {
    format: "xml",
    frames: dedupeFrameNames(frames),
    atlasPages: [...pages],
    warnings: [],
  };
}
