"use client";

import { useCallback, useRef, useState } from "react";

import { SpineViewerTool } from "@/components/spine/SpineViewerTool";
import { SpriteSheetUnpackerTool } from "@/components/sprite-unpacker/SpriteSheetUnpackerTool";
import { classifyFiles, type Classification, type WorkspaceTarget } from "@/lib/workspace/classify";

const TOOL_LABEL: Record<WorkspaceTarget, string> = {
  spine: "Spine Viewer",
  "sprite-unpacker": "Sprite Sheet Unpacker",
};

const TOOL_BLURB: Record<WorkspaceTarget, string> = {
  spine: "Skeleton playback, skins, debug overlays, timeline and GIF/video export.",
  "sprite-unpacker":
    "Config parsing, auto-detect, manual recovery, grid slicing and ZIP export.",
};

/**
 * One drop surface for both tools.
 *
 * The workspace owns only routing: it classifies the dropped files, then mounts
 * the matching tool and hands the files over. Neither tool knows the other
 * exists, so this component is the single place that couples them.
 */
export function UnifiedWorkspace() {
  const inputRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);

  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState<WorkspaceTarget | null>(null);
  const [pending, setPending] = useState<File[] | null>(null);
  const [classification, setClassification] = useState<Classification | null>(null);

  const handleFiles = useCallback(async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    try {
      const result = await classifyFiles(files);
      setClassification(result);
      setPending(files);
      // Only auto-route on a confident, unambiguous match; otherwise ask.
      if (result.target && !result.ambiguous) setTarget(result.target);
    } finally {
      setBusy(false);
    }
  }, []);

  const reset = useCallback(() => {
    setTarget(null);
    setPending(null);
    setClassification(null);
  }, []);

  /* --- A tool is active: mount it with the files it was handed. --- */
  if (target && pending) {
    return (
      <div className="flex flex-col gap-4">
        <div
          className="flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3"
          style={{
            borderColor: "var(--section-border)",
            background: "var(--section-child-surface-soft)",
          }}
        >
          <span
            className="rounded-full px-2.5 py-1 text-[11px] font-medium"
            style={{ background: "var(--primary-soft)", color: "var(--primary)" }}
          >
            {TOOL_LABEL[target]}
          </span>
          <span className="text-[13px] text-[var(--text-muted)]">
            {classification?.signals[0]?.reason ?? "Selected manually"}
          </span>
          <div className="ml-auto flex gap-2">
            <button
              type="button"
              onClick={() =>
                setTarget(target === "spine" ? "sprite-unpacker" : "spine")
              }
              className="h-9 rounded-lg border px-3 text-[13px] font-medium"
              style={{
                borderColor: "var(--section-border-strong)",
                background: "var(--section-child-surface)",
              }}
            >
              Open in {TOOL_LABEL[target === "spine" ? "sprite-unpacker" : "spine"]}
            </button>
            <button
              type="button"
              onClick={reset}
              className="h-9 rounded-lg border px-3 text-[13px] font-medium"
              style={{
                borderColor: "var(--section-border-strong)",
                background: "var(--section-child-surface)",
              }}
            >
              New upload
            </button>
          </div>
        </div>

        {/*
          Keyed so switching tools remounts cleanly — each engine owns GPU or
          canvas resources that must be torn down, not reused.
        */}
        {target === "spine" ? (
          <SpineViewerTool key="spine" initialFiles={pending} />
        ) : (
          <SpriteSheetUnpackerTool key="unpacker" initialFiles={pending} />
        )}
      </div>
    );
  }

  /* --- Files landed but the classifier could not decide. --- */
  if (pending && classification) {
    return (
      <div
        className="rounded-2xl border p-6"
        style={{
          borderColor: "var(--section-border)",
          background: "var(--section-child-surface-soft)",
        }}
      >
        <h2 className="text-[18px] font-semibold">Which tool should handle these?</h2>
        <p className="mt-1.5 text-[13px] text-[var(--text-muted)]">
          {classification.signals.length
            ? "The files matched both workflows — pick one to continue."
            : "Nothing recognisable was found in the selection."}
        </p>

        {classification.signals.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1">
            {classification.signals.map((signal) => (
              <li key={signal.reason} className="text-[12px] text-[var(--text-muted)]">
                • {signal.reason}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {(["spine", "sprite-unpacker"] as WorkspaceTarget[]).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setTarget(option)}
              className="rounded-xl border p-4 text-left transition-transform hover:-translate-y-0.5"
              style={{
                borderColor: "var(--section-border-strong)",
                background: "var(--section-child-surface)",
              }}
            >
              <h3 className="text-[15px] font-semibold">{TOOL_LABEL[option]}</h3>
              <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                {TOOL_BLURB[option]}
              </p>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={reset}
          className="mt-4 h-9 rounded-lg border px-3 text-[13px] font-medium"
          style={{
            borderColor: "var(--section-border-strong)",
            background: "var(--section-child-surface)",
          }}
        >
          Choose different files
        </button>
      </div>
    );
  }

  /* --- Empty state: the shared drop zone. --- */
  return (
    <div className="flex flex-col gap-4">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void handleFiles(Array.from(event.dataTransfer.files ?? []));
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
          Drop a Spine export or a sprite atlas
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-[14px] text-[var(--text-muted)]">
          One workspace for both tools. Files are inspected locally and routed to
          the right workflow — nothing is uploaded.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              const input = folderRef.current;
              if (!input) return;
              input.setAttribute("webkitdirectory", "");
              input.setAttribute("directory", "");
              input.value = "";
              input.click();
            }}
            className="h-11 rounded-[18px] px-6 text-[14px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{ background: "var(--primary)" }}
          >
            {busy ? "Inspecting…" : "Select Folder"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (inputRef.current) inputRef.current.value = "";
              inputRef.current?.click();
            }}
            className="h-11 rounded-[18px] border px-6 text-[14px] font-medium disabled:opacity-50"
            style={{
              borderColor: "var(--section-border-strong)",
              background: "var(--section-child-surface)",
            }}
          >
            Select Files
          </button>
        </div>

        <div className="mx-auto mt-8 grid max-w-3xl gap-3 text-left sm:grid-cols-2">
          {(["spine", "sprite-unpacker"] as WorkspaceTarget[]).map((option) => (
            <div
              key={option}
              className="rounded-xl border p-4"
              style={{
                borderColor: "var(--section-border)",
                background: "var(--section-child-surface)",
              }}
            >
              <h3 className="text-[14px] font-semibold">{TOOL_LABEL[option]}</h3>
              <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                {TOOL_BLURB[option]}
              </p>
              <p className="mt-2 text-[11px] text-[var(--text-muted)]">
                {option === "spine"
                  ? "Detected from a skeleton .json carrying a Spine version."
                  : "Detected from atlas images or a plist/xml/css/yaml config."}
              </p>
            </div>
          ))}
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          void handleFiles(Array.from(event.target.files ?? []));
          event.currentTarget.value = "";
        }}
      />
      <input
        ref={folderRef}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          void handleFiles(Array.from(event.target.files ?? []));
          event.currentTarget.value = "";
        }}
      />
    </div>
  );
}
