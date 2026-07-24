import {
  dedupeFrameNames,
  normalizeFrame,
  parsePointTuple,
  parseRectTuple,
  parseSizeTuple,
} from "../frame";
import type { ParsedConfig, SpriteFrame } from "../types";

const FRAME_ENTRY = /<key>([^<]+)<\/key>\s*<dict>([\s\S]*?)<\/dict>/gmu;

function readString(block: string, key: string): string {
  const pattern = new RegExp(
    `<key>${key}<\\/key>\\s*<string>([^<]+)<\\/string>`,
    "u",
  );
  return block.match(pattern)?.[1] ?? "";
}

/**
 * Parses one `<dict>` of Cocos frame entries.
 *
 * Cocos stores the trim as a *centre offset* rather than a top-left origin, so
 * the packed rect's position inside the untrimmed sprite has to be derived:
 *
 *   sourceX = sourceW/2 + offsetX - trimmedW/2
 *   sourceY = sourceH/2 - offsetY - trimmedH/2
 *
 * (Y is negated because Cocos' offset axis points up.)
 */
function parseFrameDict(block: string, page: string | null): SpriteFrame[] {
  const frames: SpriteFrame[] = [];

  for (const match of block.matchAll(FRAME_ENTRY)) {
    const name = (match[1] ?? "").trim();
    const body = match[2] ?? "";

    const textureRect = parseRectTuple(readString(body, "textureRect"));
    if (!textureRect) continue;

    const spriteSize = parseSizeTuple(readString(body, "spriteSize"));
    const spriteSourceSize = parseSizeTuple(readString(body, "spriteSourceSize"));
    const spriteOffset = parsePointTuple(readString(body, "spriteOffset"));
    const rotated = /<key>textureRotated<\/key>\s*<true\/>/u.test(body);

    const trimmedWidth = spriteSize?.width ?? textureRect.width;
    const trimmedHeight = spriteSize?.height ?? textureRect.height;
    const sourceWidth = spriteSourceSize?.width ?? trimmedWidth;
    const sourceHeight = spriteSourceSize?.height ?? trimmedHeight;
    const offsetX = spriteOffset?.x ?? 0;
    const offsetY = spriteOffset?.y ?? 0;

    const sourceX = sourceWidth / 2 + offsetX - trimmedWidth / 2;
    const sourceY = sourceHeight / 2 - offsetY - trimmedHeight / 2;

    frames.push(
      normalizeFrame(name, {
        atlasPage: page,
        x: textureRect.x,
        y: textureRect.y,
        width: textureRect.width,
        height: textureRect.height,
        rotated,
        trimmed:
          sourceWidth !== trimmedWidth ||
          sourceHeight !== trimmedHeight ||
          sourceX !== 0 ||
          sourceY !== 0,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight,
        trimmedWidth,
        trimmedHeight,
      }),
    );
  }

  return frames;
}

const MULTIPACK_ENTRY =
  /<dict>\s*<key>image<\/key>\s*<string>([^<]+)<\/string>[\s\S]*?<key>frames<\/key>\s*<dict>([\s\S]*?)<\/dict>\s*<\/dict>/gmu;

export function parsePlistConfig(text: string): ParsedConfig {
  const pages = new Set<string>();
  const frames: SpriteFrame[] = [];

  if (/toolbuddy-cocos-multipack/u.test(text)) {
    for (const match of text.matchAll(MULTIPACK_ENTRY)) {
      const page = (match[1] ?? "").trim() || null;
      if (page) pages.add(page);
      frames.push(...parseFrameDict(match[2] ?? "", page));
    }
  } else {
    const page =
      text
        .match(/<key>textureFileName<\/key>\s*<string>([^<]+)<\/string>/u)?.[1]
        ?.trim() ?? null;
    // The frames dict ends either at the metadata key or at the plist close.
    const body =
      text.match(
        /<key>frames<\/key>\s*<dict>([\s\S]*?)<\/dict>\s*<key>metadata<\/key>/u,
      )?.[1] ??
      text.match(
        /<key>frames<\/key>\s*<dict>([\s\S]*?)<\/dict>\s*<\/dict>\s*<\/plist>/u,
      )?.[1] ??
      "";
    if (page) pages.add(page);
    frames.push(...parseFrameDict(body, page));
  }

  if (!frames.length) throw new Error("Unsupported PLIST atlas schema.");

  return {
    format: "plist",
    frames: dedupeFrameNames(frames),
    atlasPages: [...pages],
    warnings: [],
  };
}
