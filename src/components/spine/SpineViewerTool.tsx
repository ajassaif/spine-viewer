"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  getAnimationDuration,
  getCurrentTrack,
  getTrackTime,
  namesFromCollection,
  setMixDuration,
} from "@/lib/spine/compat";
import {
  downloadBlob,
  exportGif,
  exportVideo,
} from "@/lib/spine/exporter";
import {
  bootstrapSpineRenderer,
  clampScale,
  DEFAULT_BACKGROUND,
  DEFAULT_DEBUG_FLAGS,
  normalizeHexColor,
} from "@/lib/spine/renderer";
import { loadSpineRuntime } from "@/lib/spine/runtime-registry";
import {
  buildSpineSession,
  pickDefaultAnimation,
} from "@/lib/spine/session-builder";
import type {
  DebugFlagKey,
  DebugFlags,
  ExportFormat,
  ExportMode,
  SpineInstance,
  SpineSession,
  TimelineClip,
} from "@/lib/spine/types";

import { ControlPanel } from "./ControlPanel";
import { Dropzone } from "./Dropzone";
import { PlaybackBar } from "./PlaybackBar";
import { TimelinePanel } from "./TimelinePanel";

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, Math.max(0, ms)));
}

export interface SpineViewerToolProps {
  /**
   * Files handed over by the unified workspace. Optional so the standalone
   * page keeps working exactly as before.
   */
  initialFiles?: File[];
}

export function SpineViewerTool({ initialFiles }: SpineViewerToolProps = {}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<SpineInstance | null>(null);
  const objectUrlsRef = useRef<string[]>([]);
  /** Bumped on every load/reset so stale async work can bail out. */
  const generationRef = useRef(0);
  const consumedInitial = useRef(false);
  const panRef = useRef({
    active: false,
    pointerId: null as number | null,
    startX: 0,
    startY: 0,
    baseX: 0,
    baseY: 0,
  });
  const timelineAbortRef = useRef<{ cancelled: boolean } | null>(null);

  const [session, setSession] = useState<SpineSession | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [animations, setAnimations] = useState<string[]>([]);
  const [skins, setSkins] = useState<string[]>([]);
  const [selectedAnimation, setSelectedAnimation] = useState("");
  const [selectedSkin, setSelectedSkin] = useState("");

  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);

  const [scale, setScale] = useState(1);
  const [premultipliedAlpha, setPremultipliedAlpha] = useState(true);
  const [gridEnabled, setGridEnabled] = useState(true);
  const [backgroundColor, setBackgroundColor] = useState(DEFAULT_BACKGROUND);
  const [mixDuration, setMixDurationInput] = useState("0.02");
  const [debug, setDebug] = useState<DebugFlags>(DEFAULT_DEBUG_FLAGS);

  const [clips, setClips] = useState<TimelineClip[]>([]);
  const [activeClipIndex, setActiveClipIndex] = useState(-1);
  const [exportMode, setExportMode] = useState<ExportMode>("single_animation");
  const [exporting, setExporting] = useState<ExportFormat | null>(null);

  const disposeInstance = useCallback(() => {
    const instance = instanceRef.current;
    if (instance) {
      try {
        instance.dispose();
      } catch {
        // Disposal is best-effort; the DOM nodes are removed below regardless.
      }
      instanceRef.current = null;
    }
    const stage = stageRef.current;
    if (stage) stage.replaceChildren();
  }, []);

  const revokeObjectUrls = useCallback(() => {
    for (const url of objectUrlsRef.current) URL.revokeObjectURL(url);
    objectUrlsRef.current = [];
  }, []);

  useEffect(
    () => () => {
      if (timelineAbortRef.current) timelineAbortRef.current.cancelled = true;
      disposeInstance();
      revokeObjectUrls();
    },
    [disposeInstance, revokeObjectUrls],
  );

  /** Drives the scrubber and keeps the timeline highlight in sync. */
  useEffect(() => {
    if (!session) return;
    let handle = 0;
    const tick = () => {
      const instance = instanceRef.current;
      if (instance) {
        const track = getCurrentTrack(instance.animationState);
        const time = getTrackTime(track);
        const total = getAnimationDuration(instance.skeleton, selectedAnimation);
        setDuration(total);
        setProgress(total > 0 && instance.config.loop ? time % total : time);
      }
      handle = window.requestAnimationFrame(tick);
    };
    handle = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(handle);
  }, [session, selectedAnimation]);

  const applyAnimation = useCallback(
    (name: string, shouldLoop: boolean) => {
      const instance = instanceRef.current;
      if (!instance || !name) return;
      try {
        instance.setAnimation(name, shouldLoop);
        const track = getCurrentTrack(instance.animationState);
        setMixDuration(track, Number.parseFloat(mixDuration) || 0);
        setDuration(getAnimationDuration(instance.skeleton, name));
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
      }
    },
    [mixDuration],
  );

  /**
   * Mounting is driven by an effect rather than inline in the drop handler:
   * the stage element only exists after React commits the `session` render, so
   * this is the first point where `stageRef` is guaranteed to be attached.
   * The cleanup also makes StrictMode's double-mount safe.
   */
  useEffect(() => {
    if (!session) return;
    const stage = stageRef.current;
    if (!stage) return;

    let cancelled = false;
    let mounted: SpineInstance | null = null;

    void (async () => {
      setLoading(true);
      try {
        stage.replaceChildren();
        const spineApi = await loadSpineRuntime(session.runtimeSeries);
        if (cancelled) return;

        const instance = await bootstrapSpineRenderer({
          root: stage,
          session,
          spineApi,
          viewportScale: 1,
          premultipliedAlpha: session.premultipliedAlpha,
          gridEnabled: true,
          backgroundColor: DEFAULT_BACKGROUND,
          panX: 0,
          panY: 0,
        });
        if (cancelled) {
          instance.dispose();
          return;
        }
        mounted = instance;
        instanceRef.current = instance;

        // Prefer the runtime's view of the data — it reflects the loaded
        // skeleton rather than our pre-parse of the raw JSON.
        const runtimeAnimations = namesFromCollection(
          (instance.skeleton.data as { animations?: unknown } | undefined)
            ?.animations,
        );
        const runtimeSkins = namesFromCollection(
          (instance.skeleton.data as { skins?: unknown } | undefined)?.skins,
        );

        const resolvedAnimations = runtimeAnimations.length
          ? runtimeAnimations
          : session.fallbackAnimations;
        const resolvedSkins = runtimeSkins.length
          ? runtimeSkins
          : session.fallbackSkins;

        const defaultAnimation = pickDefaultAnimation(resolvedAnimations);
        const defaultSkin = resolvedSkins[0] ?? "";

        if (defaultSkin && instance.skeleton.setSkinByName) {
          try {
            instance.skeleton.setSkinByName(defaultSkin);
            instance.skeleton.setSlotsToSetupPose?.();
          } catch {
            // Some exports carry a single unnamed skin; ignore.
          }
        }

        if (defaultAnimation) {
          instance.setAnimation(defaultAnimation, true);
          setMixDuration(getCurrentTrack(instance.animationState), 0.02);
          setDuration(getAnimationDuration(instance.skeleton, defaultAnimation));
        }

        instance.play();

        setAnimations(resolvedAnimations);
        setSkins(resolvedSkins);
        setSelectedAnimation(defaultAnimation);
        setSelectedSkin(defaultSkin);
        setPlaying(true);
      } catch (cause) {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : "Failed to load bundle.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (mounted) {
        try {
          mounted.dispose();
        } catch {
          // Best-effort teardown.
        }
      }
      if (instanceRef.current === mounted) instanceRef.current = null;
      stage.replaceChildren();
    };
  }, [session]);

  const handleFiles = useCallback(
    async (files: File[]) => {
      if (timelineAbortRef.current) timelineAbortRef.current.cancelled = true;

      const generation = (generationRef.current += 1);
      setError("");
      setLoading(true);
      disposeInstance();
      revokeObjectUrls();

      // Reset all per-session UI state.
      setSession(null);
      setAnimations([]);
      setSkins([]);
      setSelectedAnimation("");
      setSelectedSkin("");
      setProgress(0);
      setDuration(0);
      setScale(1);
      setSpeed(1);
      setLoop(true);
      setGridEnabled(true);
      setBackgroundColor(DEFAULT_BACKGROUND);
      setDebug(DEFAULT_DEBUG_FLAGS);
      setClips([]);
      setActiveClipIndex(-1);
      setExportMode("single_animation");
      setMixDurationInput("0.02");

      try {
        const { session: next, objectUrls } = await buildSpineSession(files);
        if (generation !== generationRef.current) {
          for (const url of objectUrls) URL.revokeObjectURL(url);
          return;
        }
        objectUrlsRef.current = objectUrls;
        setPremultipliedAlpha(next.premultipliedAlpha);
        // The mount effect takes over from here, once React has committed the
        // render that creates the stage element.
        setSession(next);
      } catch (cause) {
        if (generation !== generationRef.current) return;
        setError(cause instanceof Error ? cause.message : "Failed to load bundle.");
        setSession(null);
        disposeInstance();
        revokeObjectUrls();
        setLoading(false);
      }
    },
    [disposeInstance, revokeObjectUrls],
  );

  // Accept a handover from the unified workspace exactly once.
  useEffect(() => {
    if (consumedInitial.current || !initialFiles?.length) return;
    consumedInitial.current = true;
    void handleFiles(initialFiles);
  }, [handleFiles, initialFiles]);

  /* ------------------------------- controls ------------------------------ */

  const handleTogglePlay = useCallback(() => {
    const instance = instanceRef.current;
    if (!instance) return;
    if (instance.paused) {
      instance.play();
      setPlaying(true);
    } else {
      instance.pause();
      setPlaying(false);
    }
  }, []);

  const handleRestart = useCallback(() => {
    if (!selectedAnimation) return;
    applyAnimation(selectedAnimation, loop);
    setProgress(0);
  }, [applyAnimation, loop, selectedAnimation]);

  const handleScrub = useCallback((seconds: number) => {
    const instance = instanceRef.current;
    if (!instance) return;
    const track = getCurrentTrack(instance.animationState);
    if (track) {
      track.trackTime = seconds;
      setProgress(seconds);
    }
  }, []);

  const handleDebugChange = useCallback(
    (key: DebugFlagKey, value: boolean) => {
      setDebug((previous) => {
        const next = { ...previous, [key]: value };
        const instance = instanceRef.current;
        if (instance) instance.config.debug = next;
        return next;
      });
    },
    [],
  );

  const handleResetView = useCallback(() => {
    const instance = instanceRef.current;
    if (!instance) return;
    instance.setPanOffset(0, 0);
    instance.setViewportScale(1);
    setScale(1);
  }, []);

  /* --------------------------------- pan --------------------------------- */

  const handlePointerDown = useCallback((event: React.PointerEvent) => {
    const instance = instanceRef.current;
    if (!instance) return;
    const { x, y } = instance.getPanOffset();
    panRef.current = {
      active: true,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      baseX: x,
      baseY: y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }, []);

  const handlePointerMove = useCallback((event: React.PointerEvent) => {
    const state = panRef.current;
    const instance = instanceRef.current;
    if (!state.active || !instance || state.pointerId !== event.pointerId) return;
    // Screen-space drag maps to world-space pan inverted on X, direct on Y
    // because the WebGL camera's Y axis points up.
    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;
    instance.setPanOffset(state.baseX - dx, state.baseY + dy);
  }, []);

  const handlePointerUp = useCallback((event: React.PointerEvent) => {
    const state = panRef.current;
    if (state.pointerId === event.pointerId) {
      state.active = false;
      state.pointerId = null;
    }
  }, []);

  /* ------------------------------- timeline ------------------------------ */

  const playTimeline = useCallback(
    async (queue: TimelineClip[], trackUi: boolean) => {
      const instance = instanceRef.current;
      if (!instance || queue.length === 0) return;

      if (timelineAbortRef.current) timelineAbortRef.current.cancelled = true;
      const token = { cancelled: false };
      timelineAbortRef.current = token;

      instance.play();
      setPlaying(true);

      for (let i = 0; i < queue.length; i += 1) {
        if (token.cancelled) return;
        const clip = queue[i];
        if (trackUi) setActiveClipIndex(i);
        try {
          instance.setAnimation(clip.animationName, true);
          setMixDuration(
            getCurrentTrack(instance.animationState),
            Number.parseFloat(mixDuration) || 0,
          );
        } catch {
          continue;
        }
        await wait((Math.max(0.1, clip.duration) / Math.max(0.1, speed)) * 1000);
      }

      if (!token.cancelled && trackUi) setActiveClipIndex(-1);
    },
    [mixDuration, speed],
  );

  const handleAddClip = useCallback(
    (animationName: string) => {
      const instance = instanceRef.current;
      const clipDuration =
        getAnimationDuration(instance?.skeleton ?? null, animationName) || 1.5;
      setClips((previous) => {
        const next = [
          ...previous,
          {
            id: `${animationName}-${Date.now()}-${previous.length}`,
            animationName,
            duration: Number(clipDuration.toFixed(2)),
          },
        ];
        // Export target follows the timeline once clips exist.
        if (previous.length === 0) setExportMode("timeline_sequence");
        return next;
      });
    },
    [],
  );

  const handleRemoveClip = useCallback((id: string) => {
    setClips((previous) => {
      const next = previous.filter((clip) => clip.id !== id);
      if (next.length === 0) setExportMode("single_animation");
      return next;
    });
  }, []);

  const handleClipDurationChange = useCallback((id: string, value: number) => {
    setClips((previous) =>
      previous.map((clip) =>
        clip.id === id ? { ...clip, duration: Math.max(0.1, value) } : clip,
      ),
    );
  }, []);

  const handleClearTimeline = useCallback(() => {
    if (timelineAbortRef.current) timelineAbortRef.current.cancelled = true;
    setClips([]);
    setActiveClipIndex(-1);
    setExportMode("single_animation");
  }, []);

  /* -------------------------------- export ------------------------------- */

  const handleExport = useCallback(
    async (format: ExportFormat) => {
      const instance = instanceRef.current;
      if (!instance || exporting) return;

      const queue = exportMode === "timeline_sequence" ? clips : [];
      if (exportMode === "timeline_sequence" && queue.length === 0) {
        setError("Add at least one timeline clip before exporting a sequence.");
        return;
      }

      const canvas = instance.getCanvas();
      if (!canvas) {
        setError("Export canvas is unavailable.");
        return;
      }

      const singleDuration =
        getAnimationDuration(instance.skeleton, selectedAnimation) || duration || 1.5;
      const timelineDuration = queue.reduce(
        (sum, clip) => sum + Math.max(0.1, clip.duration),
        0,
      );
      const durationMs = Math.max(
        200,
        ((exportMode === "timeline_sequence"
          ? timelineDuration
          : Math.max(0.1, singleDuration)) /
          Math.max(0.1, speed)) *
          1000,
      );

      setExporting(format);
      setError("");

      try {
        // Restart from a clean playhead so the capture covers a full cycle.
        if (exportMode === "timeline_sequence") {
          void playTimeline(queue, false);
        } else if (selectedAnimation) {
          applyAnimation(selectedAnimation, false);
          instance.play();
        }

        if (format === "video") {
          const { blob, extension } = await exportVideo({
            source: canvas,
            durationMs,
            backgroundColor,
          });
          downloadBlob(blob, `spine-${exportMode}-${Date.now()}.${extension}`);
        } else {
          const blob = await exportGif({
            source: canvas,
            durationMs,
            backgroundColor,
          });
          downloadBlob(blob, `spine-${exportMode}-${Date.now()}.gif`);
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Export failed.");
      } finally {
        setExporting(null);
      }
    },
    [
      applyAnimation,
      backgroundColor,
      clips,
      duration,
      exportMode,
      exporting,
      playTimeline,
      selectedAnimation,
      speed,
    ],
  );

  /* -------------------------------- render ------------------------------- */

  return (
    <div className="flex flex-col gap-4">
      {!session && <Dropzone onFiles={handleFiles} busy={loading} />}

      {error && (
        <div
          role="alert"
          className="rounded-xl border px-4 py-3 text-[13px]"
          style={{
            borderColor: "var(--danger)",
            background: "color-mix(in srgb, var(--danger) 12%, transparent)",
            color: "var(--danger)",
          }}
        >
          {error}
        </div>
      )}

      {session && (
        <>
          <div className="flex flex-col gap-4 lg:flex-row">
            <ControlPanel
              session={session}
              animations={animations}
              skins={skins}
              selectedAnimation={selectedAnimation}
              selectedSkin={selectedSkin}
              scale={scale}
              premultipliedAlpha={premultipliedAlpha}
              gridEnabled={gridEnabled}
              backgroundColor={backgroundColor}
              mixDuration={mixDuration}
              debug={debug}
              onAnimationChange={(value) => {
                setSelectedAnimation(value);
                applyAnimation(value, loop);
                setProgress(0);
              }}
              onSkinChange={(value) => {
                setSelectedSkin(value);
                const instance = instanceRef.current;
                const skeleton = instance?.skeleton;
                if (skeleton?.setSkinByName) {
                  try {
                    skeleton.setSkinByName(value);
                    skeleton.setSlotsToSetupPose?.();
                    if (selectedAnimation) applyAnimation(selectedAnimation, loop);
                  } catch (cause) {
                    setError(
                      cause instanceof Error ? cause.message : String(cause),
                    );
                  }
                }
              }}
              onScaleChange={(value) => {
                const next = clampScale(value);
                setScale(next);
                instanceRef.current?.setViewportScale(next);
              }}
              onPremultipliedAlphaChange={(value) => {
                setPremultipliedAlpha(value);
                instanceRef.current?.setPremultipliedAlpha(value);
              }}
              onGridChange={(value) => {
                setGridEnabled(value);
                instanceRef.current?.setGridEnabled(value);
              }}
              onBackgroundChange={(value) => {
                const next = normalizeHexColor(value);
                setBackgroundColor(next);
                instanceRef.current?.setBackgroundColor(next);
              }}
              onMixDurationChange={(value) => {
                setMixDurationInput(value);
                const parsed = Number.parseFloat(value);
                setMixDuration(
                  getCurrentTrack(instanceRef.current?.animationState ?? null),
                  Number.isFinite(parsed) ? Math.max(0, parsed) : 0.02,
                );
              }}
              onDebugChange={handleDebugChange}
              onResetView={handleResetView}
            />

            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <div
                ref={stageRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="relative aspect-[4/3] w-full touch-none overflow-hidden rounded-2xl border"
                style={{
                  borderColor: "var(--section-border)",
                  cursor: "grab",
                }}
              />
              <PlaybackBar
                playing={playing}
                loop={loop}
                speed={speed}
                progress={progress}
                duration={duration}
                exportMode={exportMode}
                exporting={exporting}
                canExportTimeline={clips.length > 0}
                onTogglePlay={handleTogglePlay}
                onLoopChange={(value) => {
                  setLoop(value);
                  if (selectedAnimation) applyAnimation(selectedAnimation, value);
                }}
                onSpeedChange={(value) => {
                  setSpeed(value);
                  const instance = instanceRef.current;
                  if (instance) instance.speed = value;
                }}
                onScrub={handleScrub}
                onRestart={handleRestart}
                onExportModeChange={setExportMode}
                onExport={handleExport}
              />
            </div>
          </div>

          <TimelinePanel
            clips={clips}
            animations={animations}
            playing={activeClipIndex >= 0}
            activeClipIndex={activeClipIndex}
            onAdd={handleAddClip}
            onRemove={handleRemoveClip}
            onDurationChange={handleClipDurationChange}
            onClear={handleClearTimeline}
            onPlay={() => void playTimeline(clips, true)}
          />

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                generationRef.current += 1;
                if (timelineAbortRef.current) {
                  timelineAbortRef.current.cancelled = true;
                }
                disposeInstance();
                revokeObjectUrls();
                setSession(null);
                setError("");
              }}
              className="h-10 rounded-lg border px-4 text-[13px] font-medium"
              style={{
                borderColor: "var(--section-border-strong)",
                background: "var(--section-child-surface)",
              }}
            >
              Load another bundle
            </button>
          </div>
        </>
      )}
    </div>
  );
}
