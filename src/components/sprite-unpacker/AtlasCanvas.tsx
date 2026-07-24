"use client";

import { useCallback, useRef, useState } from "react";

import type { AtlasPage, SpriteFrame, UnpackMode } from "@/lib/sprite-unpacker/types";

interface AtlasCanvasProps {
  page: AtlasPage;
  frames: SpriteFrame[];
  zoom: number;
  mode: UnpackMode;
  selectedFrame: string | null;
  showDebug: boolean;
  onSelectFrame: (name: string | null) => void;
  onAddManualFrame: (rect: {
    x: number;
    y: number;
    width: number;
    height: number;
  }) => void;
  onDeleteFrame: (name: string) => void;
}

interface DragState {
  active: boolean;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
}

const EMPTY_DRAG: DragState = {
  active: false,
  startX: 0,
  startY: 0,
  currentX: 0,
  currentY: 0,
};

/**
 * Renders the atlas page at the chosen zoom with frame boxes overlaid.
 *
 * The image is drawn with `image-rendering: pixelated` so zoomed-in pixel art
 * stays crisp, and every overlay is positioned in atlas pixel space scaled by
 * the zoom factor — keeping one coordinate system avoids drift between the
 * boxes and the underlying pixels.
 */
export function AtlasCanvas(props: AtlasCanvasProps) {
  const {
    page,
    frames,
    zoom,
    mode,
    selectedFrame,
    showDebug,
  } = props;

  const surfaceRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState>(EMPTY_DRAG);

  const scale = zoom / 100;

  /** Converts a pointer event to atlas pixel coordinates. */
  const toAtlasPoint = useCallback(
    (event: React.PointerEvent): { x: number; y: number } => {
      const surface = surfaceRef.current;
      if (!surface) return { x: 0, y: 0 };
      const bounds = surface.getBoundingClientRect();
      return {
        x: Math.round((event.clientX - bounds.left) / scale),
        y: Math.round((event.clientY - bounds.top) / scale),
      };
    },
    [scale],
  );

  const handlePointerDown = useCallback(
    (event: React.PointerEvent) => {
      if (mode !== "manual") return;
      const point = toAtlasPoint(event);
      setDrag({
        active: true,
        startX: point.x,
        startY: point.y,
        currentX: point.x,
        currentY: point.y,
      });
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [mode, toAtlasPoint],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent) => {
      if (!drag.active) return;
      const point = toAtlasPoint(event);
      setDrag((previous) => ({
        ...previous,
        currentX: point.x,
        currentY: point.y,
      }));
    },
    [drag.active, toAtlasPoint],
  );

  const handlePointerUp = useCallback(() => {
    if (!drag.active) return;

    const x = Math.max(0, Math.min(drag.startX, drag.currentX));
    const y = Math.max(0, Math.min(drag.startY, drag.currentY));
    const width = Math.min(page.width - x, Math.abs(drag.currentX - drag.startX));
    const height = Math.min(page.height - y, Math.abs(drag.currentY - drag.startY));

    // Ignore stray clicks that produce a degenerate selection.
    if (width >= 2 && height >= 2) {
      props.onAddManualFrame({ x, y, width, height });
    }
    setDrag(EMPTY_DRAG);
  }, [drag, page.height, page.width, props]);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (
        (event.key === "Delete" || event.key === "Backspace") &&
        selectedFrame
      ) {
        event.preventDefault();
        props.onDeleteFrame(selectedFrame);
      }
    },
    [props, selectedFrame],
  );

  const dragRect = drag.active
    ? {
        left: Math.min(drag.startX, drag.currentX) * scale,
        top: Math.min(drag.startY, drag.currentY) * scale,
        width: Math.abs(drag.currentX - drag.startX) * scale,
        height: Math.abs(drag.currentY - drag.startY) * scale,
      }
    : null;

  return (
    <div
      className="relative w-full overflow-auto rounded-2xl border"
      style={{
        borderColor: "var(--section-border)",
        background: "var(--section-child-surface-soft)",
        maxHeight: "70vh",
      }}
      tabIndex={0}
      onKeyDown={handleKeyDown}
    >
      <div className="inline-block p-4">
        <div
          ref={surfaceRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative select-none"
          style={{
            width: page.width * scale,
            height: page.height * scale,
            cursor: mode === "manual" ? "crosshair" : "default",
            // Checkerboard makes transparent regions obvious.
            backgroundImage:
              "linear-gradient(45deg, rgba(148,163,184,0.16) 25%, transparent 25%, transparent 75%, rgba(148,163,184,0.16) 75%), linear-gradient(45deg, rgba(148,163,184,0.16) 25%, transparent 25%, transparent 75%, rgba(148,163,184,0.16) 75%)",
            backgroundSize: "16px 16px",
            backgroundPosition: "0 0, 8px 8px",
            touchAction: mode === "manual" ? "none" : "auto",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={page.previewUrl}
            alt={page.name}
            draggable={false}
            style={{
              width: page.width * scale,
              height: page.height * scale,
              imageRendering: "pixelated",
              display: "block",
            }}
          />

          {frames.map((frame) => {
            const active = frame.name === selectedFrame;
            return (
              <button
                key={frame.name}
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  props.onSelectFrame(active ? null : frame.name);
                }}
                className="absolute"
                style={{
                  left: frame.x * scale,
                  top: frame.y * scale,
                  width: frame.width * scale,
                  height: frame.height * scale,
                  border: `1px solid ${
                    active ? "var(--primary)" : "rgba(56,189,248,0.55)"
                  }`,
                  background: active
                    ? "color-mix(in srgb, var(--primary) 22%, transparent)"
                    : "transparent",
                  boxShadow: active
                    ? "0 0 0 1px color-mix(in srgb, var(--primary) 60%, transparent)"
                    : "none",
                  padding: 0,
                }}
                title={`${frame.name} — ${frame.width}×${frame.height}${
                  frame.rotated ? " (rotated)" : ""
                }`}
              >
                {showDebug && frame.rotated && (
                  <span
                    className="absolute left-0 top-0 px-0.5 text-[9px] leading-tight text-white"
                    style={{ background: "var(--accent)" }}
                  >
                    R
                  </span>
                )}
                {showDebug && frame.trimmed && (
                  <span
                    className="absolute right-0 top-0 px-0.5 text-[9px] leading-tight text-white"
                    style={{ background: "var(--warm, #d97706)" }}
                  >
                    T
                  </span>
                )}
              </button>
            );
          })}

          {dragRect && (
            <div
              className="pointer-events-none absolute"
              style={{
                ...dragRect,
                border: "1px dashed var(--primary)",
                background:
                  "color-mix(in srgb, var(--primary) 18%, transparent)",
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
