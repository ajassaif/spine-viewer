import { createCanvas, loadImageSource } from "./canvas";
import { normalizeFrame } from "./frame";
import type { AutoDetectResult, SpriteFrame } from "./types";

export interface AutoDetectOptions {
  /** Alpha value at or above which a pixel counts as opaque. */
  alphaThreshold?: number;
  /** Components smaller than this are treated as noise and dropped. */
  minPixels?: number;
}

/**
 * Finds sprite islands by flood-filling opaque regions of the alpha channel.
 *
 * Uses 8-connectivity so diagonally-touching pixels stay in one component —
 * anti-aliased sprite edges frequently connect only diagonally, and
 * 4-connectivity would split them into fragments.
 */
export function detectSpriteIslands(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  { alphaThreshold = 1, minPixels = 4 }: AutoDetectOptions = {},
): AutoDetectResult {
  const visited = new Uint8Array(width * height);
  const frames: SpriteFrame[] = [];
  const warnings: string[] = [];
  const neighbourOffsets = [-1, 0, 1];
  let opaquePixels = 0;

  const alphaAt = (x: number, y: number): number => data[(y * width + x) * 4 + 3] ?? 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      if (visited[index] || alphaAt(x, y) < alphaThreshold) continue;

      // Breadth-first flood fill from this seed pixel.
      const queue: Array<[number, number]> = [[x, y]];
      visited[index] = 1;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let pixelCount = 0;

      while (queue.length) {
        const current = queue.shift();
        if (!current) continue;
        const [cx, cy] = current;

        pixelCount += 1;
        opaquePixels += 1;
        minX = Math.min(minX, cx);
        maxX = Math.max(maxX, cx);
        minY = Math.min(minY, cy);
        maxY = Math.max(maxY, cy);

        for (const dy of neighbourOffsets) {
          for (const dx of neighbourOffsets) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            const neighbourIndex = ny * width + nx;
            if (visited[neighbourIndex] || alphaAt(nx, ny) < alphaThreshold) continue;
            visited[neighbourIndex] = 1;
            queue.push([nx, ny]);
          }
        }
      }

      if (pixelCount < minPixels) continue;

      const boxWidth = maxX - minX + 1;
      const boxHeight = maxY - minY + 1;
      frames.push(
        normalizeFrame(`auto-${String(frames.length + 1).padStart(3, "0")}`, {
          atlasPage: null,
          x: minX,
          y: minY,
          width: boxWidth,
          height: boxHeight,
          rotated: false,
          trimmed: false,
          sourceX: 0,
          sourceY: 0,
          sourceWidth: boxWidth,
          sourceHeight: boxHeight,
          trimmedWidth: boxWidth,
          trimmedHeight: boxHeight,
        }),
      );
    }
  }

  // Reading order, so frame numbering matches how a person scans the sheet.
  frames.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));

  // A sheet that is mostly opaque probably has touching sprites, which means
  // the components found are unlikely to be individual frames.
  const fillRatio = width * height ? opaquePixels / (width * height) : 0;
  let confidence: AutoDetectResult["confidence"] = "low";
  if (frames.length >= 2 && fillRatio <= 0.8) {
    confidence = "high";
  } else if (frames.length === 1 && fillRatio < 0.55) {
    confidence = "medium";
  }

  if (!frames.length) {
    warnings.push("No isolated sprite regions were detected. Try grid slicing.");
  } else if (confidence === "low") {
    warnings.push(
      "Auto detect confidence is low. Review the boxes and switch to grid slicing if needed.",
    );
  }

  return { confidence, frames, warnings };
}

/** Loads an atlas page and runs island detection over its pixels. */
export async function autoDetectFrames(
  file: File | Blob,
  options?: AutoDetectOptions,
): Promise<AutoDetectResult> {
  const image = await loadImageSource(file);
  try {
    const { context } = createCanvas(image.width, image.height);
    context.drawImage(image.source, 0, 0);
    const { data } = context.getImageData(0, 0, image.width, image.height);
    return detectSpriteIslands(data, image.width, image.height, options);
  } finally {
    image.dispose();
  }
}
