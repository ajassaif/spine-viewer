import type { Metadata } from "next";
import Link from "next/link";

import { UnifiedWorkspace } from "@/components/workspace/UnifiedWorkspace";

export const metadata: Metadata = {
  title: "Workspace | Spine exports and sprite atlases in one place",
  description:
    "Drop a Spine export or a sprite atlas and the workspace routes it to the right tool. Everything runs locally in your browser.",
  alternates: { canonical: "/workspace" },
};

export default function WorkspacePage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <nav className="text-[13px] text-[var(--text-muted)]">
        <Link href="/" className="hover:text-[var(--foreground)]">
          Home
        </Link>
        <span className="mx-1.5">/</span>
        <span className="text-[var(--foreground)]">Workspace</span>
      </nav>

      <header className="mt-5">
        <h1 className="text-[34px] font-bold leading-tight sm:text-[48px]">
          Workspace
        </h1>
        <p className="mt-3 max-w-2xl text-[16px] text-[var(--text-muted)]">
          One place to upload and explore both workflows. Drop a Spine export or a
          sprite atlas — the files are inspected locally and opened in the matching
          tool.
        </p>
      </header>

      <section className="mt-8">
        <UnifiedWorkspace />
      </section>

      <section className="mt-16">
        <h2 className="text-[24px] font-semibold">How routing works</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          {[
            {
              title: "Local inspection",
              body: "Only the first few KB of each config file is read to identify it. No file is uploaded or fully parsed just to classify.",
            },
            {
              title: "Decisive signals",
              body: "A skeleton .json carrying a Spine version wins outright. An unpacker-only config format, or images with no Spine evidence, route to the unpacker.",
            },
            {
              title: "You stay in control",
              body: "When the signals are close, the workspace asks instead of guessing — and you can switch tools at any time without re-uploading.",
            },
          ].map((item) => (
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

      <section className="mt-12">
        <p className="text-[13px] text-[var(--text-muted)]">
          Prefer a dedicated page?{" "}
          <Link href="/spine-viewer" className="underline" style={{ color: "var(--primary)" }}>
            Spine Viewer
          </Link>{" "}
          ·{" "}
          <Link
            href="/sprite-sheet-unpacker"
            className="underline"
            style={{ color: "var(--primary)" }}
          >
            Sprite Sheet Unpacker
          </Link>
        </p>
      </section>
    </div>
  );
}
