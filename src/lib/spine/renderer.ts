import {
  applyWorldTransform,
  setAnimationCompat,
} from "./compat";
import type {
  DebugFlags,
  SkeletonBounds,
  SpineApi,
  SpineInstance,
  SpineSession,
  SpineSkeletonLike,
  ViewerConfig,
} from "./types";

export const DEFAULT_DEBUG_FLAGS: DebugFlags = {
  bones: false,
  regions: false,
  meshes: false,
  bounds: false,
  paths: false,
  clipping: false,
  points: false,
  hulls: false,
};

export const DEFAULT_BACKGROUND = "#333333";

/** Fraction of the skeleton bounds added as breathing room on each axis. */
const VIEWPORT_PADDING = 0.22;
/** Guard against a stalled tab producing an enormous animation step. */
const MAX_FRAME_DELTA = 0.064;
const ASSET_LOAD_TIMEOUT_MS = 12_000;
const MIN_SCALE = 0.25;
const MAX_SCALE = 2;

export function normalizeHexColor(
  value: string | undefined,
  fallback = DEFAULT_BACKGROUND,
): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)
    ? trimmed.toLowerCase()
    : fallback;
}

export function clampScale(value: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, value));
}

export interface BootstrapOptions {
  root: HTMLElement;
  session: SpineSession;
  spineApi: SpineApi;
  viewportScale: number;
  premultipliedAlpha: boolean;
  gridEnabled: boolean;
  backgroundColor: string;
  panX: number;
  panY: number;
}

/**
 * Resolves the region the camera should frame.
 *
 * Preference order — runtime-computed bounds (most accurate, accounts for
 * attachments and clipping), then the setup-pose bounds declared in the JSON,
 * then an AABB over bone world positions, then a fixed fallback box.
 */
function computeViewport(
  session: SpineSession,
  skeleton: SpineSkeletonLike,
  spineApi: SpineApi,
  sceneRenderer: unknown,
): SkeletonBounds {
  const Vector2 = spineApi.Vector2 as
    | (new (x: number, y: number) => { x: number; y: number })
    | undefined;

  let runtimeBounds: SkeletonBounds | null = null;

  if (Vector2 && typeof skeleton.getBounds === "function") {
    const offset = new Vector2(0, 0);
    const size = new Vector2(0, 0);
    const temp: number[] = [];
    try {
      const clipper = (
        sceneRenderer as {
          skeletonRenderer?: { getSkeletonClipping?: () => unknown };
        }
      )?.skeletonRenderer?.getSkeletonClipping?.();
      skeleton.getBounds(offset, size, temp, clipper);
    } catch {
      try {
        skeleton.getBounds(offset, size, temp);
      } catch {
        // Fall through to the JSON/bone fallbacks.
      }
    }
    if (
      Number.isFinite(size.x) &&
      Number.isFinite(size.y) &&
      size.x > 0 &&
      size.y > 0
    ) {
      runtimeBounds = {
        x: Number.isFinite(offset.x) ? offset.x : 0,
        y: Number.isFinite(offset.y) ? offset.y : 0,
        width: size.x,
        height: size.y,
      };
    }
  }

  let boneBounds: SkeletonBounds | null = null;
  if (!runtimeBounds && Array.isArray(skeleton.bones) && skeleton.bones.length) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const bone of skeleton.bones) {
      const { worldX, worldY } = bone ?? {};
      if (typeof worldX === "number" && Number.isFinite(worldX)) {
        minX = Math.min(minX, worldX);
        maxX = Math.max(maxX, worldX);
      }
      if (typeof worldY === "number" && Number.isFinite(worldY)) {
        minY = Math.min(minY, worldY);
        maxY = Math.max(maxY, worldY);
      }
    }
    const width = maxX - minX;
    const height = maxY - minY;
    if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
      boneBounds = { x: minX, y: minY, width, height };
    }
  }

  const base =
    runtimeBounds ??
    session.skeletonBounds ??
    boneBounds ?? { x: -160, y: -160, width: 320, height: 320 };

  const width = Math.max(1, base.width);
  const height = Math.max(1, base.height);
  const padX = width * VIEWPORT_PADDING;
  const padY = height * VIEWPORT_PADDING;

  return {
    x: base.x - padX,
    y: base.y - padY,
    width: width + padX * 2,
    height: height + padY * 2,
  };
}

/**
 * Builds the live viewer: a 2D grid canvas beneath a WebGL skeleton canvas,
 * driven by a rAF loop. Returns an imperative handle for the UI to poke.
 *
 * `preserveDrawingBuffer` is required — without it the WebGL canvas reads back
 * blank during GIF/video capture.
 */
export async function bootstrapSpineRenderer(
  options: BootstrapOptions,
): Promise<SpineInstance> {
  const {
    root,
    session,
    spineApi,
    viewportScale,
    premultipliedAlpha,
    gridEnabled,
    backgroundColor,
    panX,
    panY,
  } = options;

  const webglNamespace = (spineApi.webgl ?? spineApi) as Record<string, unknown>;

  const AssetManagerCtor = (webglNamespace.AssetManager ??
    spineApi.AssetManager) as
    | (new (context: unknown) => AssetManagerLike)
    | undefined;
  const ManagedContextCtor = (webglNamespace.ManagedWebGLRenderingContext ??
    spineApi.ManagedWebGLRenderingContext) as
    | (new (canvas: HTMLCanvasElement, attrs: WebGLContextAttributes) => ManagedContextLike)
    | undefined;
  const SceneRendererCtor = (webglNamespace.SceneRenderer ??
    spineApi.SceneRenderer) as
    | (new (canvas: HTMLCanvasElement, context: unknown, twoColorTint: boolean) => SceneRendererLike)
    | undefined;
  const resizeModeExpand =
    (webglNamespace.ResizeMode as { Expand?: number } | undefined)?.Expand ??
    (spineApi.ResizeMode as { Expand?: number } | undefined)?.Expand ??
    1;

  if (
    !AssetManagerCtor ||
    !ManagedContextCtor ||
    !SceneRendererCtor ||
    !spineApi.SkeletonJson ||
    !spineApi.AtlasAttachmentLoader ||
    !spineApi.Skeleton ||
    !spineApi.AnimationStateData ||
    !spineApi.AnimationState
  ) {
    throw new Error(
      "Spine runtime classes unavailable — the vendored runtime failed to initialise.",
    );
  }

  // `stage` names the step that failed so errors point at a real phase.
  let stage = "runtime-setup";

  try {
    stage = "canvas";
    root.style.background = normalizeHexColor(backgroundColor);
    root.style.position = "relative";

    const gridCanvas = document.createElement("canvas");
    gridCanvas.className = "pointer-events-none absolute inset-0 h-full w-full";
    gridCanvas.style.width = "100%";
    gridCanvas.style.height = "100%";
    gridCanvas.style.zIndex = "0";
    root.appendChild(gridCanvas);
    const gridContext = gridCanvas.getContext("2d");

    const glCanvas = document.createElement("canvas");
    glCanvas.className = "absolute inset-0 h-full w-full";
    glCanvas.style.width = "100%";
    glCanvas.style.height = "100%";
    glCanvas.style.display = "block";
    glCanvas.style.background = "transparent";
    glCanvas.style.zIndex = "1";
    root.appendChild(glCanvas);

    stage = "context";
    const managedContext = new ManagedContextCtor(glCanvas, {
      alpha: true,
      preserveDrawingBuffer: true,
    });
    const sceneRenderer = new SceneRendererCtor(glCanvas, managedContext, true);
    const assetManager = new AssetManagerCtor(managedContext);

    stage = "asset-load";
    for (const [alias, payload] of Object.entries(session.rawDataURIs)) {
      assetManager.setRawDataURI?.(alias, payload);
    }
    assetManager.loadText(session.skeletonFileName);
    assetManager.loadTextureAtlas(session.atlasFileName);

    const deadline = performance.now() + ASSET_LOAD_TIMEOUT_MS;
    while (!assetManager.isLoadingComplete()) {
      if (performance.now() > deadline) {
        throw new Error("Runtime initialization timed out while loading assets.");
      }
      await new Promise<void>((resolve) =>
        window.requestAnimationFrame(() => resolve()),
      );
    }
    if (assetManager.hasErrors()) {
      throw new Error(
        `Assets could not be loaded.\n${JSON.stringify(assetManager.getErrors?.() ?? {})}`,
      );
    }

    stage = "skeleton-data";
    const atlas = assetManager.get(session.atlasFileName);
    const rawSkeleton = assetManager.get(session.skeletonFileName);

    const SkeletonJson = spineApi.SkeletonJson as new (loader: unknown) => {
      readSkeletonData(text: string): unknown;
    };
    const AtlasAttachmentLoader = spineApi.AtlasAttachmentLoader as new (
      atlas: unknown,
    ) => unknown;
    const SkeletonCtor = spineApi.Skeleton as new (data: unknown) => SpineSkeletonLike;
    const AnimationStateDataCtor = spineApi.AnimationStateData as new (
      data: unknown,
    ) => { defaultMix: number };
    const AnimationStateCtor = spineApi.AnimationState as new (
      data: unknown,
    ) => SpineInstance["animationState"];

    const skeletonData = new SkeletonJson(
      new AtlasAttachmentLoader(atlas),
    ).readSkeletonData(
      typeof rawSkeleton === "string" ? rawSkeleton : `${rawSkeleton ?? ""}`,
    );

    const skeleton = new SkeletonCtor(skeletonData);
    const stateData = new AnimationStateDataCtor(skeletonData);
    stateData.defaultMix = 0.25;
    const animationState = new AnimationStateCtor(stateData);

    applyWorldTransform(skeleton, spineApi);

    stage = "viewport";
    const viewport = computeViewport(session, skeleton, spineApi, sceneRenderer);
    const gl = managedContext.gl;

    let frameHandle = 0;
    let disposed = false;
    let lastTimestamp = performance.now();
    let fallbackApplied = false;

    const config: ViewerConfig = {
      loop: true,
      debug: { ...DEFAULT_DEBUG_FLAGS },
      viewportScale,
      premultipliedAlpha,
      gridEnabled,
      backgroundColor: normalizeHexColor(backgroundColor),
      panX,
      panY,
    };

    /**
     * Some exports resolve to an entirely empty pose under a runtime that
     * doesn't auto-apply the default skin. If nothing at all is attached after
     * the first update, force the setup-pose attachments once.
     */
    const applyFallbackAttachments = (): void => {
      if (fallbackApplied || session.fallbackSlotAttachments.length === 0) return;

      const attachedCount = Array.isArray(skeleton.slots)
        ? skeleton.slots.reduce((count, slot) => {
            if (!slot || typeof slot !== "object") return count;
            if (slot.attachment) return count + 1;
            if (slot.pose?.attachment) return count + 1;
            return count;
          }, 0)
        : 0;
      if (attachedCount > 0) return;

      if (typeof skeleton.setAttachment === "function") {
        for (const { slotName, attachmentName } of session.fallbackSlotAttachments) {
          try {
            skeleton.setAttachment(slotName, attachmentName);
          } catch {
            // Slot may not exist in this skin; skip it.
          }
        }
        applyWorldTransform(skeleton, spineApi);
        fallbackApplied = true;
      }
    };

    const drawGrid = (scale: number): void => {
      if (!gridContext) return;
      if (
        gridCanvas.width !== glCanvas.width ||
        gridCanvas.height !== glCanvas.height
      ) {
        gridCanvas.width = glCanvas.width;
        gridCanvas.height = glCanvas.height;
      }
      gridContext.clearRect(0, 0, gridCanvas.width, gridCanvas.height);
      if (!config.gridEnabled) return;

      const cell = Math.max(14, 48 * scale);
      const offsetX = ((config.panX ?? 0) * cell) / 48 % cell;
      const offsetY = ((config.panY ?? 0) * cell) / 48 % cell;

      gridContext.save();
      gridContext.strokeStyle = "rgba(148,163,184,0.18)";
      gridContext.lineWidth = 1;
      gridContext.beginPath();
      for (let x = offsetX; x <= glCanvas.width; x += cell) {
        gridContext.moveTo(x, 0);
        gridContext.lineTo(x, glCanvas.height);
      }
      for (let y = offsetY; y <= glCanvas.height; y += cell) {
        gridContext.moveTo(0, y);
        gridContext.lineTo(glCanvas.width, y);
      }
      gridContext.stroke();
      gridContext.restore();
    };

    const renderFrame = (delta: number): void => {
      if (instance.paused) {
        applyWorldTransform(skeleton, spineApi);
      } else {
        const scaled = delta * (instance.speed ?? 1);
        try {
          animationState.update(scaled);
        } catch (error) {
          throw new Error(
            `[animation-state-update] ${error instanceof Error ? error.message : String(error)}`,
          );
        }
        try {
          animationState.apply(skeleton);
        } catch (error) {
          throw new Error(
            `[animation-state-apply] ${error instanceof Error ? error.message : String(error)}`,
          );
        }
        applyWorldTransform(skeleton, spineApi);
      }

      applyFallbackAttachments();
      sceneRenderer.resize(resizeModeExpand);

      // Aspect-fit the padded bounds, then apply the user's zoom.
      const canvasAspect = glCanvas.height / Math.max(1, glCanvas.width);
      const boundsAspect = viewport.height / Math.max(1, viewport.width);
      const scale = clampScale(config.viewportScale ?? 1);
      const fit =
        canvasAspect > boundsAspect
          ? glCanvas.width / Math.max(1, viewport.width)
          : glCanvas.height / Math.max(1, viewport.height);
      const fittedWidth = viewport.width * fit;

      sceneRenderer.camera.zoom =
        viewport.width / Math.max(1, fittedWidth) / scale;
      sceneRenderer.camera.position.x =
        viewport.x + viewport.width / 2 + (config.panX ?? 0);
      sceneRenderer.camera.position.y =
        viewport.y + viewport.height / 2 + (config.panY ?? 0);

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      drawGrid(scale);

      sceneRenderer.begin();
      // 4.3 dropped the premultiplied-alpha argument from drawSkeleton.
      if (session.runtimeSeries === "4.3") {
        sceneRenderer.drawSkeleton(skeleton);
      } else {
        sceneRenderer.drawSkeleton(skeleton, config.premultipliedAlpha ?? false);
      }

      const debugRenderer = sceneRenderer.skeletonDebugRenderer;
      if (debugRenderer && config.debug) {
        debugRenderer.drawBones = config.debug.bones;
        debugRenderer.drawRegionAttachments = config.debug.regions;
        debugRenderer.drawMeshTriangles = config.debug.meshes;
        debugRenderer.drawBoundingBoxes = config.debug.bounds;
        debugRenderer.drawPaths = config.debug.paths;
        debugRenderer.drawClipping = config.debug.clipping;
        debugRenderer.drawPoints = config.debug.points;
        debugRenderer.drawMeshHull = config.debug.hulls;
        if (Object.values(config.debug).some(Boolean)) {
          sceneRenderer.drawSkeletonDebug(
            skeleton,
            config.premultipliedAlpha ?? false,
          );
        }
      }
      sceneRenderer.end();
    };

    const loop = (timestamp: number): void => {
      if (disposed) return;
      const delta = Math.max(
        0,
        Math.min(MAX_FRAME_DELTA, (timestamp - lastTimestamp) / 1000),
      );
      lastTimestamp = timestamp;
      try {
        renderFrame(delta);
      } catch (error) {
        disposed = true;
        throw new Error(
          `[render-loop] ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      frameHandle = window.requestAnimationFrame(loop);
    };

    const instance: SpineInstance = {
      speed: 1,
      paused: true,
      skeleton,
      animationState,
      config,
      setAnimation: (name, loop = true) => {
        if (typeof name !== "string") {
          throw new Error(`Invalid animation name argument: ${String(name)}`);
        }
        config.loop = loop;
        setAnimationCompat(animationState, skeleton, name, loop);
      },
      setViewportScale: (value) => {
        config.viewportScale = clampScale(value);
      },
      setPremultipliedAlpha: (value) => {
        config.premultipliedAlpha = value;
      },
      setGridEnabled: (value) => {
        config.gridEnabled = value;
      },
      setBackgroundColor: (value) => {
        const normalized = normalizeHexColor(value);
        config.backgroundColor = normalized;
        root.style.background = normalized;
      },
      setPanOffset: (x, y) => {
        config.panX = x;
        config.panY = y;
      },
      getPanOffset: () => ({ x: config.panX ?? 0, y: config.panY ?? 0 }),
      getCanvas: () => glCanvas,
      play: () => {
        instance.paused = false;
      },
      pause: () => {
        instance.paused = true;
      },
      dispose: () => {
        if (disposed) return;
        disposed = true;
        window.cancelAnimationFrame(frameHandle);
        sceneRenderer.dispose?.();
        assetManager.dispose?.();
        managedContext.dispose?.();
        glCanvas.remove();
        gridCanvas.remove();
      },
    };

    stage = "first-frame";
    applyWorldTransform(skeleton, spineApi);
    renderFrame(0);
    frameHandle = window.requestAnimationFrame(loop);

    return instance;
  } catch (error) {
    throw new Error(
      `[${stage}] ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/* ---------------- Structural types for the runtime objects ---------------- */

interface AssetManagerLike {
  setRawDataURI?: (path: string, data: string) => void;
  loadText(path: string): void;
  loadTextureAtlas(path: string): void;
  isLoadingComplete(): boolean;
  hasErrors(): boolean;
  getErrors?: () => unknown;
  get(path: string): unknown;
  dispose?: () => void;
}

interface ManagedContextLike {
  gl: WebGLRenderingContext;
  dispose?: () => void;
}

interface SceneRendererLike {
  camera: { zoom: number; position: { x: number; y: number } };
  skeletonDebugRenderer?: Record<string, boolean>;
  resize(mode: number): void;
  begin(): void;
  end(): void;
  drawSkeleton(skeleton: SpineSkeletonLike, premultipliedAlpha?: boolean): void;
  drawSkeletonDebug(
    skeleton: SpineSkeletonLike,
    premultipliedAlpha?: boolean,
  ): void;
  dispose?: () => void;
}
