import { siteConfig } from "../config/site";

export function canonicalHref(route: string): string | null {
  if (!siteConfig.siteUrl) return null;
  return `${siteConfig.siteUrl}${route}`;
}

export function fullTitle(pageTitle: string, site: { shortName?: string | null } = siteConfig): string {
  const brand = site.shortName;
  if (!brand) return pageTitle;

  const escapedBrand = brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const brandPattern = new RegExp(`(^|[^\\p{L}\\p{N}])${escapedBrand}([^\\p{L}\\p{N}]|$)`, "u");
  return brandPattern.test(pageTitle) ? pageTitle : `${pageTitle} | ${brand}`;
}

export function absoluteAsset(pathname: string | null | undefined): string | null {
  if (!pathname || !siteConfig.siteUrl) return null;
  return `${siteConfig.siteUrl}${pathname}`;
}
