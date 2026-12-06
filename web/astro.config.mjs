import { fileURLToPath } from "node:url";
import path from "node:path";
import process from "node:process";
import sitemap from "@astrojs/sitemap";
import tailwind from "@astrojs/tailwind";
import { defineConfig } from "astro/config";
import releaseFiles from "./integrations/release-files.mjs";
import { gameDir, published, siteConfig } from "./src/config/site";

const outputDir = process.env.GAME_OUTPUT_DIR
  ? fileURLToPath(new URL(`../${process.env.GAME_OUTPUT_DIR}`, import.meta.url))
  : undefined;

export default defineConfig({
  site: siteConfig.initialized ? siteConfig.siteUrl : "http://localhost:4321",
  output: "static",
  trailingSlash: "always",
  publicDir: path.join(gameDir, "public"),
  outDir: outputDir,
  integrations: [
    tailwind({ applyBaseStyles: false }),
    sitemap({
      serialize(item) {
        const pathname = new URL(item.url).pathname;
        const page = published.find((entry) => entry.route === pathname);
        if (!page) throw new Error(`Sitemap contains an unregistered route: ${pathname}`);
        return { ...item, changefreq: undefined, priority: undefined, lastmod: new Date(`${page.updatedAt}T00:00:00Z`) };
      },
    }),
    releaseFiles({
      engineRoot: fileURLToPath(new URL(".", import.meta.url)),
      gameDir,
      siteConfig,
    }),
  ],
  vite: {
    server: {
      fs: {
        allow: [fileURLToPath(new URL("..", import.meta.url))],
      },
    },
  },
});
