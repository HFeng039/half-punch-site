import type { APIRoute } from "astro";
import { siteConfig } from "../config/site";

export const GET: APIRoute = () => {
  const lines = ["User-agent: *", "Allow: /", "Disallow: /cdn-cgi/"];
  if (siteConfig.siteUrl) lines.push("", `Sitemap: ${siteConfig.siteUrl}/sitemap-index.xml`);
  return new Response(`${lines.join("\n")}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
