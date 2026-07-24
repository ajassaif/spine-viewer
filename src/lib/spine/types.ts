/** Spine minor-version series we ship a runtime for. */
export type RuntimeSeries = "3.6" | "3.7" | "3.8" | "4.0" | "4.1" | "4.2" | "4.3";

export type RuntimeKind = "widget" | "player";

export interface RuntimeDescriptor {
  kind: RuntimeKind;
  scriptPath: string;
  stylePath?: string;
}

export interface SkeletonBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Parsed straight out of the skeleton JSON, before any runtime is involved. */
export interface SkeletonMetadata {
  versionLabel: string;
  animationNames: string[];
  skinNames: string[];
  skeletonBounds: SkeletonBounds | null;
}

export interface SlotAttachment {
  slotName: string;
  attachmentName: string;
}

/** Everything the renderer needs, fully resolved from local files. */
export interface SpineSession {
  skeletonFileName: string;
  atlasFileName: string;
  skeletonText: string;
  atlasText: string;
  /** alias -> data URI (4.x) or blob URL (3.x) */
  rawDataURIs: Record<string, string>;
  atlasPageNames: string[];
  atlasPageDataUris: string[];
  premultipliedAlpha: boolean;
  totalBytes: number;
  fileCount: number;
  versionLabel: string;
  runtimeSeries: RuntimeSeries;
  fallbackAnimations: string[];
  fallbackSkins: string[];
  fallbackSlotAttachments: SlotAttachment[];
  skeletonBounds: SkeletonBounds | null;
}

export type DebugFlagKey =
  | "bones"
  | "regions"
  | "meshes"
  | "bounds"
  | "paths"
  | "clipping"
  | "points"
  | "hulls";

export type DebugFlags = Record<DebugFlagKey, boolean>;

export interface ViewerConfig {
  loop: boolean;
  debug: DebugFlags;
  viewportScale: number;
  premultipliedAlpha: boolean;
  gridEnabled: boolean;
  backgroundColor: string;
  panX: number;
  panY: number;
}

/** Imperative handle returned by the renderer bootstrap. */
export interface SpineInstance {
  speed: number;
  paused: boolean;
  skeleton: SpineSkeletonLike;
  animationState: AnimationStateLike;
  config: ViewerConfig;
  setAnimation(name: string, loop?: boolean): void;
  setViewportScale(value: number): void;
  setPremultipliedAlpha(value: boolean): void;
  setGridEnabled(value: boolean): void;
  setBackgroundColor(value: string): void;
  setPanOffset(x: number, y: number): void;
  getPanOffset(): { x: number; y: number };
  getCanvas(): HTMLCanvasElement;
  play(): void;
  pause(): void;
  dispose(): void;
}

export interface TimelineClip {
  id: string;
  animationName: string;
  duration: number;
}

export type ExportMode = "single_animation" | "timeline_sequence";
export type ExportFormat = "gif" | "video";

/* ------------------------------------------------------------------ */
/* Structural types for the untyped `window.spine` runtime surface.    */
/* These differ across 3.6 → 4.3, so everything optional is genuinely  */
/* optional and guarded at the call site.                              */
/* ------------------------------------------------------------------ */

export interface SpineSkeletonLike {
  data?: { animations?: Array<{ name?: string; duration?: number }> };
  bones?: Array<{ worldX?: number; worldY?: number }>;
  slots?: Array<{ attachment?: unknown; pose?: { attachment?: unknown } }>;
  getBounds?: (...args: unknown[]) => void;
  setAttachment?: (slotName: string, attachmentName: string) => void;
  setSkinByName?: (name: string) => void;
  setSlotsToSetupPose?: () => void;
  updateWorldTransform: (...args: unknown[]) => void;
  [key: string]: unknown;
}

export interface AnimationStateLike {
  update(delta: number): void;
  apply(skeleton: SpineSkeletonLike): void;
  setAnimation?: (track: number, name: string, loop: boolean) => unknown;
  setAnimationWith?: (track: number, animation: unknown, loop: boolean) => unknown;
  getCurrent?: (track: number) => TrackEntryLike | null;
  tracks?: Array<TrackEntryLike | null>;
  [key: string]: unknown;
}

export interface TrackEntryLike {
  mixDuration?: number;
  trackTime?: number;
  getAnimationTime?: () => number;
  setMixDuration?: (...args: number[]) => void;
  [key: string]: unknown;
}

/** The `window.spine` global installed by the vendored runtime. */
export interface SpineApi {
  [key: string]: unknown;
  webgl?: Record<string, unknown>;
  Physics?: { update?: unknown };
}
