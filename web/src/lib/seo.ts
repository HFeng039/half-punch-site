import { siteConfig } from "../config/site";

export function canonicalHref(route: string): string | null {
  if (!siteConfig.siteUrl) return null;
  return `${siteConfig.siteUrl}${route}`;
}

export function fullTitle(pageTitle: string): string {
  return siteConfig.shortName ? `${pageTitle} | ${siteConfig.shortName}` : pageTitle;
}

export function absoluteAsset(pathname: string | null | undefined): string | null {
  if (!pathname || !siteConfig.siteUrl) return null;
  return `${siteConfig.siteUrl}${pathname}`;
}
