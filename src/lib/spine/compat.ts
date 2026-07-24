import type {
  AnimationStateLike,
  SpineApi,
  SpineSkeletonLike,
  TrackEntryLike,
} from "./types";

/**
 * `updateWorldTransform` changed signature repeatedly:
 *   3.6–4.1  → updateWorldTransform()
 *   4.2+     → updateWorldTransform(physics)  where physics is an enum member
 * Some builds also accept a bare numeric enum value. We try each form until
 * one doesn't throw, then remember nothing — the cost is a few try/catch on
 * the first frame only, and it keeps a single code path across all versions.
 */
export function applyWorldTransform(
  skeleton: SpineSkeletonLike,
  spineApi: SpineApi,
): void {
  const fn = skeleton.updateWorldTransform;
  if (typeof fn !== "function") return;

  const physicsUpdate = spineApi.Physics?.update;
  const argSets: unknown[][] = [[]];
  if (physicsUpdate !== undefined) argSets.push([physicsUpdate]);
  argSets.push([0], [1], [2]);

  for (const args of argSets) {
    try {
      fn.call(skeleton, ...args);
      return;
    } catch {
      // Try the next signature.
    }
  }
}

/** `getCurrent(0)` on modern runtimes, `tracks[0]` on older ones. */
export function getCurrentTrack(
  state: AnimationStateLike | null,
): TrackEntryLike | null {
  if (!state || typeof state !== "object") return null;

  if (typeof state.getCurrent === "function") {
    try {
      const entry = state.getCurrent(0);
      if (entry) return entry;
    } catch {
      // Fall through to the tracks array.
    }
  }

  const tracks = state.tracks;
  if (Array.isArray(tracks) && tracks[0] && typeof tracks[0] === "object") {
    return tracks[0];
  }
  return null;
}

/** Current playhead position within the active animation, in seconds. */
export function getTrackTime(entry: TrackEntryLike | null): number {
  if (!entry) return 0;
  if (typeof entry.getAnimationTime === "function") return entry.getAnimationTime();
  if (typeof entry.trackTime === "number") return entry.trackTime;
  return 0;
}

/** Mix duration setter — arity differs between runtimes. */
export function setMixDuration(
  entry: TrackEntryLike | null,
  seconds: number,
): void {
  if (!entry) return;
  const value = Math.max(0, seconds);
  entry.mixDuration = value;

  if (typeof entry.setMixDuration === "function") {
    try {
      entry.setMixDuration(value);
    } catch {
      try {
        entry.setMixDuration(value, 0);
      } catch {
        // Property assignment above is the fallback.
      }
    }
  }
}

/** Duration of a named animation, tolerating array or object `animations`. */
export function getAnimationDuration(
  skeleton: SpineSkeletonLike | null,
  animationName: string,
): number {
  if (!skeleton || !animationName) return 0;
  const animations = skeleton.data?.animations as unknown;

  if (Array.isArray(animations)) {
    const found = animations.find(
      (a) => (a as { name?: string })?.name === animationName,
    ) as { duration?: number } | undefined;
    if (found && typeof found.duration === "number" && Number.isFinite(found.duration)) {
      return Math.max(0, found.duration);
    }
  }

  if (animations && typeof animations === "object") {
    const found = (animations as Record<string, { duration?: number }>)[
      animationName
    ];
    if (found && typeof found.duration === "number" && Number.isFinite(found.duration)) {
      return Math.max(0, found.duration);
    }
  }

  return 0;
}

/** `setAnimation(track, name, loop)` with a `setAnimationWith` fallback. */
export function setAnimationCompat(
  state: AnimationStateLike,
  skeleton: SpineSkeletonLike,
  name: string,
  loop: boolean,
): void {
  const animations = Array.isArray(skeleton.data?.animations)
    ? skeleton.data!.animations!
    : [];
  const animation = animations.find((a) => a?.name === name);

  const attempts: Array<() => unknown> = [];
  if (typeof state.setAnimation === "function") {
    attempts.push(() => state.setAnimation!(0, name, loop));
  }
  if (typeof state.setAnimationWith === "function" && animation) {
    attempts.push(() => state.setAnimationWith!(0, animation, loop));
  }

  let lastError: unknown = null;
  for (const attempt of attempts) {
    try {
      attempt();
      return;
    } catch (error) {
      lastError = error;
    }
  }

  if (lastError instanceof Error) throw lastError;
  throw new Error(`Animation not found: ${name}`);
}

/** Names of animations/skins, tolerating array | Map | object shapes. */
export function namesFromCollection(collection: unknown): string[] {
  const toName = (entry: unknown): string => {
    if (typeof entry === "string") return entry;
    if (entry && typeof entry === "object" && "name" in entry) {
      const name = (entry as { name?: unknown }).name;
      return typeof name === "string" ? name : "";
    }
    return "";
  };

  const dedupe = (values: string[]) =>
    Array.from(new Set(values.map((v) => v.trim()).filter(Boolean)));

  if (!collection) return [];
  if (Array.isArray(collection)) return dedupe(collection.map(toName));
  if (collection instanceof Map) {
    return dedupe(Array.from(collection.values()).map(toName));
  }
  if (typeof collection === "object") return dedupe(Object.keys(collection));
  return [];
}
