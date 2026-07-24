import type { RuntimeDescriptor, RuntimeSeries, SpineApi } from "./types";

/**
 * Self-hosted official Spine runtimes, one per minor series.
 *
 * 3.6 predates spine-player and only ships spine-widget; 3.7+ use spine-player.
 * Paths mirror `public/vendor/spine/<series>/`.
 */
export const RUNTIME_REGISTRY: Record<RuntimeSeries, RuntimeDescriptor> = {
  "3.6": { kind: "widget", scriptPath: "/vendor/spine/3.6/spine-widget.js" },
  "3.7": {
    kind: "player",
    scriptPath: "/vendor/spine/3.7/spine-player.js",
    stylePath: "/vendor/spine/3.7/spine-player.css",
  },
  "3.8": {
    kind: "player",
    scriptPath: "/vendor/spine/3.8/spine-player.js",
    stylePath: "/vendor/spine/3.8/spine-player.css",
  },
  "4.0": {
    kind: "player",
    scriptPath: "/vendor/spine/4.0/spine-player.min.js",
    stylePath: "/vendor/spine/4.0/spine-player.css",
  },
  "4.1": {
    kind: "player",
    scriptPath: "/vendor/spine/4.1/spine-player.min.js",
    stylePath: "/vendor/spine/4.1/spine-player.min.css",
  },
  "4.2": {
    kind: "player",
    scriptPath: "/vendor/spine/4.2/spine-player.min.js",
    stylePath: "/vendor/spine/4.2/spine-player.min.css",
  },
  "4.3": {
    kind: "player",
    scriptPath: "/vendor/spine/4.3/spine-player.min.js",
    stylePath: "/vendor/spine/4.3/spine-player.min.css",
  },
};

export const SUPPORTED_SERIES = Object.keys(RUNTIME_REGISTRY) as RuntimeSeries[];

export function isSupportedSeries(value: string): value is RuntimeSeries {
  return Object.prototype.hasOwnProperty.call(RUNTIME_REGISTRY, value);
}

/**
 * Maps a raw `skeleton.spine` label ("4.2.31", "3.8.99") onto a series we ship.
 * Returns null when the label is unparseable or the series is unsupported.
 */
export function resolveRuntimeSeries(versionLabel: string): RuntimeSeries | null {
  const match = versionLabel.match(/^(\d+)\.(\d+)/);
  if (!match) return null;
  const series = `${match[1]}.${match[2]}`;
  return isSupportedSeries(series) ? series : null;
}

/**
 * Only one runtime may own `window.spine` at a time, so loads are serialised
 * and the currently-mounted series is tracked.
 */
let loadedSeries: RuntimeSeries | null = null;
let inflight: Promise<SpineApi> | null = null;

function injectScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[data-spine-runtime="${src}"]`,
    );
    if (existing) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = false;
    script.dataset.spineRuntime = src;
    script.onload = () => resolve();
    script.onerror = () =>
      reject(new Error(`Failed to load Spine runtime script: ${src}`));
    document.head.appendChild(script);
  });
}

function injectStyle(href: string): void {
  if (document.querySelector(`link[data-spine-runtime="${href}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  link.dataset.spineRuntime = href;
  document.head.appendChild(link);
}

/**
 * Loads (or reuses) the runtime for `series` and returns `window.spine`.
 *
 * Switching series requires a full page-level teardown of any live instance
 * first — the caller is responsible for disposing before requesting a
 * different series.
 */
export async function loadSpineRuntime(series: RuntimeSeries): Promise<SpineApi> {
  const descriptor = RUNTIME_REGISTRY[series];
  if (!descriptor) throw new Error(`Unsupported Spine series: ${series}`);

  const globalSpine = (window as unknown as { spine?: SpineApi }).spine;
  if (loadedSeries === series && globalSpine) return globalSpine;
  if (inflight) await inflight.catch(() => undefined);

  inflight = (async () => {
    if (descriptor.stylePath) injectStyle(descriptor.stylePath);
    await injectScript(descriptor.scriptPath);
    const api = (window as unknown as { spine?: SpineApi }).spine;
    if (!api) {
      throw new Error(
        `Spine runtime ${series} loaded but did not expose window.spine`,
      );
    }
    loadedSeries = series;
    return api;
  })();

  try {
    return await inflight;
  } finally {
    inflight = null;
  }
}

export function getLoadedSeries(): RuntimeSeries | null {
  return loadedSeries;
}
