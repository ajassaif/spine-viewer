"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { autoDetectFrames } from "@/lib/sprite-unpacker/auto-detect";
import { loadImageSource } from "@/lib/sprite-unpacker/canvas";
import { exportIndividualFiles, exportZip } from "@/lib/sprite-unpacker/exporter";
import { extractSprites } from "@/lib/sprite-unpacker/extractor";
import { dedupeFrameNames, normalizeFrame, pageMatches } from "@/lib/sprite-unpacker/frame";
import { sliceGrid } from "@/lib/sprite-unpacker/grid";
import { detectConfigFormat, parseAtlasConfigFile } from "@/lib/sprite-unpacker/parsers";
import {
  CONFIG_EXTENSIONS,
  IMAGE_EXTENSIONS,
  type AtlasPage,
  type SpriteFrame,
  type UnpackMode,
} from "@/lib/sprite-unpacker/types";

import { AnimationPreview } from "./AnimationPreview";
import { AtlasCanvas } from "./AtlasCanvas";
import { UnpackerControls, type GridSettings } from "./UnpackerControls";

const DEFAULT_GRID: GridSettings = {
  cellWidth: "32",
  cellHeight: "32",
  offsetX: "0",
  offsetY: "0",
  gapX: "0",
  gapY: "0",
  square: true,
};

const IMAGE_ACCEPT = IMAGE_EXTENSIONS.map((e) => `.${e}`).join(",");
const CONFIG_ACCEPT = CONFIG_EXTENSIONS.map((e) => `.${e}`).join(",");

function extensionOf(file: File): string {
  const dot = file.name.lastIndexOf(".");
  return dot === -1 ? "" : file.name.slice(dot + 1).toLowerCase();
}

function toInt(value: string, fallback: number): number {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export interface SpriteSheetUnpackerToolProps {
  /**
   * Files handed over by the unified workspace. Optional so the standalone
   * page keeps working unchanged.
   */
  initialFiles?: File[];
}

export function SpriteSheetUnpackerTool({
  initialFiles,
}: SpriteSheetUnpackerToolProps = {}) {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const configInputRef = useRef<HTMLInputElement>(null);
  const pagesRef = useRef<AtlasPage[]>([]);
  const consumedInitial = useRef(false);

  const [pages, setPages] = useState<AtlasPage[]>([]);
  const [activePageName, setActivePageName] = useState("");
  const [mode, setMode] = useState<UnpackMode>("config");
  const [frames, setFrames] = useState<SpriteFrame[]>([]);
  const [manualFrames, setManualFrames] = useState<SpriteFrame[]>([]);
  const [selectedFrame, setSelectedFrame] = useState<string | null>(null);

  const [configName, setConfigName] = useState<string | null>(null);
  const [configFormat, setConfigFormat] = useState<string | null>(null);
  const [configFrames, setConfigFrames] = useState<SpriteFrame[]>([]);

  const [grid, setGrid] = useState<GridSettings>(DEFAULT_GRID);
  const [zoom, setZoom] = useState(100);
  const [showDebug, setShowDebug] = useState(false);
  const [showAnimation, setShowAnimation] = useState(false);
  const [zipOutput, setZipOutput] = useState(true);

  const [confidence, setConfidence] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [dragging, setDragging] = useState(false);

  // Keep a ref of pages so the unmount cleanup can revoke without re-running.
  useEffect(() => {
    pagesRef.current = pages;
  }, [pages]);

  useEffect(
    () => () => {
      for (const page of pagesRef.current) URL.revokeObjectURL(page.previewUrl);
    },
    [],
  );

  /* ----------------------------- file intake ----------------------------- */

  const addFiles = useCallback(async (incoming: File[]) => {
    setError("");
    const images = incoming.filter((file) =>
      (IMAGE_EXTENSIONS as readonly string[]).includes(extensionOf(file)),
    );
    const configs = incoming.filter((file) =>
      (CONFIG_EXTENSIONS as readonly string[]).includes(extensionOf(file)),
    );

    if (images.length) {
      const loaded: AtlasPage[] = [];
      for (const file of images) {
        try {
          const image = await loadImageSource(file);
          loaded.push({
            id: `${file.name}-${file.size}-${file.lastModified}`,
            file,
            name: file.name,
            width: image.width,
            height: image.height,
            previewUrl: URL.createObjectURL(file),
          });
          image.dispose();
        } catch {
          setError(`Could not decode ${file.name}.`);
        }
      }

      setPages((previous) => {
        const byId = new Map(previous.map((page) => [page.id, page]));
        for (const page of loaded) {
          if (byId.has(page.id)) {
            URL.revokeObjectURL(page.previewUrl);
            continue;
          }
          byId.set(page.id, page);
        }
        const next = [...byId.values()];
        setActivePageName((current) => current || next[0]?.name || "");
        return next;
      });
    }

    if (configs.length) {
      const file = configs[0];
      try {
        const text = await file.text();
        const parsed = parseAtlasConfigFile(file.name, text);
        setConfigName(file.name);
        setConfigFormat(detectConfigFormat(file.name, text));
        setConfigFrames(parsed.frames);
        setWarnings(parsed.warnings);
        setMode("config");
      } catch (cause) {
        setError(
          cause instanceof Error ? cause.message : "Could not parse the config file.",
        );
      }
    }
  }, []);

  // Accept a handover from the unified workspace exactly once.
  useEffect(() => {
    if (consumedInitial.current || !initialFiles?.length) return;
    consumedInitial.current = true;
    void addFiles(initialFiles);
  }, [addFiles, initialFiles]);

  /* --------------------------- frame computation -------------------------- */

  const activePage = useMemo(
    () => pages.find((page) => page.name === activePageName) ?? pages[0] ?? null,
    [activePageName, pages],
  );

  useEffect(() => {
    let cancelled = false;

    const compute = async (): Promise<void> => {
      if (!pages.length) {
        setFrames([]);
        setConfidence(null);
        return;
      }

      setBusy(true);
      setProgress(20);
      try {
        if (mode === "config") {
          setConfidence(null);
          if (!configFrames.length) {
            setFrames([]);
            return;
          }
          // Config frames without a page reference belong to the only page.
          setFrames(
            configFrames.map((frame) =>
              frame.atlasPage || pages.length > 1
                ? frame
                : { ...frame, atlasPage: pages[0].name },
            ),
          );
          return;
        }

        if (mode === "manual") {
          setConfidence(null);
          setFrames(manualFrames);
          return;
        }

        if (mode === "grid") {
          setConfidence(null);
          const cellWidth = grid.square
            ? toInt(grid.cellWidth, 32)
            : toInt(grid.cellWidth, 32);
          const cellHeight = grid.square
            ? toInt(grid.cellWidth, 32)
            : toInt(grid.cellHeight, 32);

          const sliced = pages.flatMap((page) =>
            sliceGrid({
              atlasWidth: page.width,
              atlasHeight: page.height,
              cellWidth,
              cellHeight,
              offsetX: toInt(grid.offsetX, 0),
              offsetY: toInt(grid.offsetY, 0),
              gapX: toInt(grid.gapX, 0),
              gapY: toInt(grid.gapY, 0),
            }).map((frame) => ({
              ...frame,
              atlasPage: page.name,
              name:
                pages.length > 1
                  ? `${frame.name}-${page.name.replace(/\.[^.]+$/u, "")}`
                  : frame.name,
            })),
          );
          if (!cancelled) setFrames(dedupeFrameNames(sliced));
          return;
        }

        // Auto detect — run per page so multipack sheets each get scanned.
        const collected: SpriteFrame[] = [];
        const notes: string[] = [];
        let worst: string | null = null;
        const rank = { high: 3, medium: 2, low: 1 } as const;

        for (const page of pages) {
          const result = await autoDetectFrames(page.file);
          if (cancelled) return;
          notes.push(...result.warnings);
          if (
            !worst ||
            rank[result.confidence] < rank[worst as keyof typeof rank]
          ) {
            worst = result.confidence;
          }
          collected.push(
            ...result.frames.map((frame) => ({
              ...frame,
              atlasPage: page.name,
              name:
                pages.length > 1
                  ? `${frame.name}-${page.name.replace(/\.[^.]+$/u, "")}`
                  : frame.name,
            })),
          );
        }

        if (!cancelled) {
          setFrames(dedupeFrameNames(collected));
          setConfidence(worst);
          setWarnings(notes);
        }
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Analysis failed.");
          setFrames([]);
        }
      } finally {
        if (!cancelled) {
          setBusy(false);
          setProgress(0);
        }
      }
    };

    void compute();
    return () => {
      cancelled = true;
    };
  }, [configFrames, grid, manualFrames, mode, pages]);

  /* ------------------------------- actions ------------------------------- */

  const visibleFrames = useMemo(() => {
    if (!activePage) return frames;
    return frames.filter(
      (frame) => !frame.atlasPage || pageMatches(frame.atlasPage, activePage.name),
    );
  }, [activePage, frames]);

  const handleAddManualFrame = useCallback(
    (rect: { x: number; y: number; width: number; height: number }) => {
      if (!activePage) return;
      setManualFrames((previous) => {
        const frame = normalizeFrame(
          `manual-${String(previous.length + 1).padStart(3, "0")}`,
          {
            atlasPage: activePage.name,
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            rotated: false,
            trimmed: false,
            sourceX: 0,
            sourceY: 0,
            sourceWidth: rect.width,
            sourceHeight: rect.height,
            trimmedWidth: rect.width,
            trimmedHeight: rect.height,
          },
        );
        return [...previous, frame];
      });
    },
    [activePage],
  );

  const handleDeleteFrame = useCallback(
    (name: string) => {
      setSelectedFrame((current) => (current === name ? null : current));
      if (mode === "manual") {
        setManualFrames((previous) => previous.filter((f) => f.name !== name));
      } else {
        setFrames((previous) => previous.filter((f) => f.name !== name));
      }
    },
    [mode],
  );

  const handleFileInput = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.target.files ?? []);
      if (files.length) void addFiles(files);
      event.currentTarget.value = "";
    },
    [addFiles],
  );

  const handleExport = useCallback(async () => {
    if (!frames.length || busy) return;
    setBusy(true);
    setError("");
    setProgress(5);

    try {
      const result = await extractSprites(pages, frames, (done, total) => {
        setProgress(5 + Math.round((done / Math.max(1, total)) * 53));
      });

      if (!result.files.length) {
        setError("No sprites could be extracted from the current frame list.");
        setWarnings((previous) => [...previous, ...result.warnings]);
        return;
      }

      if (zipOutput) {
        await exportZip(
          result.files,
          { mode, pages, frames, warnings: [...warnings, ...result.warnings] },
          "sprite-sheet-unpacker.zip",
          (percent) => setProgress(58 + Math.round(percent * 0.42)),
        );
      } else {
        exportIndividualFiles(result.files, (percent) =>
          setProgress(58 + Math.round(percent * 0.42)),
        );
      }

      if (result.warnings.length) {
        setWarnings((previous) => [...previous, ...result.warnings]);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Export failed.");
    } finally {
      setBusy(false);
      setProgress(0);
    }
  }, [busy, frames, mode, pages, warnings, zipOutput]);

  const reset = useCallback(() => {
    for (const page of pagesRef.current) URL.revokeObjectURL(page.previewUrl);
    setPages([]);
    setActivePageName("");
    setFrames([]);
    setManualFrames([]);
    setConfigFrames([]);
    setConfigName(null);
    setConfigFormat(null);
    setSelectedFrame(null);
    setWarnings([]);
    setError("");
    setConfidence(null);
    setGrid(DEFAULT_GRID);
    setMode("config");
  }, []);

  /* -------------------------------- render ------------------------------- */

  if (!pages.length) {
    return (
      <div className="flex flex-col gap-4">
        {error && <ErrorBanner message={error} />}
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const files = Array.from(event.dataTransfer.files ?? []);
            if (files.length) void addFiles(files);
          }}
          className="rounded-2xl border-2 border-dashed p-8 text-center transition-colors sm:p-12"
          style={{
            borderColor: dragging ? "var(--primary)" : "var(--section-border-strong)",
            background: dragging
              ? "var(--primary-soft)"
              : "var(--section-child-surface-soft)",
          }}
        >
          <h2 className="text-[20px] font-semibold sm:text-[24px]">
            Add atlas images and an optional config
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-[14px] text-[var(--text-muted)]">
            Unpack sprite atlas sheets into individual PNG sprites with config
            parsing, auto-detect, manual recovery, and grid slicing.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="h-11 rounded-[18px] px-6 text-[14px] font-medium text-white transition-opacity hover:opacity-90"
              style={{ background: "var(--primary)" }}
            >
              Select Atlas Images
            </button>
            <button
              type="button"
              onClick={() => {
                const input = folderInputRef.current;
                if (!input) return;
                input.setAttribute("webkitdirectory", "");
                input.setAttribute("directory", "");
                input.click();
              }}
              className="h-11 rounded-[18px] border px-6 text-[14px] font-medium"
              style={{
                borderColor: "var(--section-border-strong)",
                background: "var(--section-child-surface)",
              }}
            >
              Select Folder
            </button>
          </div>

          <ul className="mx-auto mt-8 grid max-w-3xl gap-2 text-left sm:grid-cols-2">
            {[
              "Runs fully in your browser so atlas images stay on your device.",
              "Config parsing plus auto-detect, manual recovery, and grid fallback.",
              "Handles multipack pages, trim metadata, rotation, and pivots.",
              "Exports one PNG per frame with a frames.json manifest.",
            ].map((item) => (
              <li key={item} className="flex gap-2 text-[13px] text-[var(--text-muted)]">
                <span style={{ color: "var(--primary)" }} aria-hidden>
                  ✓
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <HiddenInputs
          imageRef={imageInputRef}
          folderRef={folderInputRef}
          configRef={configInputRef}
          onChange={handleFileInput}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {error && <ErrorBanner message={error} />}

      <div className="flex flex-col gap-4 lg:flex-row">
        <UnpackerControls
          mode={mode}
          onModeChange={setMode}
          grid={grid}
          onGridChange={(patch) => setGrid((previous) => ({ ...previous, ...patch }))}
          zoom={zoom}
          onZoomChange={setZoom}
          configName={configName}
          configFormat={configFormat}
          onPickConfig={() => configInputRef.current?.click()}
          onClearConfig={() => {
            setConfigName(null);
            setConfigFormat(null);
            setConfigFrames([]);
          }}
          frameCount={frames.length}
          confidence={confidence}
          showDebug={showDebug}
          onShowDebugChange={setShowDebug}
          showAnimation={showAnimation}
          onShowAnimationChange={setShowAnimation}
          zipOutput={zipOutput}
          onZipOutputChange={setZipOutput}
        />

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          {pages.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {pages.map((page) => {
                const active = page.name === activePage?.name;
                return (
                  <button
                    key={page.id}
                    type="button"
                    onClick={() => setActivePageName(page.name)}
                    className="h-8 rounded-lg px-3 text-[12px] font-medium transition-colors"
                    style={
                      active
                        ? { background: "var(--primary)", color: "#fff" }
                        : {
                            background: "var(--section-child-surface)",
                            color: "var(--text-muted)",
                          }
                    }
                  >
                    {page.name}
                  </button>
                );
              })}
            </div>
          )}

          {activePage && (
            <AtlasCanvas
              page={activePage}
              frames={visibleFrames}
              zoom={zoom}
              mode={mode}
              selectedFrame={selectedFrame}
              showDebug={showDebug}
              onSelectFrame={setSelectedFrame}
              onAddManualFrame={handleAddManualFrame}
              onDeleteFrame={handleDeleteFrame}
            />
          )}

          <div
            className="flex flex-wrap items-center gap-3 rounded-2xl border p-3"
            style={{
              borderColor: "var(--section-border)",
              background: "var(--section-child-surface-soft)",
            }}
          >
            <span className="text-[13px] text-[var(--text-muted)]">
              {activePage?.width ?? 0} × {activePage?.height ?? 0} · {frames.length}{" "}
              {frames.length === 1 ? "frame" : "frames"}
            </span>

            {busy && progress > 0 && (
              <span className="font-mono text-[12px] tabular-nums text-[var(--primary)]">
                {progress}%
              </span>
            )}

            <div className="ml-auto flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={reset}
                className="h-9 rounded-lg border px-3 text-[13px] font-medium"
                style={{
                  borderColor: "var(--section-border-strong)",
                  background: "var(--section-child-surface)",
                }}
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="h-9 rounded-lg border px-3 text-[13px] font-medium"
                style={{
                  borderColor: "var(--section-border-strong)",
                  background: "var(--section-child-surface)",
                }}
              >
                Add pages
              </button>
              <button
                type="button"
                disabled={!frames.length || busy}
                onClick={() => void handleExport()}
                className="h-9 rounded-lg px-4 text-[13px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{ background: "var(--primary)" }}
              >
                {busy ? "Working…" : zipOutput ? "Export ZIP" : "Export PNGs"}
              </button>
            </div>
          </div>

          {showAnimation && (
            <AnimationPreview
              pages={pages}
              frames={visibleFrames}
              onClose={() => setShowAnimation(false)}
            />
          )}

          {warnings.length > 0 && (
            <ul
              className="rounded-2xl border p-3 text-[12px]"
              style={{
                borderColor: "var(--section-border)",
                background: "var(--section-child-surface-soft)",
                color: "var(--text-muted)",
              }}
            >
              {warnings.slice(0, 8).map((warning, index) => (
                <li key={`${warning}-${index}`}>• {warning}</li>
              ))}
              {warnings.length > 8 && <li>• …and {warnings.length - 8} more</li>}
            </ul>
          )}
        </div>
      </div>

      <HiddenInputs
        imageRef={imageInputRef}
        folderRef={folderInputRef}
        configRef={configInputRef}
        onChange={handleFileInput}
      />
    </div>
  );
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-xl border px-4 py-3 text-[13px]"
      style={{
        borderColor: "var(--danger)",
        background: "color-mix(in srgb, var(--danger) 12%, transparent)",
        color: "var(--danger)",
      }}
    >
      {message}
    </div>
  );
}

function HiddenInputs({
  imageRef,
  folderRef,
  configRef,
  onChange,
}: {
  imageRef: React.RefObject<HTMLInputElement | null>;
  folderRef: React.RefObject<HTMLInputElement | null>;
  configRef: React.RefObject<HTMLInputElement | null>;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <>
      <input
        ref={imageRef}
        type="file"
        multiple
        hidden
        accept={IMAGE_ACCEPT}
        onChange={onChange}
      />
      <input ref={folderRef} type="file" multiple hidden onChange={onChange} />
      <input
        ref={configRef}
        type="file"
        hidden
        accept={CONFIG_ACCEPT}
        onChange={onChange}
      />
    </>
  );
}
