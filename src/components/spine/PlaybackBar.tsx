"use client";

import type { ExportFormat, ExportMode } from "@/lib/spine/types";

export function formatSeconds(value: number): string {
  return !Number.isFinite(value) || value < 0 ? "0.00s" : `${value.toFixed(2)}s`;
}

const SPEEDS = [0.25, 0.5, 1, 1.5, 2];

interface PlaybackBarProps {
  playing: boolean;
  loop: boolean;
  speed: number;
  progress: number;
  duration: number;
  exportMode: ExportMode;
  exporting: ExportFormat | null;
  canExportTimeline: boolean;
  onTogglePlay: () => void;
  onLoopChange: (value: boolean) => void;
  onSpeedChange: (value: number) => void;
  onScrub: (seconds: number) => void;
  onRestart: () => void;
  onExportModeChange: (mode: ExportMode) => void;
  onExport: (format: ExportFormat) => void;
}

const buttonBase =
  "h-9 rounded-lg px-3 text-[13px] font-medium transition-colors disabled:opacity-50";

export function PlaybackBar(props: PlaybackBarProps) {
  const {
    playing,
    loop,
    speed,
    progress,
    duration,
    exportMode,
    exporting,
    canExportTimeline,
  } = props;

  const outlineStyle = {
    borderColor: "var(--section-border-strong)",
    background: "var(--section-child-surface)",
  };

  return (
    <div
      className="flex flex-col gap-3 rounded-2xl border p-3"
      style={{
        borderColor: "var(--section-border)",
        background: "var(--section-child-surface-soft)",
      }}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={props.onTogglePlay}
          className={`${buttonBase} min-w-[76px] text-white`}
          style={{ background: "var(--primary)" }}
        >
          {playing ? "Pause" : "Play"}
        </button>
        <button
          type="button"
          onClick={props.onRestart}
          className={`${buttonBase} border`}
          style={outlineStyle}
        >
          Restart
        </button>

        <input
          type="range"
          min={0}
          max={Math.max(0.01, duration)}
          step={0.01}
          value={Math.min(progress, duration)}
          onChange={(event) => props.onScrub(Number(event.target.value))}
          className="min-w-0 flex-1"
          aria-label="Animation progress"
        />
        <span className="shrink-0 font-mono text-[12px] tabular-nums text-[var(--text-muted)]">
          {formatSeconds(progress)} / {formatSeconds(duration)}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-[13px]">
          <input
            type="checkbox"
            checked={loop}
            onChange={(event) => props.onLoopChange(event.target.checked)}
          />
          Loop
        </label>

        <div className="flex items-center gap-1">
          <span className="text-[13px] text-[var(--text-muted)]">Speed</span>
          {SPEEDS.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => props.onSpeedChange(value)}
              className="h-7 rounded-md px-2 text-[12px] font-medium transition-colors"
              style={
                speed === value
                  ? { background: "var(--primary)", color: "#fff" }
                  : {
                      background: "var(--section-child-surface)",
                      color: "var(--text-muted)",
                    }
              }
            >
              {value}×
            </button>
          ))}
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <select
            value={exportMode}
            onChange={(event) =>
              props.onExportModeChange(event.target.value as ExportMode)
            }
            className="h-9 rounded-lg border px-2 text-[13px]"
            style={{ ...outlineStyle, color: "var(--foreground)" }}
          >
            <option value="single_animation">Single animation</option>
            <option value="timeline_sequence" disabled={!canExportTimeline}>
              Timeline sequence
            </option>
          </select>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => props.onExport("gif")}
            className={`${buttonBase} border`}
            style={outlineStyle}
          >
            {exporting === "gif" ? "Encoding…" : "Export GIF"}
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => props.onExport("video")}
            className={`${buttonBase} border`}
            style={outlineStyle}
          >
            {exporting === "video" ? "Recording…" : "Export video"}
          </button>
        </div>
      </div>
    </div>
  );
}
