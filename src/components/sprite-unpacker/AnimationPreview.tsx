"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import type { AtlasPage, SpriteFrame } from "@/lib/sprite-unpacker/types";
import { pageMatches } from "@/lib/sprite-unpacker/frame";

interface AnimationPreviewProps {
  pages: AtlasPage[];
  frames: SpriteFrame[];
  onClose: () => void;
}

const MIN_FPS = 1;
const MAX_FPS = 30;
const DEFAULT_FPS = 12;

/**
 * Cycles the frame list as a flipbook.
 *
 * Each frame is shown by offsetting a full-size atlas image inside a clipping
 * window — cheaper than re-encoding every frame, and it stays in sync with
 * manual edits for free.
 */
export function AnimationPreview({ pages, frames, onClose }: AnimationPreviewProps) {
  const [fps, setFps] = useState(DEFAULT_FPS);
  const [playing, setPlaying] = useState(true);
  const [index, setIndex] = useState(0);
  const timerRef = useRef<number | null>(null);

  const clampedFps = Math.max(MIN_FPS, Math.min(MAX_FPS, fps));

  useEffect(() => {
    if (!playing || frames.length === 0) return;
    timerRef.current = window.setInterval(() => {
      setIndex((previous) => (previous + 1) % frames.length);
    }, 1000 / clampedFps);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      timerRef.current = null;
    };
  }, [clampedFps, frames.length, playing]);

  // Frames can be removed while playing; keep the cursor in range.
  useEffect(() => {
    if (index >= frames.length) setIndex(0);
  }, [frames.length, index]);

  const frame = frames.length ? frames[index % frames.length] : null;

  const page = useMemo(() => {
    if (!frame) return null;
    if (!frame.atlasPage) return pages[0] ?? null;
    return pages.find((candidate) => pageMatches(frame.atlasPage, candidate.name)) ?? pages[0] ?? null;
  }, [frame, pages]);

  // Fit the frame into the preview box, capped so tiny sprites stay legible.
  const scale = useMemo(() => {
    if (!frame) return 1;
    const box = 220;
    return Math.max(
      0.5,
      Math.min(0.92 * Math.min(box / Math.max(frame.width, 1), box / Math.max(frame.height, 1)), 8),
    );
  }, [frame]);

  return (
    <div
      className="rounded-2xl border p-4"
      style={{
        borderColor: "var(--section-border)",
        background: "var(--section-child-surface-soft)",
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold">Animation preview</h3>
        <button
          type="button"
          onClick={onClose}
          className="h-8 rounded-lg border px-3 text-[12px]"
          style={{
            borderColor: "var(--section-border-strong)",
            background: "var(--section-child-surface)",
          }}
        >
          Hide
        </button>
      </div>

      <div
        className="mt-3 grid place-items-center overflow-hidden rounded-xl"
        style={{
          height: 240,
          background: "var(--section-child-surface)",
          backgroundImage:
            "linear-gradient(45deg, rgba(148,163,184,0.14) 25%, transparent 25%, transparent 75%, rgba(148,163,184,0.14) 75%), linear-gradient(45deg, rgba(148,163,184,0.14) 25%, transparent 25%, transparent 75%, rgba(148,163,184,0.14) 75%)",
          backgroundSize: "16px 16px",
          backgroundPosition: "0 0, 8px 8px",
        }}
      >
        {frame && page ? (
          <div
            style={{
              width: frame.width * scale,
              height: frame.height * scale,
              overflow: "hidden",
              position: "relative",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={page.previewUrl}
              alt={frame.name}
              draggable={false}
              style={{
                position: "absolute",
                left: -frame.x * scale,
                top: -frame.y * scale,
                width: page.width * scale,
                height: page.height * scale,
                imageRendering: "pixelated",
                maxWidth: "none",
              }}
            />
          </div>
        ) : (
          <p className="text-[13px] text-[var(--text-muted)]">No frames to preview.</p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setPlaying((value) => !value)}
          className="h-9 min-w-[72px] rounded-lg text-[13px] font-medium text-white"
          style={{ background: "var(--primary)" }}
        >
          {playing ? "Pause" : "Play"}
        </button>
        <label className="flex items-center gap-2 text-[13px]">
          <span className="text-[var(--text-muted)]">FPS</span>
          <input
            type="number"
            min={MIN_FPS}
            max={MAX_FPS}
            value={fps}
            onChange={(event) => setFps(Number(event.target.value))}
            className="h-9 w-20 rounded-lg border px-2 text-[13px]"
            style={{
              borderColor: "var(--section-border-strong)",
              background: "var(--section-child-surface)",
              color: "var(--foreground)",
            }}
          />
        </label>
        <span className="font-mono text-[12px] tabular-nums text-[var(--text-muted)]">
          {frames.length ? `${(index % frames.length) + 1} / ${frames.length}` : "0 / 0"}
        </span>
        {frame && (
          <span className="truncate text-[12px] text-[var(--text-muted)]" title={frame.name}>
            {frame.name}
          </span>
        )}
      </div>
    </div>
  );
}
