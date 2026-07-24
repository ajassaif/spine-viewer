export const ACCEPTED_EXTENSIONS = new Set([
  "json",
  "atlas",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "avif",
]);

/** Windows-style separators break every downstream comparison. */
export function toPosixPath(value: string): string {
  return value.replace(/\\/g, "/");
}

export function fileExtension(file: File): string {
  const dot = file.name.lastIndexOf(".");
  return dot === -1 ? "" : file.name.slice(dot + 1).toLowerCase();
}

/**
 * Every plausible name the Spine runtime might use to look this file up.
 *
 * The runtime resolves atlas page references verbatim from the atlas text —
 * which may be a bare filename, a `./`-prefixed path, a nested folder path, or
 * percent-encoded. Rather than guess, we register the payload under *all*
 * variants so any lookup hits.
 */
export function buildFileAliases(file: File): Set<string> {
  const relativePath = toPosixPath(
    (file as File & { webkitRelativePath?: string }).webkitRelativePath || "",
  ).trim();
  const name = toPosixPath(file.name).trim();
  const basename = name.split("/").pop() || name;

  const aliases = new Set<string>();

  const add = (raw: string): void => {
    const value = toPosixPath(raw).trim();
    if (!value) return;
    aliases.add(value);

    const withoutDotSlash = value.replace(/^\.\//, "");
    if (withoutDotSlash) aliases.add(withoutDotSlash);

    const withoutLeadingSlash = withoutDotSlash.replace(/^\/+/, "");
    if (withoutLeadingSlash) {
      aliases.add(withoutLeadingSlash);
      aliases.add(`./${withoutLeadingSlash}`);
      const tail = withoutLeadingSlash.split("/").pop();
      if (tail) {
        aliases.add(tail);
        aliases.add(`./${tail}`);
      }
      try {
        const decoded = decodeURIComponent(withoutLeadingSlash);
        if (decoded) aliases.add(decoded);
      } catch {
        // Malformed escape sequences are simply not aliased.
      }
    }
  };

  if (name) add(name);
  if (basename) add(basename);
  if (relativePath) {
    add(relativePath);
    const tail = relativePath.split("/").pop();
    if (tail) add(tail);
  }

  return aliases;
}

/**
 * Collapses a skeleton/atlas filename to a comparable bundle key:
 * strip directories, lowercase, drop the extension, drop export-variant
 * suffixes so `hero-pro.json` and `hero-pma.atlas` both key to `hero`.
 */
export function bundleKey(fileName: string): string {
  return (toPosixPath(fileName).split("/").pop() ?? fileName)
    .toLowerCase()
    .replace(/\.(json|atlas)$/i, "")
    .replace(/[-_](pro|ess|pma|run)$/g, "");
}

/**
 * Scores how likely `atlasName` belongs to `skeletonName`.
 *
 *   identical bundle key ............ +100
 *   one key prefixes the other ......  +40
 *   each attachment hint found in
 *   the atlas' region names .........   +1
 *
 * The highest-scoring pair across the cartesian product wins, which lets a
 * folder containing several exports still resolve correctly.
 */
export function scoreBundlePair(
  skeletonName: string,
  atlasName: string,
  attachmentHints: string[],
  atlasRegionNames: string[],
): number {
  let score = 0;
  const skeletonKey = bundleKey(skeletonName);
  const atlasKey = bundleKey(atlasName);

  if (skeletonKey === atlasKey) {
    score += 100;
  } else if (
    skeletonKey.startsWith(atlasKey) ||
    atlasKey.startsWith(skeletonKey)
  ) {
    score += 40;
  }

  const regions = new Set(atlasRegionNames.map((r) => r.toLowerCase()));
  for (const hint of attachmentHints) {
    if (regions.has(hint.toLowerCase())) score += 1;
  }

  return score;
}

/** Binary file -> base64 data URI (used for 4.x runtimes). */
export async function fileToDataUri(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  const mime = file.type || "application/octet-stream";
  return `data:${mime};base64,${btoa(binary)}`;
}

/** Text -> base64 data URI, UTF-8 safe. */
export function textToDataUri(text: string, mime: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}
