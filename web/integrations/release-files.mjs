import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { computeBuildId } from "../src/lib/build-id.mjs";

const KEY_PATTERN = /^[a-f0-9]{32}\.txt$/;

function atomicWrite(filePath, contents) {
  const temporary = `${filePath}.tmp-${process.pid}`;
  fs.writeFileSync(temporary, contents, { encoding: "utf8", mode: 0o644 });
  fs.renameSync(temporary, filePath);
}

export default function releaseFiles({ engineRoot, gameDir, siteConfig }) {
  let startingBuildId = null;
  return {
    name: "release-files",
    hooks: {
      "astro:build:setup": () => {
        if (!siteConfig.initialized) throw new Error("A production build requires an initialized site and a published home page");
        startingBuildId = computeBuildId(engineRoot, gameDir);
      },
      "astro:build:done": ({ dir }) => {
        if (!startingBuildId) throw new Error("Release buildId was not initialized");
        const endingBuildId = computeBuildId(engineRoot, gameDir);
        if (startingBuildId !== endingBuildId) {
          throw new Error("Build inputs changed during the release build");
        }
        const outputDir = fileURLToPath(dir);
        fs.mkdirSync(outputDir, { recursive: true });
        for (const entry of fs.readdirSync(outputDir, { withFileTypes: true })) {
          if (entry.isFile() && KEY_PATTERN.test(entry.name) && entry.name !== `${siteConfig.indexNow.key}.txt`) {
            fs.rmSync(path.join(outputDir, entry.name));
          }
        }
        const headersSource = path.join(engineRoot, "config", "_headers");
        atomicWrite(path.join(outputDir, "_headers"), fs.readFileSync(headersSource, "utf8"));
        if (siteConfig.indexNow.enabled && /^[a-f0-9]{32}$/.test(siteConfig.indexNow.key ?? "")) {
          atomicWrite(path.join(outputDir, `${siteConfig.indexNow.key}.txt`), siteConfig.indexNow.key);
        }
        atomicWrite(path.join(outputDir, "build-meta.json"), `${JSON.stringify({ buildId: endingBuildId })}\n`);
      },
    },
  };
}
