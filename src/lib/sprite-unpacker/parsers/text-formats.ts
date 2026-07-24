import { dedupeFrameNames, normalizeFrame, toNumber } from "../frame";
import type { ParsedConfig, SpriteFrame } from "../types";

const IMAGE_LINE = /^[^\s:][^\n]*\.(?:png|jpg|jpeg|webp|avif)\s*$/iu;

function indentOf(line: string): number {
  return line.match(/^\s*/u)?.[0].length ?? 0;
}

function unquote(value: string): string {
  const trimmed = value.trim();
  const quoted =
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"));
  return quoted ? trimmed.slice(1, -1) : trimmed;
}

/**
 * libGDX / Spine `.atlas` text format.
 *
 * A page header is a bare image filename; the region name follows, then
 * indented `key: value` properties. Both the legacy (`xy`/`size`) and the 4.x
 * (`bounds`/`offsets`) property sets are supported.
 */
export function parseAtlasConfig(text: string): ParsedConfig {
  const lines = text.replace(/\r\n?/gu, "\n").split("\n");
  const pages = new Set<string>();
  const frames: SpriteFrame[] = [];

  let currentPage: string | null = null;
  let pendingName: string | null = null;
  let properties: Record<string, string> = {};

  const flush = (): void => {
    if (!pendingName) return;

    const bounds = properties.bounds
      ? properties.bounds.split(",").map((v) => toNumber(v))
      : null;
    const xy = properties.xy ? properties.xy.split(",").map((v) => toNumber(v)) : null;
    const size = properties.size
      ? properties.size.split(",").map((v) => toNumber(v))
      : null;

    const x = bounds ? bounds[0] : (xy?.[0] ?? 0);
    const y = bounds ? bounds[1] : (xy?.[1] ?? 0);
    const width = bounds ? bounds[2] : (size?.[0] ?? 0);
    const height = bounds ? bounds[3] : (size?.[1] ?? 0);

    if (width && height) {
      const offsets = properties.offsets
        ? properties.offsets.split(",").map((v) => toNumber(v))
        : null;
      const offset = properties.offset
        ? properties.offset.split(",").map((v) => toNumber(v))
        : null;
      const orig = properties.orig
        ? properties.orig.split(",").map((v) => toNumber(v))
        : null;

      const offsetX = offsets ? offsets[0] : (offset?.[0] ?? 0);
      const offsetY = offsets ? offsets[1] : (offset?.[1] ?? 0);
      const originalWidth = offsets ? offsets[2] : (orig?.[0] ?? width);
      const originalHeight = offsets ? offsets[3] : (orig?.[1] ?? height);

      // `rotate` is either a boolean or a degree count; 90 means rotated.
      const rotateValue = (properties.rotate ?? "").trim().toLowerCase();
      const rotated = rotateValue === "true" || rotateValue === "90";

      frames.push(
        normalizeFrame(pendingName, {
          atlasPage: currentPage,
          x,
          y,
          width,
          height,
          rotated,
          trimmed:
            originalWidth !== width ||
            originalHeight !== height ||
            offsetX !== 0 ||
            offsetY !== 0,
          // libGDX offsets are measured from the bottom-left of the original.
          sourceX: offsetX,
          sourceY: Math.max(0, originalHeight - height - offsetY),
          sourceWidth: originalWidth,
          sourceHeight: originalHeight,
          trimmedWidth: width,
          trimmedHeight: height,
        }),
      );
    }

    pendingName = null;
    properties = {};
  };

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed) {
      flush();
      currentPage = null;
      continue;
    }

    if (indentOf(line) === 0 && !trimmed.includes(":")) {
      flush();
      if (!currentPage && IMAGE_LINE.test(trimmed)) {
        currentPage = trimmed;
        pages.add(trimmed);
      } else {
        pendingName = trimmed;
      }
      continue;
    }

    const separator = trimmed.indexOf(":");
    if (separator > 0) {
      const key = trimmed.slice(0, separator).trim().toLowerCase();
      properties[key] = trimmed.slice(separator + 1).trim();
    }
  }
  flush();

  if (!frames.length) throw new Error("Unsupported ATLAS schema.");

  return {
    format: "atlas",
    frames: dedupeFrameNames(frames),
    atlasPages: [...pages],
    warnings: [],
  };
}

/**
 * CSS sprite sheets — rules of the form
 * `.sprite--name { width: Npx; height: Npx; background-position: -Xpx -Ypx; }`
 */
export function parseCssConfig(text: string): ParsedConfig {
  const frames: SpriteFrame[] = [];
  const pages = new Set<string>();

  const backgroundImage = text.match(
    /background(?:-image)?\s*:\s*url\((['"]?)([^)'"]+)\1\)/iu,
  )?.[2];
  if (backgroundImage) pages.add(backgroundImage);

  for (const match of text.matchAll(
    /\.sprite--([A-Za-z0-9_-]+)\s*\{([^}]*)\}/gmu,
  )) {
    const name = match[1];
    const body = match[2] ?? "";

    const width = toNumber(body.match(/width\s*:\s*(-?\d+(?:\.\d+)?)px/iu)?.[1]);
    const height = toNumber(body.match(/height\s*:\s*(-?\d+(?:\.\d+)?)px/iu)?.[1]);
    if (!width || !height) continue;

    const position = body.match(
      /background-position\s*:\s*(-?\d+(?:\.\d+)?)px\s+(-?\d+(?:\.\d+)?)px/iu,
    );
    // Background positions are negative offsets into the sheet.
    const x = Math.abs(toNumber(position?.[1]));
    const y = Math.abs(toNumber(position?.[2]));

    frames.push(
      normalizeFrame(name, {
        atlasPage: backgroundImage ?? null,
        x,
        y,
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
      }),
    );
  }

  if (!frames.length) throw new Error("Unsupported CSS sprite schema.");

  return {
    format: "css",
    frames: dedupeFrameNames(frames),
    atlasPages: [...pages],
    warnings: [],
  };
}

/**
 * `.pac` and similar line-oriented formats: one frame per line, name followed
 * by at least four numbers (`x y w h`).
 */
export function parsePacConfig(text: string): ParsedConfig {
  const frames: SpriteFrame[] = [];
  const pages = new Set<string>();

  for (const rawLine of text.replace(/\r\n?/gu, "\n").split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith("//")) continue;

    if (IMAGE_LINE.test(line) && !/[,:\s]-?\d+[,:\s]-?\d+/u.test(line)) {
      pages.add(line);
      continue;
    }

    const numbers = line.match(/-?\d+(?:\.\d+)?/gu)?.map(Number.parseFloat) ?? [];
    if (numbers.length < 4) continue;

    const name =
      unquote(line.split(/[=,:\s]/u)[0] ?? "") || `sprite-${frames.length + 1}`;
    const [x, y, width, height] = numbers;
    if (!width || !height) continue;

    frames.push(
      normalizeFrame(name, {
        atlasPage: pages.size === 1 ? [...pages][0] : null,
        x,
        y,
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
      }),
    );
  }

  if (!frames.length) throw new Error("Unsupported PAC schema.");

  return {
    format: "pac",
    frames: dedupeFrameNames(frames),
    atlasPages: [...pages],
    warnings: [],
  };
}

/**
 * Unity `.meta` / YAML sprite sheets. Parsed with an indentation-aware scan
 * rather than a full YAML parser — only `sprites:` / `SpriteMetaData:` entries
 * with `name`, `rect`, `pivot` and `alignment` are relevant.
 */
export function parseYamlConfig(text: string): ParsedConfig {
  const lines = text.replace(/\r\n?/gu, "\n").split("\n");
  const frames: SpriteFrame[] = [];
  const pages = new Set<string>();

  let entry: Record<string, string> | null = null;
  let entryIndent = 0;

  const flush = (): void => {
    if (!entry) return;
    const name = unquote(entry.name ?? "");
    const width = toNumber(entry["rect.width"] ?? entry.width);
    const height = toNumber(entry["rect.height"] ?? entry.height);

    if (name && width && height) {
      const pivotX = entry["pivot.x"] !== undefined ? toNumber(entry["pivot.x"], 0.5) : undefined;
      const pivotY = entry["pivot.y"] !== undefined ? toNumber(entry["pivot.y"], 0.5) : undefined;
      const alignment = toNumber(entry.alignment);
      const pivot =
        pivotX !== undefined && pivotY !== undefined
          ? { x: pivotX, y: pivotY }
          : alignmentPivot(alignment);

      frames.push(
        normalizeFrame(name, {
          atlasPage: null,
          x: toNumber(entry["rect.x"] ?? entry.x),
          y: toNumber(entry["rect.y"] ?? entry.y),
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
          pivotX: pivot.x,
          pivotY: pivot.y,
        }),
      );
    }
    entry = null;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("%")) continue;

    const indent = indentOf(line);

    if (trimmed.startsWith("- ")) {
      flush();
      entry = {};
      entryIndent = indent;
      const inline = trimmed.slice(2).trim();
      const separator = inline.indexOf(":");
      if (separator > 0) {
        entry[inline.slice(0, separator).trim()] = inline.slice(separator + 1).trim();
      }
      continue;
    }

    if (entry && indent <= entryIndent && !trimmed.startsWith("-")) {
      flush();
    }

    const separator = trimmed.indexOf(":");
    if (separator <= 0) continue;
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim();

    if (!entry) {
      // A page reference can appear at document level.
      if (IMAGE_LINE.test(value)) pages.add(unquote(value));
      continue;
    }

    if (key === "rect" || key === "pivot") {
      // Unity writes these inline: `rect: {x: 0, y: 0, width: 32, height: 32}`
      for (const pair of value.matchAll(/([A-Za-z]+)\s*:\s*(-?\d+(?:\.\d+)?)/gu)) {
        entry[`${key}.${pair[1]}`] = pair[2] ?? "";
      }
      continue;
    }
    entry[key] = value;
  }
  flush();

  if (!frames.length) throw new Error("Unsupported YAML atlas schema.");

  return {
    format: "yaml",
    frames: dedupeFrameNames(frames),
    atlasPages: [...pages],
    warnings: [],
  };
}

function alignmentPivot(alignment: number): { x: number; y: number } {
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
    default:
      return { x: 0.5, y: 0.5 };
  }
}
