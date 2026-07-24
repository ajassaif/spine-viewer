import type { FrameInput, SpriteFrame } from "./types";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Coerces loose config values (strings, missing keys) into finite numbers. */
export function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number.parseFloat(value.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

/** Config booleans arrive as `true`, `"true"`, `"1"`, `"yes"`, or `1`. */
export function toBoolean(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    return normalized === "true" || normalized === "1" || normalized === "yes";
  }
  return typeof value === "number" && value !== 0;
}

function toPixel(value: number): number {
  return Math.max(0, Math.round(value));
}

export function stripExtension(name: string): string {
  return name.replace(/\.[^.]+$/u, "");
}

/** Lowercased basename, used to match frames to atlas pages. */
export function normalizeName(value: string | null): string | null {
  if (!value) return null;
  return (
    (value.replaceAll("\\", "/").split("/").filter(Boolean).pop() ?? value)
      .trim()
      .toLowerCase()
  );
}

/** True when two page references point at the same file. */
export function pageMatches(a: string | null, b: string | null): boolean {
  const left = normalizeName(a);
  const right = normalizeName(b);
  if (!left || !right) return false;
  return left === right || stripExtension(left) === stripExtension(right);
}

/** Appends `-2`, `-3`, … to repeated frame names so filenames stay unique. */
export function dedupeFrameNames(frames: SpriteFrame[]): SpriteFrame[] {
  const seen = new Map<string, number>();
  return frames.map((frame) => {
    const count = seen.get(frame.name) ?? 0;
    seen.set(frame.name, count + 1);
    return count === 0 ? frame : { ...frame, name: `${frame.name}-${count + 1}` };
  });
}

/**
 * The single normalization point for every parser.
 *
 * Geometry is rounded to whole pixels, missing trim/source dimensions fall back
 * through `trimmed → packed`, and `trimmed` is inferred whenever the packed
 * rect does not fill the source rect — some exporters omit the flag.
 */
export function normalizeFrame(name: string, input: FrameInput): SpriteFrame {
  const width = toPixel(input.width);
  const height = toPixel(input.height);
  const trimmedWidth = toPixel(input.trimmedWidth ?? width);
  const trimmedHeight = toPixel(input.trimmedHeight ?? height);
  const sourceWidth = toPixel(input.sourceWidth ?? trimmedWidth);
  const sourceHeight = toPixel(input.sourceHeight ?? trimmedHeight);
  const sourceX = toPixel(input.sourceX ?? 0);
  const sourceY = toPixel(input.sourceY ?? 0);

  const cleanName =
    name
      .trim()
      .replaceAll("\\", "/")
      .replace(/^\/+/, "")
      .replace(/\s+/g, "-") || "sprite";

  return {
    name: cleanName,
    atlasPage: input.atlasPage ?? null,
    x: toPixel(input.x),
    y: toPixel(input.y),
    width,
    height,
    rotated: !!input.rotated,
    trimmed:
      !!input.trimmed ||
      sourceX !== 0 ||
      sourceY !== 0 ||
      sourceWidth !== trimmedWidth ||
      sourceHeight !== trimmedHeight,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    trimmedWidth,
    trimmedHeight,
    originalWidth: toPixel(input.originalWidth ?? sourceWidth),
    originalHeight: toPixel(input.originalHeight ?? sourceHeight),
    trimX: toPixel(input.trimX ?? sourceX),
    trimY: toPixel(input.trimY ?? sourceY),
    trimWidth: toPixel(input.trimWidth ?? trimmedWidth),
    trimHeight: toPixel(input.trimHeight ?? trimmedHeight),
    pivotX:
      typeof input.pivotX === "number" && Number.isFinite(input.pivotX)
        ? input.pivotX
        : 0.5,
    pivotY:
      typeof input.pivotY === "number" && Number.isFinite(input.pivotY)
        ? input.pivotY
        : 0.5,
    offsetX: toPixel(input.offsetX ?? sourceX),
    offsetY: toPixel(input.offsetY ?? sourceY),
  };
}

/* --- numeric-tuple helpers, used by the plist/pac/css/atlas parsers --- */

const NUMBERS = /-?\d+(?:\.\d+)?/gu;

export function parseRectTuple(
  text: string,
): { x: number; y: number; width: number; height: number } | null {
  const n = text.match(NUMBERS)?.map(Number.parseFloat) ?? [];
  if (n.length < 4) return null;
  return { x: n[0] ?? 0, y: n[1] ?? 0, width: n[2] ?? 0, height: n[3] ?? 0 };
}

export function parseSizeTuple(
  text: string,
): { width: number; height: number } | null {
  const n = text.match(NUMBERS)?.map(Number.parseFloat) ?? [];
  if (n.length < 2) return null;
  return { width: n[0] ?? 0, height: n[1] ?? 0 };
}

export function parsePointTuple(
  text: string,
): { x: number; y: number } | null {
  const n = text.match(NUMBERS)?.map(Number.parseFloat) ?? [];
  if (n.length < 2) return null;
  return { x: n[0] ?? 0, y: n[1] ?? 0 };
}

/** Unity's SpriteAlignment enum → normalized pivot. */
export function pivotFromAlignment(alignment: number): { x: number; y: number } {
  switch (alignment) {
    case 1:
      return { x: 0, y: 1 };
    case 2:
      return { x: 0.5, y: 1 };
    case 3:
      return { x: 1, y: 1 };
    case 4:
      return { x: 0, y: 0.5 };
    case 5:
      return { x: 1, y: 0.5 };
    case 6:
      return { x: 0, y: 0 };
    case 7:
      return { x: 0.5, y: 0 };
    case 8:
      return { x: 1, y: 0 };
    case 0:
    default:
      return { x: 0.5, y: 0.5 };
  }
}
