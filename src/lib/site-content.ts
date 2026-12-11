import siteContentJson from "../data/site-content.json";
import type { Lang, SiteContent } from "./types";

export const siteContent: SiteContent = siteContentJson as SiteContent;

export function languageConfig(lang: Lang) {
  return siteContent.languages[lang];
}

export function siteBaseUrl(): string {
  return siteContent.site.base_url.trim().replace(/\/+$/, "") + "/";
}
