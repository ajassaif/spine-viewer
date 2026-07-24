/**
 * Workspace router.
 *
 * This is the ONLY module that knows both tools exist. It inspects a dropped
 * file set and decides which engine should handle it. Neither
 * `src/lib/spine/` nor `src/lib/sprite-unpacker/` imports from here or from
 * each other — the coupling points one way only, so either engine can be
 * changed or removed without touching the other.
 */

export type WorkspaceTarget = "spine" | "sprite-unpacker";

export interface ClassificationSignal {
  target: WorkspaceTarget;
  /** 0–1; below AMBIGUOUS_THRESHOLD the user is asked to choose. */
  confidence: number;
  reason: string;
}

export interface Classification {
  /** Null when the signals are too weak or too close to call. */
  target: WorkspaceTarget | null;
  ambiguous: boolean;
  signals: ClassificationSignal[];
  imageCount: number;
  /** Files whose extension neither tool accepts. */
  ignored: string[];
}

const SPINE_CONFIG = new Set(["json", "atlas"]);
const UNPACKER_CONFIG = new Set([
  "json",
  "plist",
  "pac",
  "css",
  "xml",
  "atlas",
  "yaml",
  "yml",
  "meta",
]);
const IMAGES = new Set(["png", "jpg", "jpeg", "webp", "avif"]);

const AMBIGUOUS_THRESHOLD = 0.15;

function extensionOf(file: File): string {
  const dot = file.name.lastIndexOf(".");
  return dot === -1 ? "" : file.name.slice(dot + 1).toLowerCase();
}

/**
 * A Spine skeleton is unambiguous: its JSON carries a `skeleton.spine` version
 * string. Reading the head of the file is enough — we deliberately avoid
 * parsing megabytes of animation data just to classify.
 */
async function looksLikeSpineSkeleton(file: File): Promise<boolean> {
  try {
    const head = await file.slice(0, 4096).text();
    return /"skeleton"\s*:\s*\{[^}]*"spine"\s*:\s*"/u.test(head);
  } catch {
    return false;
  }
}

/** A Spine atlas has `size:`/`filter:` property lines under a page header. */
async function looksLikeSpineAtlas(file: File): Promise<boolean> {
  try {
    const head = await file.slice(0, 4096).text();
    return (
      /(?:^|\n)\s*(?:size|filter|format|repeat|pma)\s*:/u.test(head) &&
      /(?:^|\n)[^\s:][^\n]*\.(?:png|jpg|jpeg|webp|avif)\s*(?:\n|$)/iu.test(head)
    );
  } catch {
    return false;
  }
}

/**
 * Classifies a dropped file set.
 *
 * The decisive signal is a Spine skeleton JSON — nothing else produces one, so
 * its presence wins outright. Failing that, the presence of an unpacker-only
 * config format, or images with no Spine evidence at all, points at the
 * unpacker.
 */
export async function classifyFiles(files: File[]): Promise<Classification> {
  const signals: ClassificationSignal[] = [];
  const ignored: string[] = [];

  let imageCount = 0;
  const jsonFiles: File[] = [];
  const atlasFiles: File[] = [];
  const unpackerOnly: string[] = [];

  for (const file of files) {
    const extension = extensionOf(file);
    if (IMAGES.has(extension)) {
      imageCount += 1;
      continue;
    }
    if (extension === "json") {
      jsonFiles.push(file);
      continue;
    }
    if (extension === "atlas") {
      atlasFiles.push(file);
      continue;
    }
    if (UNPACKER_CONFIG.has(extension)) {
      unpackerOnly.push(file.name);
      continue;
    }
    if (!SPINE_CONFIG.has(extension)) ignored.push(file.name);
  }

  const skeletonHits: string[] = [];
  for (const file of jsonFiles) {
    if (await looksLikeSpineSkeleton(file)) skeletonHits.push(file.name);
  }

  const spineAtlasHits: string[] = [];
  for (const file of atlasFiles) {
    if (await looksLikeSpineAtlas(file)) spineAtlasHits.push(file.name);
  }

  if (skeletonHits.length) {
    signals.push({
      target: "spine",
      confidence: 0.95,
      reason: `Spine skeleton detected in ${skeletonHits.join(", ")}`,
    });
  }
  if (spineAtlasHits.length && skeletonHits.length) {
    signals.push({
      target: "spine",
      confidence: 0.6,
      reason: `Spine-style atlas detected in ${spineAtlasHits.join(", ")}`,
    });
  }
  if (unpackerOnly.length) {
    signals.push({
      target: "sprite-unpacker",
      confidence: 0.85,
      reason: `Atlas config format only the unpacker reads: ${unpackerOnly.join(", ")}`,
    });
  }
  if (jsonFiles.length && !skeletonHits.length) {
    signals.push({
      target: "sprite-unpacker",
      confidence: 0.5,
      reason: "JSON present but no Spine skeleton version field",
    });
  }
  if (imageCount > 0 && !skeletonHits.length && !atlasFiles.length) {
    signals.push({
      target: "sprite-unpacker",
      confidence: 0.7,
      reason: `${imageCount} image file(s) with no Spine bundle`,
    });
  }

  if (!signals.length) {
    return { target: null, ambiguous: false, signals, imageCount, ignored };
  }

  const score = (target: WorkspaceTarget): number =>
    signals
      .filter((signal) => signal.target === target)
      .reduce((best, signal) => Math.max(best, signal.confidence), 0);

  const spineScore = score("spine");
  const unpackerScore = score("sprite-unpacker");

  if (Math.abs(spineScore - unpackerScore) < AMBIGUOUS_THRESHOLD) {
    return { target: null, ambiguous: true, signals, imageCount, ignored };
  }

  return {
    target: spineScore > unpackerScore ? "spine" : "sprite-unpacker",
    ambiguous: false,
    signals,
    imageCount,
    ignored,
  };
}
