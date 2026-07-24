import type { Metadata } from "next";
import Link from "next/link";

import { SpriteSheetUnpackerTool } from "@/components/sprite-unpacker/SpriteSheetUnpackerTool";
import { TOOLS } from "@/lib/tools";

export const metadata: Metadata = {
  title:
    "Sprite Sheet Unpacker Online | Extract Sprites from Atlases, Preview Animation",
  description:
    "Unpack sprite atlas sheets into individual PNG sprites with config parsing, auto-detect, manual recovery, and grid slicing. Runs entirely in your browser.",
  alternates: { canonical: "/sprite-sheet-unpacker" },
};

const STEPS = [
  "Add one or more atlas image files and optionally a JSON, PLIST, PAC, CSS, XML, ATLAS, YAML, or Unity META config.",
  "Choose config mode, auto detect, manual drag-select, or grid slicing. Use manual mode to recover broken atlases.",
  "Turn on Show Animation to preview the extracted frames, and Show Debug to inspect rotation and trim metadata.",
  "Export a ZIP with individual PNG sprites and a frames.json manifest.",
];

const FEATURES = [
  {
    title: "Config-driven extraction",
    body: "Parses TexturePacker, Cocos PLIST, Starling XML, libGDX atlas, CSS sprites, PAC, and Unity YAML/META.",
  },
  {
    title: "Auto detect",
    body: "Flood-fills transparent sprite islands when no metadata survives, with a confidence signal.",
  },
  {
    title: "Manual recovery",
    body: "Drag-select regions on the atlas and delete bad boxes to rebuild a broken sheet.",
  },
  {
    title: "Grid slicing",
    body: "Deterministic cells with offset and gap control, plus square presets from 8 to 512.",
  },
];

const FAQ = [
  {
    q: "Are my atlas files uploaded anywhere?",
    a: "No. Unpacking, animation preview, manual recovery, and ZIP export all happen in your browser.",
  },
  {
    q: "Which config formats are supported?",
    a: "JSON (TexturePacker hash, array, and Unity sheets), PLIST, PAC, CSS, XML, ATLAS, YAML, and Unity META.",
  },
  {
    q: "What if I only have the packed image?",
    a: "Use auto detect to find transparent sprite islands, or grid slicing for tilesets and UI sheets.",
  },
  {
    q: "What does the export contain?",
    a: "A ZIP with one PNG per frame plus frames.json, a manifest carrying rotation, trim, pivot, and offset metadata.",
  },
];

export default function SpriteSheetUnpackerPage() {
  const related = TOOLS.filter((tool) => tool.slug !== "sprite-sheet-unpacker");

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <nav className="text-[13px] text-[var(--text-muted)]">
        <Link href="/" className="hover:text-[var(--foreground)]">
          Home
        </Link>
        <span className="mx-1.5">/</span>
        <Link href="/" className="hover:text-[var(--foreground)]">
          All Tools
        </Link>
        <span className="mx-1.5">/</span>
        <span className="text-[var(--foreground)]">Sprite Sheet Unpacker</span>
      </nav>

      <header className="mt-5">
        <div className="flex flex-wrap gap-2">
          <span
            className="rounded-full px-2.5 py-1 text-[11px] font-medium"
            style={{ background: "var(--primary-soft)", color: "var(--primary)" }}
          >
            Utility
          </span>
        </div>
        <h1 className="mt-3 text-[34px] font-bold leading-tight sm:text-[48px]">
          Sprite Sheet Unpacker
        </h1>
        <p className="mt-3 max-w-2xl text-[16px] text-[var(--text-muted)]">
          Unpack sprite atlas sheets into individual PNG sprites with config
          parsing, auto-detect, and grid slicing.
        </p>
        <p className="mt-3 text-[13px] text-[var(--text-muted)]">
          Working with a Spine export instead?{" "}
          <Link href="/workspace" className="underline" style={{ color: "var(--primary)" }}>
            Use the unified workspace
          </Link>{" "}
          to drop either kind of bundle.
        </p>
      </header>

      <section className="mt-8">
        <SpriteSheetUnpackerTool />
      </section>

      <section className="mt-16">
        <p className="text-[12px] font-semibold uppercase tracking-wider text-[var(--primary)]">
          Know your workflow
        </p>
        <h2 className="mt-2 text-[24px] font-semibold">
          Supported files and how to use
        </h2>
        <div
          className="mt-5 rounded-xl border p-5"
          style={{
            borderColor: "var(--section-border)",
            background: "var(--section-surface-alt)",
          }}
        >
          <h3 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Tech specs
          </h3>
          <p className="mt-2 text-[14px]">
            <strong>Input:</strong> one or more atlas images plus an optional
            JSON, PLIST, PAC, CSS, XML, ATLAS, YAML, or Unity META config.{" "}
            <strong>Output:</strong> ZIP with one PNG per frame plus frames.json.{" "}
            <strong>Modes:</strong> config parse, auto detect, manual drag-select,
            and grid slicing.
          </p>
        </div>
        <ol className="mt-5 grid gap-3 sm:grid-cols-2">
          {STEPS.map((step, index) => (
            <li
              key={step}
              className="flex gap-3 rounded-xl border p-4"
              style={{
                borderColor: "var(--section-border)",
                background: "var(--section-child-surface)",
              }}
            >
              <span
                className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-[11px] font-semibold text-white"
                style={{ background: "var(--primary)" }}
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="text-[14px]">{step}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-16">
        <h2 className="text-[24px] font-semibold">Recovery paths in one place</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((item) => (
            <div
              key={item.title}
              className="rounded-xl border p-4"
              style={{
                borderColor: "var(--section-border)",
                background: "var(--section-child-surface)",
                boxShadow: "var(--shadow-card)",
              }}
            >
              <h3 className="text-[15px] font-semibold">{item.title}</h3>
              <p className="mt-1.5 text-[13px] text-[var(--text-muted)]">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-16">
        <p className="text-[12px] font-semibold uppercase tracking-wider text-[var(--primary)]">
          FAQ
        </p>
        <h2 className="mt-2 text-[24px] font-semibold">Common questions</h2>
        <div className="mt-5 flex flex-col gap-3">
          {FAQ.map((item) => (
            <details
              key={item.q}
              className="rounded-xl border p-4"
              style={{
                borderColor: "var(--section-border)",
                background: "var(--section-child-surface)",
              }}
            >
              <summary className="cursor-pointer text-[15px] font-medium">
                {item.q}
              </summary>
              <p className="mt-2 text-[14px] text-[var(--text-muted)]">{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="mt-16">
        <p className="text-[12px] font-semibold uppercase tracking-wider text-[var(--primary)]">
          Related
        </p>
        <h2 className="mt-2 text-[24px] font-semibold">Explore more tools</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {related.map((tool) => (
            <div
              key={tool.slug}
              className="rounded-xl border p-4"
              style={{
                borderColor: "var(--section-border)",
                background: "var(--section-child-surface)",
              }}
            >
              <h3 className="text-[15px] font-semibold">{tool.name}</h3>
              <p className="mt-1.5 text-[13px] text-[var(--text-muted)]">
                {tool.summary}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
