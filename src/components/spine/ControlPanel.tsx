"use client";

import type { DebugFlagKey, DebugFlags, SpineSession } from "@/lib/spine/types";

export const DEBUG_FLAG_LIST: Array<{ key: DebugFlagKey; label: string }> = [
  { key: "bones", label: "bones" },
  { key: "regions", label: "regions" },
  { key: "meshes", label: "meshes" },
  { key: "bounds", label: "bounds" },
  { key: "paths", label: "paths" },
  { key: "clipping", label: "clipping" },
  { key: "points", label: "points" },
  { key: "hulls", label: "hulls" },
];

interface ControlPanelProps {
  session: SpineSession;
  animations: string[];
  skins: string[];
  selectedAnimation: string;
  selectedSkin: string;
  scale: number;
  premultipliedAlpha: boolean;
  gridEnabled: boolean;
  backgroundColor: string;
  mixDuration: string;
  debug: DebugFlags;
  onAnimationChange: (value: string) => void;
  onSkinChange: (value: string) => void;
  onScaleChange: (value: number) => void;
  onPremultipliedAlphaChange: (value: boolean) => void;
  onGridChange: (value: boolean) => void;
  onBackgroundChange: (value: string) => void;
  onMixDurationChange: (value: string) => void;
  onDebugChange: (key: DebugFlagKey, value: boolean) => void;
  onResetView: () => void;
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
        {label}
      </span>
      {children}
    </label>
  );
}

const selectClass =
  "w-full rounded-lg border px-3 py-2 text-[14px] outline-none transition-colors";
const selectStyle = {
  borderColor: "var(--section-border-strong)",
  background: "var(--section-child-surface)",
  color: "var(--foreground)",
};

export function ControlPanel(props: ControlPanelProps) {
  const {
    session,
    animations,
    skins,
    selectedAnimation,
    selectedSkin,
    scale,
    premultipliedAlpha,
    gridEnabled,
    backgroundColor,
    mixDuration,
    debug,
  } = props;

  return (
    <aside
      className="flex w-full flex-col gap-5 rounded-2xl border p-4 lg:w-[280px] lg:shrink-0"
      style={{
        borderColor: "var(--section-border)",
        background: "var(--section-child-surface-soft)",
      }}
    >
      <div>
        <p className="text-[12px] uppercase tracking-wide text-[var(--text-muted)]">
          Detected
        </p>
        <p className="mt-1 text-[14px] font-medium">
          Spine {session.versionLabel}
          <span className="ml-2 rounded-md px-1.5 py-0.5 text-[11px] font-normal text-[var(--text-muted)]"
            style={{ background: "var(--section-child-surface-strong)" }}>
            runtime {session.runtimeSeries}
          </span>
        </p>
        <p className="mt-1 truncate text-[12px] text-[var(--text-muted)]" title={session.skeletonFileName}>
          {session.skeletonFileName} · {session.fileCount} files ·{" "}
          {(session.totalBytes / 1024).toFixed(0)} KB
        </p>
      </div>

      <Field label="Animation">
        <select
          className={selectClass}
          style={selectStyle}
          value={selectedAnimation}
          onChange={(event) => props.onAnimationChange(event.target.value)}
        >
          {animations.length === 0 && <option value="">No animations</option>}
          {animations.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </Field>

      {skins.length > 0 && (
        <Field label="Skin">
          <select
            className={selectClass}
            style={selectStyle}
            value={selectedSkin}
            onChange={(event) => props.onSkinChange(event.target.value)}
          >
            {skins.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </Field>
      )}

      <Field label={`Scale — ${scale.toFixed(2)}×`}>
        <input
          type="range"
          min={0.25}
          max={2}
          step={0.01}
          value={scale}
          onChange={(event) => props.onScaleChange(Number(event.target.value))}
          className="w-full"
        />
      </Field>

      <Field label="Mix duration (s)">
        <input
          type="number"
          min={0}
          step={0.01}
          value={mixDuration}
          onChange={(event) => props.onMixDurationChange(event.target.value)}
          className={selectClass}
          style={selectStyle}
        />
      </Field>

      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px]">Background</span>
        <input
          type="color"
          value={backgroundColor}
          onChange={(event) => props.onBackgroundChange(event.target.value)}
          className="h-8 w-14 rounded-md"
          aria-label="Background color"
        />
      </div>

      <label className="flex items-center justify-between gap-3 text-[13px]">
        <span>Premultiplied alpha</span>
        <input
          type="checkbox"
          checked={premultipliedAlpha}
          onChange={(event) =>
            props.onPremultipliedAlphaChange(event.target.checked)
          }
        />
      </label>

      <label className="flex items-center justify-between gap-3 text-[13px]">
        <span>Grid</span>
        <input
          type="checkbox"
          checked={gridEnabled}
          onChange={(event) => props.onGridChange(event.target.checked)}
        />
      </label>

      <div>
        <p className="mb-2 text-[12px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
          Debug overlays
        </p>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
          {DEBUG_FLAG_LIST.map(({ key, label }) => (
            <label key={key} className="flex items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={debug[key]}
                onChange={(event) => props.onDebugChange(key, event.target.checked)}
              />
              {label}
            </label>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={props.onResetView}
        className="h-9 rounded-lg border text-[13px] font-medium transition-colors"
        style={{
          borderColor: "var(--section-border-strong)",
          background: "var(--section-child-surface)",
        }}
      >
        Reset view
      </button>
    </aside>
  );
}
