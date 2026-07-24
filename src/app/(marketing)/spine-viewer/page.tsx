import type { Metadata } from "next";
import Link from "next/link";

import { SpineViewerTool } from "@/components/spine/SpineViewerTool";
import { TOOLS } from "@/lib/tools";

export const metadata: Metadata = {
  title: "Online Spine Viewer | Spine animations player | Debug and export",
  description:
    "Preview Spine JSON, atlas, and PNG exports locally with playback, skin, speed, and debug controls. Supports Spine 3.6 to 4.3 with auto version detection.",
  alternates: { canonical: "/spine-viewer" },
};

const WHY = [
  {
    title: "No file upload",
    body: "Your files never leave your device.",
  },
  {
    title: "Fast browser processing",
    body: "Processing happens locally in your browser.",
  },
  {
    title: "Interactive preview",
    body: "Review animations, skins, debug overlays, and timeline playback.",
  },
  {
    title: "Free, no signup",
    body: "All tools are free forever. No account required.",
  },
];

const STEPS = [
  "Load your Spine export folder or drop all required files together.",
  "Wait for runtime initialization and auto version detection.",
  "Choose animation and skin, then adjust scale, premultiplied alpha, and grid in the left panel.",
  "Drag on the canvas to pan and frame the view.",
  "Use playback controls (play, pause, loop, progress, speed, debug, reset).",
  "Add timeline clips when you need a combined sequence.",
  "Export as single animation or timeline sequence.",
];

const FAQ = [
  {
    q: "Do my Spine files upload to a server?",
    a: "No. Spine Viewer runs in your browser and keeps files on your device.",
  },
  {
    q: "Which files are required?",
    a: "A skeleton .json, its matching .atlas, and every texture page image the atlas references (PNG, JPG, WebP, or AVIF).",
  },
  {
    q: "Which Spine versions are supported?",
    a: "Spine 3.6 through 4.3. The runtime series is detected automatically from the skeleton's version field.",
  },
  {
    q: "Can I export GIF and video?",
    a: "Yes. Export a single animation or a timeline sequence to GIF, or to MP4/WebM where your browser supports it.",
  },
];

export default function SpineViewerPage() {
  const related = TOOLS.filter((tool) => tool.slug !== "spine-viewer");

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
        <span className="text-[var(--foreground)]">Spine Viewer</span>
      </nav>

      <header className="mt-5">
        <div className="flex flex-wrap gap-2">
          {["Utility", "Popular"].map((badge) => (
            <span
              key={badge}
              className="rounded-full px-2.5 py-1 text-[11px] font-medium"
              style={{
                background: "var(--primary-soft)",
                color: "var(--primary)",
              }}
            >
              {badge}
            </span>
          ))}
        </div>
        <h1 className="mt-3 text-[34px] font-bold leading-tight sm:text-[48px]">
          Spine Viewer
        </h1>
        <p className="mt-3 max-w-2xl text-[16px] text-[var(--text-muted)]">
          Preview Spine JSON, atlas, and PNG exports locally with playback, skin,
          speed, and debug controls.
        </p>
      </header>

      <section className="mt-8">
        <SpineViewerTool />
      </section>

      <section className="mt-16">
        <h2 className="text-[24px] font-semibold">Why this viewer?</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {WHY.map((item) => (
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
            <strong>Input:</strong> Spine JSON + atlas + texture page images
            (PNG/JPG/WebP/AVIF) from one export set.{" "}
            <strong>Output:</strong> in-browser runtime preview with animation
            controls, debug overlays, and optional GIF/video timeline exports.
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
