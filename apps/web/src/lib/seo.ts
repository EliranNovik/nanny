import { useEffect } from "react";

/** Canonical production origin. Keep sitemap, robots, and page tags on this host. */
export const SITE_ORIGIN = "https://www.tebnu.com";
export const SITE_NAME = "Tebnu";
export const DEFAULT_TITLE = "Tebnu";
export const DEFAULT_DESCRIPTION =
  "Tebnu is a local help app. Find trusted helpers for home, childcare, cooking, errands, and more — or offer your skills nearby.";

export function absoluteUrl(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_ORIGIN}${normalized}`;
}

function setMetaByName(name: string, content: string) {
  let el = document.querySelector(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute("name", name);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function setMetaByProperty(property: string, content: string) {
  let el = document.querySelector(`meta[property="${property}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute("property", property);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function setCanonical(href: string) {
  let el = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.href = href;
}

export function formatPageTitle(title: string): string {
  const trimmed = title.trim();
  if (!trimmed || trimmed === DEFAULT_TITLE) return DEFAULT_TITLE;
  if (trimmed.toLowerCase().includes("tebnu")) return trimmed;
  return `${trimmed} · ${SITE_NAME}`;
}

export function applyPageSeo({
  title,
  description,
  path,
  image,
  noindex,
  type = "website",
}: {
  title: string;
  description?: string;
  path: string;
  image?: string;
  noindex?: boolean;
  type?: "website" | "article" | "profile";
}) {
  const nextTitle = formatPageTitle(title);
  const nextDescription = description?.trim() || DEFAULT_DESCRIPTION;
  const url = absoluteUrl(path);

  document.title = nextTitle;
  setMetaByName("description", nextDescription);
  setMetaByName("robots", noindex ? "noindex, nofollow" : "index, follow");
  setMetaByProperty("og:title", nextTitle);
  setMetaByProperty("og:description", nextDescription);
  setMetaByProperty("og:url", url);
  setMetaByProperty("og:type", type);
  setMetaByName("twitter:title", nextTitle);
  setMetaByName("twitter:description", nextDescription);
  if (image?.trim()) {
    const imageUrl = absoluteUrl(image.trim());
    setMetaByProperty("og:image", imageUrl);
    setMetaByProperty("og:image:secure_url", imageUrl);
    setMetaByName("twitter:card", "summary_large_image");
    setMetaByName("twitter:image", imageUrl);
  }
  setCanonical(url);
}

export function usePageSeo({
  title,
  description,
  path,
  image,
  noindex,
}: {
  title: string;
  description?: string;
  path: string;
  image?: string;
  noindex?: boolean;
}) {
  useEffect(() => {
    applyPageSeo({ title, description, path, image, noindex });
  }, [title, description, path, image, noindex]);
}
