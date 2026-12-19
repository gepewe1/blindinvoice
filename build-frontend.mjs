// Bundle frontend/live.js (+ @zama-fhe/sdk + viem + TFHE WASM) into
// frontend/bundle.js + hashed chunks for static hosting (GitHub Pages).
// Lazy-loaded by index.html on first live use; the demo path never fetches
// it. Code-splitting keeps every file < ~2 MB so the bundle can be pushed
// through the GitHub connector in a few commits (a single 6.3 MB file
// exceeds its request limit, HTTP 413).
import { build } from "esbuild";
import fs from "node:fs";

for (const f of fs.readdirSync("frontend")) {
  if (f === "bundle.js" || /^chunk-.*\.js$/.test(f)) fs.unlinkSync(`frontend/${f}`);
}
await build({
  entryPoints: ["frontend/live.js"],
  bundle: true,
  splitting: true,
  format: "esm",
  platform: "browser",
  minify: true,
  // @fhevm/sdk references node:url only on its CommonJS/Node path; in the
  // browser ESM path import.meta.url is used instead.
  external: ["node:url"],
  outdir: "frontend",
  entryNames: "bundle",
  chunkNames: "chunk-[hash]",
});
console.log("built frontend/bundle.js + chunks");
