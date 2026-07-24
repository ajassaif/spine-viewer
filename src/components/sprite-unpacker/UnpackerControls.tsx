"use client";

import { GRID_PRESETS, type UnpackMode } from "@/lib/sprite-unpacker/types";

export interface GridSettings {
  cellWidth: string;
  cellHeight: string;
  offsetX: string;
  offsetY: string;
  gapX: string;
  gapY: string;
  square: boolean;
}

interface UnpackerControlsProps {
  mode: UnpackMode;
  onModeChange: (mode: UnpackMode) => void;
  grid: GridSettings;
  onGridChange: (patch: Partial<GridSettings>) => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  configName: string | null;
  configFormat: string | null;
  onPickConfig: () => void;
  onClearConfig: () => void;
  frameCount: number;
  confidence: string | null;
  showDebug: boolean;
  onShowDebugChange: (value: boolean) => void;
  showAnimation: boolean;
  onShowAnimationChange: (value: boolean) => void;
  zipOutput: boolean;
  onZipOutputChange: (value: boolean) => void;
}

const MODES: Array<{ key: UnpackMode; label: string; hint: string }> = [
  { key: "config", label: "Config", hint: "Parse an atlas metadata file" },
  { key: "auto", label: "Auto detect", hint: "Find transparent sprite islands" },
  { key: "manual", label: "Manual", hint: "Drag-select regions to recover" },
  { key: "grid", label: "Grid", hint: "Slice into uniform cells" },
];

const inputClass =
  "w-full rounded-lg border px-2.5 py-1.5 text-[13px] outline-none transition-colors";

const inputStyle = {
  borderColor: "var(--section-border-strong)",
  background: "var(--section-child-surface)",
  color: "var(--foreground)",
};

function NumberField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
        {label}
      </span>
      <input
        type="number"
        min={0}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={inputClass}
        style={inputStyle}
      />
    </label>
  );
}

export function UnpackerControls(props: UnpackerControlsProps) {
  const { mode, grid, zoom, configName, configFormat, frameCount, confidence } = props;

  return (
    <aside
      className="flex w-full flex-col gap-5 rounded-2xl border p-4 lg:w-[290px] lg:shrink-0"
      style={{
        borderColor: "var(--section-border)",
        background: "var(--section-child-surface-soft)",
      }}
    >
      <div>
        <p className="text-[12px] uppercase tracking-wide text-[var(--text-muted)]">
          Mode
        </p>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {MODES.map((item) => {
            const active = mode === item.key;
            return (
              <button
                key={item.key}
                type="button"
                title={item.hint}
                onClick={() => props.onModeChange(item.key)}
                className="h-9 rounded-lg text-[13px] font-medium transition-colors"
                style={
                  active
                    ? { background: "var(--primary)", color: "#fff" }
                    : {
                        background: "var(--section-child-surface)",
                        color: "var(--text-muted)",
                      }
                }
              >
                {item.label}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[12px] text-[var(--text-muted)]">
          {MODES.find((m) => m.key === mode)?.hint}
        </p>
      </div>

      {mode === "config" && (
        <div>
          <p className="mb-1.5 text-[12px] uppercase tracking-wide text-[var(--text-muted)]">
            Config file
          </p>
          {configName ? (
            <div
              className="rounded-lg border px-3 py-2"
              style={{
                borderColor: "var(--section-border-strong)",
                background: "var(--section-child-surface)",
              }}
            >
              <p className="truncate text-[13px]" title={configName}>
                {configName}
              </p>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-[11px] uppercase text-[var(--primary)]">
                  {configFormat}
                </span>
                <button
                  type="button"
                  onClick={props.onClearConfig}
                  className="text-[12px] text-[var(--text-muted)] hover:text-[var(--danger)]"
                >
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={props.onPickConfig}
              className="h-9 w-full rounded-lg border text-[13px] font-medium"
              style={{
                borderColor: "var(--section-border-strong)",
                background: "var(--section-child-surface)",
              }}
            >
              Add config…
            </button>
          )}
          <p className="mt-2 text-[11px] text-[var(--text-muted)]">
            JSON, PLIST, PAC, CSS, XML, ATLAS, YAML, Unity META
          </p>
        </div>
      )}

      {mode === "grid" && (
        <div className="flex flex-col gap-3">
          <div>
            <p className="mb-1.5 text-[12px] uppercase tracking-wide text-[var(--text-muted)]">
              Cell presets
            </p>
            <div className="flex flex-wrap gap-1">
              {GRID_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    props.onGridChange({
                      cellWidth: String(preset),
                      cellHeight: String(preset),
                    })
                  }
                  className="h-7 rounded-md px-2 text-[12px] transition-colors"
                  style={{
                    background: "var(--section-child-surface)",
                    color: "var(--text-muted)",
                  }}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 text-[13px]">
            <span>Square cells</span>
            <input
              type="checkbox"
              checked={grid.square}
              onChange={(event) =>
                props.onGridChange({ square: event.target.checked })
              }
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <NumberField
              label="Cell W"
              value={grid.cellWidth}
              onChange={(value) =>
                props.onGridChange(
                  grid.square
                    ? { cellWidth: value, cellHeight: value }
                    : { cellWidth: value },
                )
              }
            />
            <NumberField
              label="Cell H"
              value={grid.square ? grid.cellWidth : grid.cellHeight}
              onChange={(value) => props.onGridChange({ cellHeight: value })}
            />
            <NumberField
              label="Offset X"
              value={grid.offsetX}
              onChange={(value) => props.onGridChange({ offsetX: value })}
            />
            <NumberField
              label="Offset Y"
              value={grid.offsetY}
              onChange={(value) => props.onGridChange({ offsetY: value })}
            />
            <NumberField
              label="Gap X"
              value={grid.gapX}
              onChange={(value) => props.onGridChange({ gapX: value })}
            />
            <NumberField
              label="Gap Y"
              value={grid.gapY}
              onChange={(value) => props.onGridChange({ gapY: value })}
            />
          </div>
        </div>
      )}

      {mode === "manual" && (
        <p
          className="rounded-lg border px-3 py-2 text-[12px] text-[var(--text-muted)]"
          style={{
            borderColor: "var(--section-border-strong)",
            background: "var(--section-child-surface)",
          }}
        >
          Drag on the atlas to add a selection. Click a box to select it, then
          press Delete to remove it.
        </p>
      )}

      <div>
        <p className="mb-1.5 text-[12px] uppercase tracking-wide text-[var(--text-muted)]">
          Zoom — {zoom}%
        </p>
        <input
          type="range"
          min={25}
          max={200}
          step={5}
          value={zoom}
          onChange={(event) => props.onZoomChange(Number(event.target.value))}
          className="w-full"
        />
      </div>

      <div className="flex flex-col gap-2">
        <label className="flex items-center justify-between gap-3 text-[13px]">
          <span>Show debug</span>
          <input
            type="checkbox"
            checked={props.showDebug}
            onChange={(event) => props.onShowDebugChange(event.target.checked)}
          />
        </label>
        <label className="flex items-center justify-between gap-3 text-[13px]">
          <span>Show animation</span>
          <input
            type="checkbox"
            checked={props.showAnimation}
            onChange={(event) =>
              props.onShowAnimationChange(event.target.checked)
            }
          />
        </label>
        <label className="flex items-center justify-between gap-3 text-[13px]">
          <span>Export as ZIP</span>
          <input
            type="checkbox"
            checked={props.zipOutput}
            onChange={(event) => props.onZipOutputChange(event.target.checked)}
          />
        </label>
      </div>

      <div
        className="rounded-lg border px-3 py-2"
        style={{
          borderColor: "var(--section-border)",
          background: "var(--section-child-surface)",
        }}
      >
        <p className="text-[13px] font-medium">
          {frameCount} {frameCount === 1 ? "frame" : "frames"}
        </p>
        {confidence && (
          <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
            Detection confidence: {confidence}
          </p>
        )}
      </div>
    </aside>
  );
}
