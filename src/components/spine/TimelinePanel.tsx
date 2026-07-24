"use client";

import type { TimelineClip } from "@/lib/spine/types";
import { formatSeconds } from "./PlaybackBar";

interface TimelinePanelProps {
  clips: TimelineClip[];
  animations: string[];
  playing: boolean;
  activeClipIndex: number;
  onAdd: (animationName: string) => void;
  onRemove: (id: string) => void;
  onDurationChange: (id: string, duration: number) => void;
  onClear: () => void;
  onPlay: () => void;
}

export function TimelinePanel(props: TimelinePanelProps) {
  const { clips, animations, playing, activeClipIndex } = props;
  const total = clips.reduce((sum, clip) => sum + Math.max(0.1, clip.duration), 0);

  return (
    <section
      className="rounded-2xl border p-4"
      style={{
        borderColor: "var(--section-border)",
        background: "var(--section-child-surface-soft)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold">Timeline</h3>
          <p className="text-[12px] text-[var(--text-muted)]">
            Queue animations with custom durations and preview them as one
            sequence.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            defaultValue=""
            onChange={(event) => {
              if (!event.target.value) return;
              props.onAdd(event.target.value);
              event.currentTarget.value = "";
            }}
            className="h-9 rounded-lg border px-2 text-[13px]"
            style={{
              borderColor: "var(--section-border-strong)",
              background: "var(--section-child-surface)",
              color: "var(--foreground)",
            }}
          >
            <option value="">Add clip…</option>
            {animations.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={clips.length === 0 || playing}
            onClick={props.onPlay}
            className="h-9 rounded-lg px-3 text-[13px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{ background: "var(--primary)" }}
          >
            Play sequence
          </button>
          <button
            type="button"
            disabled={clips.length === 0}
            onClick={props.onClear}
            className="h-9 rounded-lg border px-3 text-[13px] font-medium disabled:opacity-50"
            style={{
              borderColor: "var(--section-border-strong)",
              background: "var(--section-child-surface)",
            }}
          >
            Clear
          </button>
        </div>
      </div>

      {clips.length === 0 ? (
        <p className="mt-4 text-[13px] text-[var(--text-muted)]">
          No clips queued. Add an animation to build a combined sequence.
        </p>
      ) : (
        <>
          <ul className="mt-4 flex flex-col gap-2">
            {clips.map((clip, index) => (
              <li
                key={clip.id}
                className="flex items-center gap-3 rounded-lg border px-3 py-2"
                style={{
                  borderColor:
                    index === activeClipIndex
                      ? "var(--primary)"
                      : "var(--section-border)",
                  background: "var(--section-child-surface)",
                }}
              >
                <span className="w-6 shrink-0 font-mono text-[12px] text-[var(--text-muted)]">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px]">
                  {clip.animationName}
                </span>
                <input
                  type="number"
                  min={0.1}
                  step={0.1}
                  value={clip.duration}
                  onChange={(event) =>
                    props.onDurationChange(clip.id, Number(event.target.value))
                  }
                  className="h-8 w-20 rounded-md border px-2 text-[13px]"
                  style={{
                    borderColor: "var(--section-border-strong)",
                    background: "var(--section-child-surface-soft)",
                    color: "var(--foreground)",
                  }}
                  aria-label={`Duration for ${clip.animationName}`}
                />
                <button
                  type="button"
                  onClick={() => props.onRemove(clip.id)}
                  className="h-8 w-8 rounded-md text-[16px] leading-none text-[var(--text-muted)] transition-colors hover:text-[var(--danger)]"
                  aria-label={`Remove ${clip.animationName}`}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] text-[var(--text-muted)]">
            Total sequence time: {formatSeconds(total)}
          </p>
        </>
      )}
    </section>
  );
}
