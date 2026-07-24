import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://spine-viewer.local"),
  title: {
    default: "Spine Viewer — preview, debug and export Spine animations",
    template: "%s | Spine Viewer",
  },
  description:
    "Preview Spine JSON, atlas, and PNG exports locally with playback, skin, speed, and debug controls. Runs entirely in your browser.",
  applicationName: "Spine Viewer",
  icons: { icon: "/favicon.svg" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f7fc" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1321" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
