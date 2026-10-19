import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type { Plugin, ResolvedConfig } from "vite";

// Keep our push worker and version its public shell against the actual build.
export function pwa(): Plugin {
  let config: ResolvedConfig;
  return {
    name: "oestegou-pwa",
    apply: "build",
    configResolved(value) { config = value; },
    closeBundle() {
      const directory = path.resolve(config.root, config.build.outDir);
      const assets = readdirSync(path.join(directory, "assets")).filter((name) => /\.(js|css|woff2?|png|svg)$/.test(name)).map((name) => `/assets/${name}`);
      const shell = ["/", "/offline.html", "/appearance.js", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/maskable-512.png", "/icons/apple-touch-icon.png", "/icons/badge-96.png", ...assets];
      const worker = readFileSync(path.join(config.publicDir, "sw.js"), "utf8");
      const hash = createHash("sha256").update(worker);
      for (const file of shell) hash.update(readFileSync(path.join(directory, file === "/" ? "index.html" : file.slice(1))));
      writeFileSync(path.join(directory, "sw.js"), worker.replace('"__BUILD_VERSION__"', JSON.stringify(hash.digest("hex").slice(0, 16))).replace('/* __PRECACHE__ */', `...${JSON.stringify(shell)},`));
    },
  };
}
