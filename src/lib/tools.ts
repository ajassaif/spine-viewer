export interface ToolDefinition {
  slug: string;
  name: string;
  category: string;
  badges: string[];
  summary: string;
  href: string;
}

/**
 * Tool catalogue backing the marketing shell. The Spine Viewer is the only
 * one implemented; the rest are listed as related workflows.
 */
export const TOOLS: ToolDefinition[] = [
  {
    slug: "spine-viewer",
    name: "Spine Viewer",
    category: "Utility",
    badges: ["Utility", "Popular"],
    summary:
      "Preview Spine JSON, atlas, and PNG exports locally with playback, skin, speed, and debug controls.",
    href: "/spine-viewer",
  },
  {
    slug: "sprite-sheet-unpacker",
    name: "Sprite Sheet Unpacker",
    category: "Utility",
    badges: ["Utility"],
    summary:
      "Unpack sprite atlas sheets into individual PNG sprites with config parsing, auto-detect, and grid slicing.",
    href: "/sprite-sheet-unpacker",
  },
  {
    slug: "rive-animation-viewer",
    name: "Rive Animation Viewer",
    category: "Utility",
    badges: ["Utility", "Popular"],
    summary:
      "Preview Rive `.riv` files locally with animation playback, state-machine testing, and event recording.",
    href: "/rive-animation-viewer",
  },
  {
    slug: "texture-packer",
    name: "Texture Packer",
    category: "Utility",
    badges: ["Utility"],
    summary:
      "Pack loose sprites or folders into atlas sheets with Unity, Phaser, Cocos, CSS, and JSON export presets.",
    href: "/texture-packer",
  },
  {
    slug: "qr-generator",
    name: "QR Generator",
    category: "Utility",
    badges: ["Utility"],
    summary:
      "Generate QR codes instantly for any URL or text with browser-based preview and PNG download.",
    href: "/qr-generator",
  },
  {
    slug: "color-palette-creator",
    name: "Color Palette Creator",
    category: "Utility",
    badges: ["Utility"],
    summary: "Generate harmonious color palettes and CSS variables from a base color.",
    href: "/color-palette-creator",
  },
];

export function getTool(slug: string): ToolDefinition | undefined {
  return TOOLS.find((tool) => tool.slug === slug);
}
