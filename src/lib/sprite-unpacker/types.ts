/**
 * Sprite Sheet Unpacker types.
 *
 * This module is deliberately self-contained — it shares no code with
 * `src/lib/spine/`. The two engines only meet at the workspace router.
 */

export type UnpackMode = "config" | "auto" | "manual" | "grid";

export type ConfigFormat =
  | "json"
  | "plist"
  | "pac"
  | "css"
  | "xml"
  | "atlas"
  | "yaml";

export const CONFIG_EXTENSIONS = [
  "json",
  "plist",
  "pac",
  "css",
  "xml",
  "atlas",
  "yaml",
  "yml",
  "meta",
] as const;

export const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "webp", "avif"] as const;

/** Cell sizes offered as one-click presets in grid mode. */
export const GRID_PRESETS = [8, 16, 24, 32, 48, 64, 96, 128, 256, 512] as const;

/**
 * The single normalized frame shape every parser produces.
 *
 * `x/y/width/height` locate the packed pixels on the atlas page.
 * `source*` describe the original untrimmed sprite the frame belongs in, and
 * `sourceX/sourceY` are where the packed pixels sit inside it.
 */
export interface SpriteFrame {
  name: string;
  atlasPage: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  rotated: boolean;
  trimmed: boolean;
  sourceX: number;
  sourceY: number;
  sourceWidth: number;
  sourceHeight: number;
  trimmedWidth: number;
  trimmedHeight: number;
  originalWidth: number;
  originalHeight: number;
  trimX: number;
  trimY: number;
  trimWidth: number;
  trimHeight: number;
  pivotX: number;
  pivotY: number;
  offsetX: number;
  offsetY: number;
}

/** Fields a parser may supply; the normalizer fills in the rest. */
export interface FrameInput {
  atlasPage?: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  rotated?: boolean;
  trimmed?: boolean;
  sourceX?: number;
  sourceY?: number;
  sourceWidth?: number;
  sourceHeight?: number;
  trimmedWidth?: number;
  trimmedHeight?: number;
  originalWidth?: number;
  originalHeight?: number;
  trimX?: number;
  trimY?: number;
  trimWidth?: number;
  trimHeight?: number;
  pivotX?: number;
  pivotY?: number;
  offsetX?: number;
  offsetY?: number;
}

export interface ParsedConfig {
  format: ConfigFormat;
  frames: SpriteFrame[];
  atlasPages: string[];
  warnings: string[];
}

/** An atlas page image loaded into memory, with an object URL for preview. */
export interface AtlasPage {
  id: string;
  file: File;
  name: string;
  width: number;
  height: number;
  previewUrl: string;
}

export interface AutoDetectResult {
  confidence: "high" | "medium" | "low";
  frames: SpriteFrame[];
  warnings: string[];
}

export interface GridOptions {
  atlasWidth: number;
  atlasHeight: number;
  cellWidth: number;
  cellHeight: number;
  offsetX?: number;
  offsetY?: number;
  gapX?: number;
  gapY?: number;
}

export interface ExtractedSprite {
  atlasPage: string | null;
  blob: Blob;
  filename: string;
  frame: SpriteFrame;
}

export interface ExtractionResult {
  files: ExtractedSprite[];
  warnings: string[];
}
