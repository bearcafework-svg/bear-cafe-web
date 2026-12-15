import { useEffect } from 'react';

export const SITE_URL = (
  import.meta.env.VITE_SITE_URL || 'https://bearcafe4commu.vercel.app'
).replace(/\/$/, '');

export const SITE_NAME = 'Bear Café';
export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-preview.png`;

export const DEFAULT_SEO_TITLE =
  'Bear Café — รวมกลุ่มดิสคอร์ดไทย หาเพื่อนเข้าดิสคอร์ด และเซิร์ฟเวอร์น่าอยู่';
export const DEFAULT_SEO_DESCRIPTION =
  'แพลตฟอร์มรวมกลุ่ม Discord ไทย หาเพื่อนคุย ดิสคอร์ดเกมไทย คอมมูนิตี้พูดคุยและห้องเสียงสด ค้นหาเซิร์ฟเวอร์ดิสคอร์ดที่ใช่และโปรโมทเซิร์ฟเวอร์ฟรีที่ Bear Café';

export interface SeoMetaOptions {
  title: string;
  description: string;
  /** Path starting with "/" (e.g. "/" or "/servers/my-guild"). Used for canonical & og:url. */
  path?: string;
  noindex?: boolean;
  ogImage?: string | null;
  ogType?: 'website' | 'article';
  /** One or more JSON-LD schema objects to inject into <head> */
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>> | null;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  let el = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function buildCanonicalUrl(path = '/'): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${SITE_URL}${normalized === '/' ? '/' : normalized.replace(/\/+$/, '')}`;
}

export function buildBreadcrumbJsonLd(
  items: Array<{ name: string; path: string }>,
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: buildCanonicalUrl(item.path),
    })),
  };
}

/**
 * Synchronizes document title, meta description, canonical link, robots tag,
 * Open Graph / Twitter metadata, and page-specific JSON-LD structured data.
 */
export function useSeoMeta({
  title,
  description,
  path,
  noindex = false,
  ogImage,
  ogType = 'website',
  jsonLd,
}: SeoMetaOptions) {
  const jsonLdSerialized = jsonLd ? JSON.stringify(jsonLd) : '';

  useEffect(() => {
    const canonicalUrl = buildCanonicalUrl(path ?? window.location.pathname);
    const resolvedImage =
      ogImage && /^https?:\/\//i.test(ogImage)
        ? ogImage
        : ogImage
        ? buildCanonicalUrl(ogImage)
        : DEFAULT_OG_IMAGE;

    document.title = title;
    upsertMeta('name', 'description', description);
    upsertMeta('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large');
    upsertCanonical(canonicalUrl);

    upsertMeta('property', 'og:type', ogType);
    upsertMeta('property', 'og:site_name', SITE_NAME);
    upsertMeta('property', 'og:locale', 'th_TH');
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:image', resolvedImage);

    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', description);
    upsertMeta('name', 'twitter:image', resolvedImage);

    // Replace page-level JSON-LD script tags
    document
      .querySelectorAll('script[data-seo-jsonld="page"]')
      .forEach((node) => node.remove());

    if (jsonLdSerialized) {
      const parsed = JSON.parse(jsonLdSerialized);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      list.forEach((schema) => {
        const script = document.createElement('script');
        script.type = 'application/ld+json';
        script.setAttribute('data-seo-jsonld', 'page');
        script.textContent = JSON.stringify(schema);
        document.head.appendChild(script);
      });
    }

    return () => {
      document
        .querySelectorAll('script[data-seo-jsonld="page"]')
        .forEach((node) => node.remove());
    };
  }, [title, description, path, noindex, ogImage, ogType, jsonLdSerialized]);
}
