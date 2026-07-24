import type { ConfigFormat, ParsedConfig } from "../types";
import { parseJsonConfig } from "./json";
import { parsePlistConfig } from "./plist";
import {
  parseAtlasConfig,
  parseCssConfig,
  parsePacConfig,
  parseYamlConfig,
} from "./text-formats";
import { parseXmlConfig } from "./xml";

/**
 * Resolves the config format from the filename, falling back to content
 * sniffing. Order matters — XML and PLIST both start with `<`, and the `.atlas`
 * check must run before the looser numeric-tuple check that `.pac` uses.
 */
export function detectConfigFormat(
  fileName: string,
  text: string,
): ConfigFormat | null {
  const extension = fileName.trim().toLowerCase().split(".").pop() ?? "";
  if (
    extension === "json" ||
    extension === "plist" ||
    extension === "pac" ||
    extension === "css" ||
    extension === "xml" ||
    extension === "atlas"
  ) {
    return extension;
  }
  if (extension === "yaml" || extension === "yml" || extension === "meta") {
    return "yaml";
  }

  const body = text.trim();
  if (body.startsWith("{") || body.startsWith("[")) return "json";
  if (body.startsWith("<?xml") || body.startsWith("<")) {
    return body.includes("<plist") ? "plist" : "xml";
  }
  if (/\.sprite--/u.test(body)) return "css";
  if (
    /(?:^|\n)\s*(?:xy|bounds|orig|offset|offsets|rotate):/u.test(body) &&
    /(?:^|\n)[^\s:][^\n]*\.(?:png|jpg|jpeg|webp|avif)\s*(?:\n|$)/iu.test(body)
  ) {
    return "atlas";
  }
  if (/[,:\s]-?\d+[,:\s]-?\d+[,:\s]-?\d+[,:\s]-?\d+/u.test(body)) return "pac";
  if (
    /^%YAML/u.test(body) ||
    /(?:^|\n)\s*sprites:\s*(?:\n|$)/u.test(body) ||
    /(?:^|\n)\s*SpriteMetaData:/u.test(body)
  ) {
    return "yaml";
  }
  return null;
}

/** Detects the format and delegates to the matching parser. */
export function parseAtlasConfigFile(
  fileName: string,
  text: string,
): ParsedConfig {
  const format = detectConfigFormat(fileName, text);
  if (!format) throw new Error("Could not detect the atlas config format.");

  switch (format) {
    case "json":
      return parseJsonConfig(text);
    case "plist":
      return parsePlistConfig(text);
    case "xml":
      return parseXmlConfig(text);
    case "atlas":
      return parseAtlasConfig(text);
    case "css":
      return parseCssConfig(text);
    case "pac":
      return parsePacConfig(text);
    case "yaml":
      return parseYamlConfig(text);
  }
}

export { parseJsonConfig, parsePlistConfig, parseXmlConfig };
export { parseAtlasConfig, parseCssConfig, parsePacConfig, parseYamlConfig };
