import { mkdir } from "node:fs/promises";
import { build } from "esbuild";

const userscriptMetadata = `// ==UserScript==
// @name         Torn Gym Gain Tracker
// @namespace    torn-gym-experiment
// @version      0.2.0
// @author       Dianus of OOPS
// @description  Record observed stat gains, batch size, and happiness around gym clicks.
// @match        https://www.torn.com/gym.php*
// @grant        none
// ==/UserScript==`;

const minify = process.argv.includes("--minify");

await mkdir("dist", { recursive: true });
await build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  minify,
  format: "iife",
  target: "es2022",
  outfile: `dist/gymTracker.user.${minify ? "min." : ""}js`,
  banner: { js: userscriptMetadata },
  legalComments: "none"
});
