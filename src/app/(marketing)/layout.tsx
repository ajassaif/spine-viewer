import Link from "next/link";

export default function MarketingLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex min-h-screen flex-col">
      <header
        className="sticky top-0 border-b border-[var(--section-border)] backdrop-blur"
        style={{
          zIndex: "var(--z-header)",
          background: "color-mix(in srgb, var(--shell-header-bg) 88%, transparent)",
        }}
      >
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 font-semibold">
            <span
              className="grid h-8 w-8 place-items-center rounded-lg text-white"
              style={{ background: "var(--primary)" }}
              aria-hidden
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
                <path
                  d="M4 7h16M4 12h10M4 17h13"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span className="text-[15px]">Game Asset Tools</span>
          </Link>
          <nav className="flex items-center gap-1 text-[14px]">
            <Link
              href="/"
              className="rounded-lg px-3 py-2 text-[var(--text-muted)] transition-colors hover:text-[var(--foreground)]"
            >
              All tools
            </Link>
            <Link
              href="/workspace"
              className="rounded-lg px-3.5 py-2 font-medium text-white transition-opacity hover:opacity-90"
              style={{ background: "var(--primary)" }}
            >
              Open workspace
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer
        className="border-t border-[var(--section-border)]"
        style={{ background: "var(--shell-footer-bg)" }}
      >
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
          <p className="text-[14px] text-[var(--text-muted)]">
            Runs fully in your browser. Files never leave your device.
          </p>
          <p className="mt-2 text-[12px] text-[var(--text-muted)]">
            Spine and the Spine Runtimes are property of Esoteric Software. Use of
            the bundled runtimes requires a valid Spine licence.
          </p>
        </div>
      </footer>
    </div>
  );
}
