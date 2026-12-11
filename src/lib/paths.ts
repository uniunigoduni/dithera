import { siteBaseUrl } from "./site-content";
import type { Lang } from "./types";

export function indexPath(lang: Lang): string {
  return lang === "en" ? "/en/" : "/";
}

export function toolsIndexPath(lang: Lang): string {
  return lang === "en" ? "/en/tools/" : "/tools/";
}

export function toolPath(lang: Lang, slug: string): string {
  const prefix = lang === "en" ? "/en/tools/" : "/tools/";
  return `${prefix}${slug}/`;
}

export function canonicalUrl(path: string): string {
  return siteBaseUrl() + path.replace(/^\/+/, "");
}
