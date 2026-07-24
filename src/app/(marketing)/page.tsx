import Link from "next/link";

import { TOOLS } from "@/lib/tools";

export default function HomePage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
      <h1 className="max-w-3xl text-[34px] font-bold leading-tight sm:text-[48px]">
        Browser-based tools for game and animation pipelines
      </h1>
      <p className="mt-4 max-w-2xl text-[16px] text-[var(--text-muted)]">
        Everything runs locally in your browser. No uploads, no signup.
      </p>

      <Link
        href="/workspace"
        className="mt-8 inline-flex h-11 items-center rounded-[18px] px-6 text-[14px] font-medium text-white transition-opacity hover:opacity-90"
        style={{ background: "var(--primary)" }}
      >
        Open the unified workspace
      </Link>

      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TOOLS.map((tool) => {
          const available =
            tool.slug === "spine-viewer" || tool.slug === "sprite-sheet-unpacker";
          const card = (
            <>
              <div className="flex flex-wrap gap-1.5">
                {tool.badges.map((badge) => (
                  <span
                    key={badge}
                    className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                    style={{
                      background: "var(--primary-soft)",
                      color: "var(--primary)",
                    }}
                  >
                    {badge}
                  </span>
                ))}
              </div>
              <h2 className="mt-3 text-[17px] font-semibold">{tool.name}</h2>
              <p className="mt-1.5 text-[13px] text-[var(--text-muted)]">
                {tool.summary}
              </p>
              {!available && (
                <p className="mt-3 text-[12px] text-[var(--text-muted)]">
                  Coming soon
                </p>
              )}
            </>
          );

          const style = {
            borderColor: "var(--section-border)",
            background: "var(--section-child-surface)",
            boxShadow: "var(--shadow-card)",
          };

          return available ? (
            <Link
              key={tool.slug}
              href={tool.href}
              className="rounded-2xl border p-5 transition-transform hover:-translate-y-0.5"
              style={style}
            >
              {card}
            </Link>
          ) : (
            <div
              key={tool.slug}
              className="rounded-2xl border p-5 opacity-60"
              style={style}
            >
              {card}
            </div>
          );
        })}
      </div>
    </div>
  );
}
