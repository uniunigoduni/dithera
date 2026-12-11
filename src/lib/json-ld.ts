import { canonicalUrl } from "./paths";
import { siteContent } from "./site-content";
import type { Lang } from "./types";

export interface JsonLdBreadcrumbItem {
  label: string;
  href?: string;
}

export function buildWebsiteJsonLd(lang: Lang, description: string, urlPath: string): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: siteContent.site.name,
    url: canonicalUrl(urlPath),
    inLanguage: lang,
    description,
  };
}

export function buildBreadcrumbJsonLd(items: JsonLdBreadcrumbItem[], currentPath: string): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.label,
      item: canonicalUrl(item.href ?? currentPath),
    })),
  };
}
