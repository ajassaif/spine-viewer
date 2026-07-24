import JSZip from "jszip";

import { downloadBlob } from "./canvas";
import type { AtlasPage, ExtractedSprite, SpriteFrame, UnpackMode } from "./types";

export interface ManifestOptions {
  mode: UnpackMode;
  pages: AtlasPage[];
  frames: SpriteFrame[];
  warnings: string[];
}

/**
 * `frames.json` — the re-import manifest. Every geometry field is included so
 * the extraction can be reversed or audited without the original config.
 */
export function buildManifest(options: ManifestOptions): string {
  return JSON.stringify(
    {
      mode: options.mode,
      atlasPages: options.pages.map((page) => ({
        name: page.name,
        width: page.width,
        height: page.height,
      })),
      warnings: options.warnings,
      frames: options.frames.map((frame) => ({
        name: frame.name,
        atlasPage: frame.atlasPage,
        x: frame.x,
        y: frame.y,
        width: frame.width,
        height: frame.height,
        rotated: frame.rotated,
        sourceX: frame.sourceX,
        sourceY: frame.sourceY,
        sourceWidth: frame.sourceWidth,
        sourceHeight: frame.sourceHeight,
        originalWidth: frame.originalWidth,
        originalHeight: frame.originalHeight,
        trimX: frame.trimX,
        trimY: frame.trimY,
        trimWidth: frame.trimWidth,
        trimHeight: frame.trimHeight,
        pivotX: frame.pivotX,
        pivotY: frame.pivotY,
        offsetX: frame.offsetX,
        offsetY: frame.offsetY,
      })),
    },
    null,
    2,
  );
}

/** Packs the extracted PNGs plus the manifest into a single ZIP. */
export async function exportZip(
  sprites: ExtractedSprite[],
  manifest: ManifestOptions,
  filename: string,
  onProgress?: (percent: number) => void,
): Promise<void> {
  const zip = new JSZip();
  for (const sprite of sprites) zip.file(sprite.filename, sprite.blob);
  zip.file("frames.json", buildManifest(manifest));

  const blob = await zip.generateAsync(
    { type: "blob", compression: "DEFLATE" },
    (metadata) => onProgress?.(metadata.percent),
  );
  downloadBlob(blob, filename);
}

/** Downloads each sprite individually, for users who don't want a ZIP. */
export function exportIndividualFiles(
  sprites: ExtractedSprite[],
  onProgress?: (percent: number) => void,
): void {
  sprites.forEach((sprite, index) => {
    downloadBlob(sprite.blob, sprite.filename);
    onProgress?.(((index + 1) / Math.max(1, sprites.length)) * 100);
  });
}
