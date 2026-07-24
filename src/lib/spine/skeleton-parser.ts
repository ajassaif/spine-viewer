import type { SkeletonBounds, SkeletonMetadata, RuntimeSeries } from "./types";

export function dedupeNames(values: string[]): string[] {
  return Array.from(new Set(values.map((v) => v.trim()).filter(Boolean)));
}

/** Accepts both the array form (3.8+) and the object-map form (3.6/3.7). */
function namesFrom(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((entry) =>
      entry && typeof entry === "object" && "name" in entry
        ? String((entry as { name?: unknown }).name ?? "")
        : "",
    );
  }
  if (value && typeof value === "object") return Object.keys(value);
  return [];
}

/**
 * Reads version, animation/skin names and setup bounds directly from the
 * skeleton JSON — before any runtime is loaded, so we know *which* runtime
 * to load.
 */
export function parseSkeletonMetadata(text: string): SkeletonMetadata {
  try {
    const json = JSON.parse(text) as Record<string, unknown>;
    const skeleton = json.skeleton as Record<string, unknown> | undefined;

    const versionLabel =
      (typeof skeleton?.spine === "string" ? skeleton.spine.trim() : "") ||
      "Unknown";

    const width = skeleton?.width;
    const height = skeleton?.height;
    const x = skeleton?.x;
    const y = skeleton?.y;

    const hasSize =
      typeof width === "number" &&
      Number.isFinite(width) &&
      width > 0 &&
      typeof height === "number" &&
      Number.isFinite(height) &&
      height > 0;

    const skeletonBounds: SkeletonBounds | null = hasSize
      ? {
          x: typeof x === "number" && Number.isFinite(x) ? x : -width / 2,
          y: typeof y === "number" && Number.isFinite(y) ? y : -height / 2,
          width,
          height,
        }
      : null;

    return {
      versionLabel,
      animationNames: dedupeNames(namesFrom(json.animations)),
      skinNames: dedupeNames(namesFrom(json.skins)),
      skeletonBounds,
    };
  } catch {
    return {
      versionLabel: "Unknown",
      animationNames: [],
      skinNames: [],
      skeletonBounds: null,
    };
  }
}

/**
 * Rewrites skeleton JSON so an older/newer runtime can read it.
 *
 * Two fixes, both no-ops when unnecessary (the original string is returned
 * untouched so we never disturb a file that already parses cleanly):
 *
 *  1. 3.8+ runtimes expect `skins` as an array of `{name, attachments}`.
 *     Files authored in the 3.6/3.7 object-map form are converted.
 *  2. 3.x runtimes expect Bezier curves as four scalar fields
 *     (`curve, c2, c3, c4`) rather than a 4-element `curve` array.
 */
export function normalizeSkeletonText(
  text: string,
  series: RuntimeSeries | null,
): string {
  try {
    const json = JSON.parse(text) as Record<string, unknown>;
    if (!json || typeof json !== "object") return text;

    const isLegacySeries = series?.startsWith("3.") ?? false;
    const usesObjectSkins = series === "3.6" || series === "3.7";
    let mutated = false;

    if (
      !usesObjectSkins &&
      json.skins &&
      !Array.isArray(json.skins) &&
      typeof json.skins === "object"
    ) {
      json.skins = Object.entries(json.skins as Record<string, unknown>).map(
        ([name, attachments]) => ({
          name,
          attachments:
            attachments && typeof attachments === "object" ? attachments : {},
        }),
      );
      mutated = true;
    }

    if (isLegacySeries) {
      const expandCurves = (node: unknown): void => {
        if (Array.isArray(node)) {
          for (const child of node) expandCurves(child);
          return;
        }
        if (!node || typeof node !== "object") return;
        const record = node as Record<string, unknown>;
        const curve = record.curve;
        if (Array.isArray(curve) && curve.length >= 4) {
          const [c1, c2, c3, c4] = curve;
          if (
            [c1, c2, c3, c4].every(
              (n) => typeof n === "number" && Number.isFinite(n),
            )
          ) {
            record.curve = c1;
            record.c2 = c2;
            record.c3 = c3;
            record.c4 = c4;
            mutated = true;
          }
        }
        for (const child of Object.values(record)) expandCurves(child);
      };
      expandCurves(json.animations);
    }

    return mutated ? JSON.stringify(json) : text;
  } catch {
    return text;
  }
}

function addHint(target: Set<string>, value: unknown): void {
  if (typeof value !== "string") return;
  const trimmed = value.trim();
  if (!trimmed) return;
  target.add(trimmed);
  const basename = trimmed.split("/").pop();
  if (basename) target.add(basename);
}

/**
 * Collects every attachment key/name/path referenced by the skeleton's skins.
 * Used to score which atlas belongs to which skeleton when a folder holds
 * several bundles.
 */
export function extractAttachmentHints(text: string): string[] {
  try {
    const json = JSON.parse(text) as Record<string, unknown>;
    const hints = new Set<string>();

    const collectAttachments = (slot: unknown): void => {
      if (!slot || typeof slot !== "object") return;
      for (const [key, value] of Object.entries(slot as Record<string, unknown>)) {
        addHint(hints, key);
        if (value && typeof value === "object") {
          const entry = value as { name?: unknown; path?: unknown };
          addHint(hints, entry.name);
          addHint(hints, entry.path);
        }
      }
    };

    const collectSkin = (skin: unknown): void => {
      if (!skin || typeof skin !== "object") return;
      const attachments = (skin as { attachments?: unknown }).attachments;
      if (attachments && typeof attachments === "object") {
        for (const slot of Object.values(attachments as Record<string, unknown>)) {
          collectAttachments(slot);
        }
        return;
      }
      // 3.6/3.7 object-map form: the skin *is* the slot map.
      for (const slot of Object.values(skin as Record<string, unknown>)) {
        collectAttachments(slot);
      }
    };

    const skins = json.skins;
    if (Array.isArray(skins)) {
      for (const skin of skins) collectSkin(skin);
    } else if (skins && typeof skins === "object") {
      for (const skin of Object.values(skins as Record<string, unknown>)) {
        collectSkin(skin);
      }
    }

    return Array.from(hints);
  } catch {
    return [];
  }
}
