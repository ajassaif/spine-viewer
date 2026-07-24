import { normalizeFrame } from "./frame";
import type { GridOptions, SpriteFrame } from "./types";

/**
 * Slices an atlas into a uniform grid.
 *
 * Cells that would overhang the right or bottom edge are skipped rather than
 * clipped, so a sheet whose dimensions are not an exact multiple of the cell
 * size yields only whole frames.
 *
 * The index is `1000 * row + column + 1`, which keeps the zero-padded names
 * sorting correctly per row.
 */
export function sliceGrid(options: GridOptions): SpriteFrame[] {
  const {
    atlasWidth,
    atlasHeight,
    cellWidth,
    cellHeight,
    offsetX = 0,
    offsetY = 0,
    gapX = 0,
    gapY = 0,
  } = options;

  if (cellWidth <= 0 || cellHeight <= 0) return [];

  const frames: SpriteFrame[] = [];
  let row = 0;

  for (
    let y = Math.max(0, offsetY);
    y + cellHeight <= atlasHeight;
    y += cellHeight + Math.max(0, gapY)
  ) {
    let column = 0;
    for (
      let x = Math.max(0, offsetX);
      x + cellWidth <= atlasWidth;
      x += cellWidth + Math.max(0, gapX)
    ) {
      const index = 1000 * row + column + 1;
      frames.push(
        normalizeFrame(`grid-${String(index).padStart(3, "0")}`, {
          atlasPage: null,
          x,
          y,
          width: cellWidth,
          height: cellHeight,
          rotated: false,
          trimmed: false,
          sourceX: 0,
          sourceY: 0,
          sourceWidth: cellWidth,
          sourceHeight: cellHeight,
          trimmedWidth: cellWidth,
          trimmedHeight: cellHeight,
        }),
      );
      column += 1;
    }
    row += 1;
  }

  return frames;
}
