import { GIFEncoder, quantize, applyPalette } from "gifenc";
import { normalizeHexColor } from "./renderer";

/** GIF capture settings — 12 fps at ≤640 px keeps files shareable. */
const GIF_FPS = 12;
const GIF_FRAME_DELAY_MS = 1000 / GIF_FPS; // 83.333…
const GIF_MAX_EDGE = 640;

const VIDEO_FPS = 30;
/** Codec preference: MP4 first for portability, WebM as the fallback. */
const VIDEO_MIME_CANDIDATES = [
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4;codecs=avc1",
  "video/mp4",
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
];

function nextFrame(): Promise<void> {
  return new Promise((resolve) => window.requestAnimationFrame(() => resolve()));
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, Math.max(0, ms)));
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export interface ExportOptions {
  /** The live WebGL canvas (must have preserveDrawingBuffer enabled). */
  source: HTMLCanvasElement;
  /** Total capture duration in milliseconds. */
  durationMs: number;
  /** Flat colour composited behind the transparent skeleton. */
  backgroundColor: string;
}

/**
 * Captures the canvas to an animated GIF.
 *
 * The WebGL canvas is transparent, so each frame is composited onto a flat
 * background first, then quantized to a 256-colour palette per frame.
 */
export async function exportGif(options: ExportOptions): Promise<Blob> {
  const { source, durationMs } = options;
  const background = normalizeHexColor(options.backgroundColor);

  const scale = Math.min(1, GIF_MAX_EDGE / Math.max(source.width, source.height));
  const width = Math.max(2, Math.round(source.width * scale));
  const height = Math.max(2, Math.round(source.height * scale));

  const frameCanvas = document.createElement("canvas");
  frameCanvas.width = width;
  frameCanvas.height = height;
  const context = frameCanvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("GIF export is unavailable in this browser.");

  const delay = Math.max(1, Math.round(GIF_FRAME_DELAY_MS));
  const frameCount = Math.max(1, Math.round(durationMs / delay));
  const encoder = GIFEncoder();

  await nextFrame();
  for (let i = 0; i < frameCount; i += 1) {
    await nextFrame();
    context.clearRect(0, 0, width, height);
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
    context.drawImage(source, 0, 0, width, height);

    const { data } = context.getImageData(0, 0, width, height);
    const palette = quantize(data, 256);
    const index = applyPalette(data, palette);
    encoder.writeFrame(index, width, height, { palette, delay });
  }

  encoder.finish();
  return new Blob([encoder.bytesView() as unknown as BlobPart], {
    type: "image/gif",
  });
}

export interface VideoExportResult {
  blob: Blob;
  extension: "mp4" | "webm";
}

/**
 * Captures the canvas to a video via MediaRecorder.
 *
 * MediaRecorder cannot record a transparent WebGL canvas directly with a
 * background, so a mirror 2D canvas is kept in sync each frame and the stream
 * is taken from that instead.
 */
export async function exportVideo(
  options: ExportOptions,
): Promise<VideoExportResult> {
  const { source, durationMs } = options;
  const background = normalizeHexColor(options.backgroundColor);

  if (typeof MediaRecorder === "undefined" || typeof source.captureStream !== "function") {
    throw new Error("Video export is not supported in this browser.");
  }

  const mirror = document.createElement("canvas");
  mirror.width = source.width;
  mirror.height = source.height;
  const context = mirror.getContext("2d");
  if (!context) throw new Error("Video export is not supported in this browser.");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";

  let stopped = false;
  let handle = 0;
  const pump = (): void => {
    if (stopped) return;
    if (mirror.width !== source.width || mirror.height !== source.height) {
      mirror.width = source.width;
      mirror.height = source.height;
    }
    context.globalCompositeOperation = "source-over";
    context.fillStyle = background;
    context.fillRect(0, 0, mirror.width, mirror.height);
    context.drawImage(source, 0, 0, mirror.width, mirror.height);
    handle = window.requestAnimationFrame(pump);
  };
  pump();

  const stream = mirror.captureStream(VIDEO_FPS);
  const mimeType = VIDEO_MIME_CANDIDATES.find((candidate) =>
    MediaRecorder.isTypeSupported(candidate),
  );
  if (!mimeType) {
    stopped = true;
    window.cancelAnimationFrame(handle);
    stream.getTracks().forEach((track) => track.stop());
    throw new Error("No supported video encoder is available in this browser.");
  }

  const recorder = new MediaRecorder(stream, { mimeType });
  const chunks: Blob[] = [];

  try {
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.start(120);
    await wait(durationMs + 80);
    if (recorder.state !== "inactive") recorder.stop();
    await new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });

    const resolvedType = recorder.mimeType || mimeType;
    const blob = new Blob(chunks, { type: resolvedType || "video/mp4" });
    return {
      blob,
      extension: resolvedType.includes("mp4") ? "mp4" : "webm",
    };
  } finally {
    stopped = true;
    if (handle) window.cancelAnimationFrame(handle);
    stream.getTracks().forEach((track) => track.stop());
  }
}
