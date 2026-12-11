export type Lang = "ja" | "en";

export interface FooterLinks {
  privacy_policy_url: string;
  contact_url: string;
  disclaimer_url: string;
}

export interface SiteConfig {
  name: string;
  base_url: string;
  ascii_art: string;
  footer: {
    prompt: string;
    links: FooterLinks;
  };
  og_image_file: string;
}

export interface LanguageConfig {
  html_lang: string;
  current_language_label: string;
  footer_privacy_policy_label: string;
  footer_contact_label: string;
  footer_disclaimer_label: string;
  index_page_title_template: string;
  index_meta_description: string;
}

export interface SiteContent {
  site: SiteConfig;
  languages: Record<Lang, LanguageConfig>;
}
