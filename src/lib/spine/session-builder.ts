import {
  detectPremultipliedAlpha,
  normalizeAtlasText,
  parseAtlasImageRefs,
  parseAtlasRegionNames,
} from "./atlas-parser";
import {
  ACCEPTED_EXTENSIONS,
  buildFileAliases,
  fileExtension,
  fileToDataUri,
  scoreBundlePair,
  textToDataUri,
} from "./file-resolver";
import { resolveRuntimeSeries, SUPPORTED_SERIES } from "./runtime-registry";
import {
  extractAttachmentHints,
  normalizeSkeletonText,
  parseSkeletonMetadata,
} from "./skeleton-parser";
import type { SlotAttachment, SpineSession } from "./types";

export class SpineSessionError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "SpineSessionError";
    this.code = code;
  }
}

/**
 * Blob URLs created for 3.x runtimes must be revoked when the session is torn
 * down, so the builder hands them back rather than leaking them.
 */
export interface BuildResult {
  session: SpineSession;
  objectUrls: string[];
}

/**
 * Setup-pose slot→attachment pairs taken from the default skin (or the first
 * skin present). Used only when a skeleton renders with nothing attached.
 */
function extractFallbackSlotAttachments(skeletonText: string): SlotAttachment[] {
  try {
    const json = JSON.parse(skeletonText) as Record<string, unknown>;
    let slotMap: Record<string, unknown> | null = null;

    const skins = json.skins;
    if (Array.isArray(skins)) {
      const preferred =
        skins.find((skin) => (skin as { name?: string })?.name === "default") ??
        skins[0];
      slotMap =
        ((preferred as { attachments?: Record<string, unknown> })?.attachments ??
          null) as Record<string, unknown> | null;
    } else if (skins && typeof skins === "object") {
      const record = skins as Record<string, unknown>;
      const preferred =
        record.default ??
        Object.values(record).find((skin) => skin && typeof skin === "object");
      slotMap =
        preferred && typeof preferred === "object"
          ? (preferred as Record<string, unknown>)
          : null;
    }

    if (!slotMap) return [];

    const result: SlotAttachment[] = [];
    for (const [slotName, attachments] of Object.entries(slotMap)) {
      if (!attachments || typeof attachments !== "object") continue;
      const attachmentName = Object.keys(attachments).find(
        (key) => key.trim().length > 0,
      );
      if (attachmentName) result.push({ slotName, attachmentName });
    }
    return result;
  } catch {
    return [];
  }
}

/**
 * Turns a dropped folder / file selection into a fully-resolved render session.
 *
 * Nothing leaves the browser: file contents become data URIs (4.x) or blob
 * URLs (3.x) registered under every plausible alias, so the Spine AssetManager
 * resolves atlas page references against an in-memory virtual filesystem.
 */
export async function buildSpineSession(files: File[]): Promise<BuildResult> {
  const skeletonFiles: File[] = [];
  const atlasFiles: File[] = [];
  const imageFiles: File[] = [];
  const relevant: File[] = [];

  for (const file of files) {
    const extension = fileExtension(file);
    if (!ACCEPTED_EXTENSIONS.has(extension)) continue;
    relevant.push(file);
    if (extension === "json") skeletonFiles.push(file);
    else if (extension === "atlas") atlasFiles.push(file);
    else imageFiles.push(file);
  }

  if (!skeletonFiles.length || !atlasFiles.length || !imageFiles.length) {
    throw new SpineSessionError(
      "errorMissingCoreFiles",
      "Select a complete Spine export: a skeleton .json, its .atlas, and the texture page image(s).",
    );
  }

  // --- Read + analyse every candidate -----------------------------------
  const atlasCandidates = await Promise.all(
    atlasFiles.map(async (file) => {
      const originalText = await file.text();
      const normalizedText = normalizeAtlasText(originalText);
      return {
        file,
        normalizedText,
        imageRefs: parseAtlasImageRefs(normalizedText),
        regionNames: parseAtlasRegionNames(normalizedText),
      };
    }),
  );

  const skeletonCandidates = await Promise.all(
    skeletonFiles.map(async (file) => {
      const originalText = await file.text();
      const metadata = parseSkeletonMetadata(originalText);
      const runtimeSeries = resolveRuntimeSeries(metadata.versionLabel);
      return {
        file,
        originalText,
        metadata,
        runtimeSeries,
        normalizedText: normalizeSkeletonText(originalText, runtimeSeries),
        attachmentHints: extractAttachmentHints(originalText),
      };
    }),
  );

  // --- Pick the best skeleton/atlas pairing ------------------------------
  let bestSkeleton = skeletonCandidates[0];
  let bestAtlas = atlasCandidates[0];
  let bestScore = -Infinity;

  for (const skeleton of skeletonCandidates) {
    for (const atlas of atlasCandidates) {
      const score = scoreBundlePair(
        skeleton.file.name,
        atlas.file.name,
        skeleton.attachmentHints,
        atlas.regionNames,
      );
      if (score > bestScore) {
        bestScore = score;
        bestSkeleton = skeleton;
        bestAtlas = atlas;
      }
    }
  }

  const { runtimeSeries } = bestSkeleton;
  if (!runtimeSeries) {
    throw new SpineSessionError(
      "errorUnsupportedVersion",
      `Detected Spine ${bestSkeleton.metadata.versionLabel}. Supported versions are ${SUPPORTED_SERIES[0]} to ${SUPPORTED_SERIES[SUPPORTED_SERIES.length - 1]}.`,
    );
  }
  if (!bestSkeleton.metadata.animationNames.length) {
    throw new SpineSessionError(
      "errorNoAnimations",
      "No animations were found in the Spine JSON.",
    );
  }

  // --- Verify every referenced texture page is present -------------------
  const aliasIndex = new Map<string, File>();
  for (const file of relevant) {
    for (const alias of buildFileAliases(file)) {
      if (!aliasIndex.has(alias)) aliasIndex.set(alias, file);
    }
  }

  const missingPages: string[] = [];
  for (const ref of bestAtlas.imageRefs) {
    const basename = ref.split("/").pop() || ref;
    if (!aliasIndex.has(ref) && !aliasIndex.has(basename)) missingPages.push(ref);
  }
  if (missingPages.length) {
    throw new SpineSessionError(
      "errorMissingAtlasPages",
      `Missing texture page(s): ${missingPages.join(", ")}`,
    );
  }

  // --- Build the virtual filesystem --------------------------------------
  // 4.x AssetManagers read base64 data URIs; 3.x are happier with blob URLs.
  const useDataUris = runtimeSeries.startsWith("4.");
  const objectUrls: string[] = [];
  const rawDataURIs: Record<string, string> = {};

  const skeletonText = bestSkeleton.normalizedText;
  const atlasText = bestAtlas.normalizedText;

  const makePayload = (text: string, mime: string): string => {
    if (useDataUris) return textToDataUri(text, mime);
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    objectUrls.push(url);
    return url;
  };

  const skeletonPayload = makePayload(skeletonText, "application/json");
  const atlasPayload = makePayload(atlasText, "text/plain");

  for (const file of relevant) {
    let payload: string;
    if (file === bestSkeleton.file) {
      payload = skeletonPayload;
    } else if (file === bestAtlas.file) {
      payload = atlasPayload;
    } else if (useDataUris) {
      payload = await fileToDataUri(file);
    } else {
      payload = URL.createObjectURL(file);
      objectUrls.push(payload);
    }
    for (const alias of buildFileAliases(file)) rawDataURIs[alias] = payload;
  }

  // --- Texture page data URIs (kept for export/preview paths) ------------
  const atlasPageNames: string[] = [];
  const atlasPageDataUris: string[] = [];
  for (const ref of bestAtlas.imageRefs) {
    const basename = ref.split("/").pop() || ref;
    const file = aliasIndex.get(ref) ?? aliasIndex.get(basename);
    if (!file) continue;
    atlasPageNames.push(ref);
    atlasPageDataUris.push(await fileToDataUri(file));
  }

  const session: SpineSession = {
    skeletonFileName: bestSkeleton.file.name,
    atlasFileName: bestAtlas.file.name,
    skeletonText,
    atlasText,
    rawDataURIs,
    atlasPageNames,
    atlasPageDataUris,
    premultipliedAlpha: detectPremultipliedAlpha(bestAtlas.imageRefs),
    totalBytes: relevant.reduce((sum, file) => sum + file.size, 0),
    fileCount: relevant.length,
    versionLabel: bestSkeleton.metadata.versionLabel,
    runtimeSeries,
    fallbackAnimations: bestSkeleton.metadata.animationNames,
    fallbackSkins: bestSkeleton.metadata.skinNames,
    fallbackSlotAttachments: extractFallbackSlotAttachments(
      bestSkeleton.originalText,
    ),
    skeletonBounds: bestSkeleton.metadata.skeletonBounds,
  };

  return { session, objectUrls };
}

/**
 * Ranks animation names so the viewer opens on something representative
 * rather than whatever happens to be first.
 */
export function pickDefaultAnimation(names: string[]): string {
  if (!names.length) return "";

  const scored = names.map((name) => {
    const lower = name.toLowerCase();
    let score = 0;
    if (lower === "idle") score += 120;
    if (/(^|[_-])idle($|[_-])/.test(lower)) score += 80;
    if (/(^|[_-])(run|walk|move)($|[_-])/.test(lower)) score += 70;
    if (/(^|[_-])(engine|character|player|hero)($|[_-])/.test(lower)) score += 60;
    if (/(effect|fx|smoke|dust|shadow|overlay)/.test(lower)) score -= 50;
    if (/(card_fan|selected|incorrect|correct_effect)/.test(lower)) score -= 40;
    return { name, score };
  });

  scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return scored[0].name;
}
