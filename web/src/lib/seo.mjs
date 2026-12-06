import fs from "node:fs";
import path from "node:path";
import { safeJoin } from "./game-loader.mjs";

export function validateAssetReference(gameDir, assetPath, label) {
  if (!assetPath) return null;
  if (typeof assetPath !== "string" || !assetPath.startsWith("/") || assetPath.includes("..")) {
    throw new Error(`${label} must be a root-relative public asset path`);
  }
  const target = safeJoin(path.join(gameDir, "public"), assetPath.slice(1));
  if (!fs.existsSync(target)) throw new Error(`${label} does not exist: ${assetPath}`);
  const stat = fs.lstatSync(target);
  if (stat.isSymbolicLink()) throw new Error(`${label} must not be a symbolic link: ${assetPath}`);
  if (!stat.isFile()) throw new Error(`${label} is not a regular file: ${assetPath}`);
  return target;
}

export function fullTitle(pageTitle, site) {
  const brand = site?.shortName;
  if (!brand) return pageTitle;

  const escapedBrand = brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const brandPattern = new RegExp(`(^|[^\\p{L}\\p{N}])${escapedBrand}([^\\p{L}\\p{N}]|$)`, "u");
  return brandPattern.test(pageTitle) ? pageTitle : `${pageTitle} | ${brand}`;
}

export function structuredDataForPage({ site, page, content }) {
  const url = `${site.siteUrl}${page.route}`;
  const graph = [{
    "@type": "WebPage",
    "@id": url,
    url,
    name: page.seo.title,
    description: page.seo.description,
    datePublished: page.publishedAt,
    dateModified: page.updatedAt,
  }];
  const faqs = [];
  const collectFaq = (value) => {
    if (Array.isArray(value)) return value.forEach(collectFaq);
    if (!value || typeof value !== "object") return;
    if (value.type === "faq" && Array.isArray(value.items)) {
      for (const item of value.items) {
        if (typeof item.question === "string" && typeof item.answer === "string") {
          faqs.push({ "@type": "Question", name: item.question, acceptedAnswer: { "@type": "Answer", text: item.answer } });
        }
      }
    }
    Object.values(value).forEach(collectFaq);
  };
  collectFaq(content);
  if (faqs.length > 0) graph.push({ "@type": "FAQPage", mainEntity: faqs });
  return { "@context": "https://schema.org", "@graph": graph };
}
