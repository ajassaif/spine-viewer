"use client";

import { useCallback, useRef, useState } from "react";

interface DropzoneProps {
  onFiles: (files: File[]) => void;
  busy: boolean;
}

const HIGHLIGHTS = [
  "Runs fully in the browser with local files.",
  "Supports Spine versions 3.6 to 4.3 with auto version detection.",
  "Includes scale, premultiplied alpha, grid, and pan controls.",
  "Supports timeline sequencing for multi-animation preview.",
];

export function Dropzone({ onFiles, busy }: DropzoneProps) {
  const [dragging, setDragging] = useState(false);
  const folderInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const handleDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      setDragging(false);
      const files = Array.from(event.dataTransfer.files ?? []);
      if (files.length) onFiles(files);
    },
    [onFiles],
  );

  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.target.files ?? []);
      if (files.length) onFiles(files);
      event.currentTarget.value = "";
    },
    [onFiles],
  );

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className="rounded-2xl border-2 border-dashed p-8 text-center transition-colors sm:p-12"
      style={{
        borderColor: dragging ? "var(--primary)" : "var(--section-border-strong)",
        background: dragging
          ? "var(--primary-soft)"
          : "var(--section-child-surface-soft)",
      }}
    >
      <h2 className="text-[20px] font-semibold sm:text-[24px]">
        Select Folder or Drop Spine Export Files
      </h2>
      <p className="mx-auto mt-3 max-w-2xl text-[14px] text-[var(--text-muted)]">
        Validate Spine export bundles locally with version-aware playback, skin
        switching, debug overlays, and timeline review.
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            const input = folderInput.current;
            if (!input) return;
            input.setAttribute("webkitdirectory", "");
            input.setAttribute("directory", "");
            input.value = "";
            input.click();
          }}
          className="h-11 rounded-[18px] px-6 text-[14px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          style={{ background: "var(--primary)" }}
        >
          {busy ? "Loading…" : "Select Folder"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            const input = fileInput.current;
            if (!input) return;
            input.value = "";
            input.click();
          }}
          className="h-11 rounded-[18px] border px-6 text-[14px] font-medium transition-colors disabled:opacity-50"
          style={{
            borderColor: "var(--section-border-strong)",
            background: "var(--section-child-surface)",
          }}
        >
          Select Files
        </button>
      </div>

      <ul className="mx-auto mt-8 grid max-w-3xl gap-2 text-left sm:grid-cols-2">
        {HIGHLIGHTS.map((item) => (
          <li
            key={item}
            className="flex gap-2 text-[13px] text-[var(--text-muted)]"
          >
            <span style={{ color: "var(--primary)" }} aria-hidden>
              ✓
            </span>
            {item}
          </li>
        ))}
      </ul>

      <input
        ref={folderInput}
        type="file"
        multiple
        hidden
        onChange={handleChange}
      />
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        accept=".json,.atlas,.png,.jpg,.jpeg,.webp,.avif"
        onChange={handleChange}
      />
    </div>
  );
}
