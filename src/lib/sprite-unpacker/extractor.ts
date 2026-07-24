import { canvasToBlob, createCanvas, loadImageSource } from "./canvas";
import type { LoadedImage } from "./canvas";
import { normalizeName, pageMatches, stripExtension } from "./frame";
import type {
  AtlasPage,
  ExtractedSprite,
  ExtractionResult,
  SpriteFrame,
} from "./types";

/**
 * Resolves which atlas page a frame belongs to.
 *
 * Falls back through: explicit basename match → filename-stem match → the only
 * page available. Configs routinely reference pages by a path that no longer
 * matches where the file now lives, so stem matching is the common case.
 */
function resolvePage(frame: SpriteFrame, pages: AtlasPage[]): AtlasPage | null {
  if (pages.length === 1 && !frame.atlasPage) return pages[0];
  if (!frame.atlasPage) return pages[0] ?? null;

  const target = normalizeName(frame.atlasPage);
  if (!target) return pages[0] ?? null;

  const exact = pages.find((page) => normalizeName(page.name) === target);
  if (exact) return exact;

  const stem = stripExtension(target);
  const byStem = pages.find(
    (page) => stripExtension(normalizeName(page.name) ?? "") === stem,
  );
  if (byStem) return byStem;

  return pages.find((page) => pageMatches(frame.atlasPage, page.name)) ?? null;
}

/**
 * Renders each frame onto its own transparent canvas at the sprite's original
 * (untrimmed) size and encodes it as PNG.
 *
 * Rotated frames are packed 90° clockwise, so they are drawn back with a −90°
 * rotation about the trimmed rect's bottom-left corner — that places the
 * restored pixels at `sourceX, sourceY` inside the output canvas.
 *
 * Decoded pages are cached across frames and disposed once at the end; loading
 * a multi-megabyte page per frame would dominate the runtime otherwise.
 */
export async function extractSprites(
  pages: AtlasPage[],
  frames: SpriteFrame[],
  onProgress?: (completed: number, total: number) => void,
): Promise<ExtractionResult> {
  const files: ExtractedSprite[] = [];
  const warnings: string[] = [];
  const decoded = new Map<string, LoadedImage>();

  try {
    for (const [index, frame] of frames.entries()) {
      const page = resolvePage(frame, pages);
      if (!page) {
        warnings.push(
          frame.atlasPage
            ? `Missing atlas page for frame ${frame.name}: ${frame.atlasPage}`
            : `Skipped frame ${frame.name} because no atlas page could be resolved.`,
        );
        continue;
      }

      let image = decoded.get(page.id);
      if (!image) {
        image = await loadImageSource(page.file);
        decoded.set(page.id, image);
      }

      if (
        frame.x + frame.width > image.width ||
        frame.y + frame.height > image.height
      ) {
        warnings.push(
          `Skipped frame ${frame.name} because it exceeds the bounds of ${page.name}.`,
        );
        continue;
      }

      const outWidth = Math.max(
        1,
        frame.sourceWidth || frame.trimmedWidth || frame.width,
      );
      const outHeight = Math.max(
        1,
        frame.sourceHeight || frame.trimmedHeight || frame.height,
      );
      const drawWidth = Math.max(1, frame.trimmedWidth || frame.width);
      const drawHeight = Math.max(1, frame.trimmedHeight || frame.height);

      const { canvas, context } = createCanvas(outWidth, outHeight);

      if (frame.rotated) {
        context.save();
        context.translate(frame.sourceX, frame.sourceY + drawHeight);
        context.rotate(-Math.PI / 2);
        context.drawImage(
          image.source,
          frame.x,
          frame.y,
          frame.width,
          frame.height,
          0,
          0,
          drawHeight,
          drawWidth,
        );
        context.restore();
      } else {
        context.drawImage(
          image.source,
          frame.x,
          frame.y,
          frame.width,
          frame.height,
          frame.sourceX,
          frame.sourceY,
          drawWidth,
          drawHeight,
        );
      }

      files.push({
        atlasPage: frame.atlasPage,
        blob: await canvasToBlob(canvas),
        filename: `${frame.name}.png`,
        frame,
      });

      onProgress?.(index + 1, frames.length);
    }
  } finally {
    for (const image of decoded.values()) image.dispose();
  }

  return { files, warnings };
}
