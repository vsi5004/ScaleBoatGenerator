import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { zipSync } from "fflate";
import assert from "node:assert/strict";

// Only the entry point and version marker change in place. Existing tabs
// keep resolving modules, workers and loft bundles from their original build.
const commit = process.env.GITHUB_SHA ?? "local";
assert.match(commit, /^(local|[a-f0-9]{40})$/);
const prefix = "builds/" + commit + "/";
const read = (name) => readFileSync("site/" + name);
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const manifest = JSON.parse(read("lofts/index.json"));
assert.equal(sha(read("fleet.wasm")), manifest.engine);
assert.equal(sha(gunzipSync(read("fleet.wasm.gz"))), manifest.engine);
for (const id of Object.keys(JSON.parse(read("catalog.json")).presets)) {
  for (const suffix of [".bin", "-print.bin"]) {
    const file = id + suffix;
    assert.equal(sha(read("lofts/" + file)), manifest.bundles[file], file);
  }
}
const files = {};
function add(name, bytes) {
  const path = "dist/" + name;
  mkdirSync(path.slice(0, path.lastIndexOf("/")), { recursive: true });
  writeFileSync(path, bytes);
  files[name] = bytes;
}
function assets(dir = "") {
  for (const item of readdirSync("site/" + dir, { withFileTypes: true })) {
    const path = dir + item.name;
    if (item.isDirectory() && ["boats", "lofts"].includes(path))
      assets(path + "/");
    else if (
      item.isFile() &&
      /\.(js|css|webp|bin|wasm|gz|json|md|txt)$/.test(path)
    )
      add(prefix + path, read(path));
  }
}
assets();
const html = read("index.html").toString();
assert.ok(html.includes("<head>"));
add(
  "index.html",
  Buffer.from(
    html.replace("<head>", '<head>\n    <base href="./' + prefix + '">'),
  ),
);
add("version.json", Buffer.from(JSON.stringify({ commit }) + "\n"));
add(".htaccess", readFileSync("scripts/headers.conf"));
const archive = zipSync(files, { level: 6, mtime: new Date(2000, 0, 1) });
mkdirSync("release", { recursive: true });
writeFileSync("release/marina-dist.zip", archive);
writeFileSync("release/SHA256SUMS", sha(archive) + "  marina-dist.zip\n");
console.log(
  commit,
  Object.keys(files).length,
  "files",
  archive.length,
  "bytes",
);
