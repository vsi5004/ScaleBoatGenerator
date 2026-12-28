import { createServer } from "node:http";
import { readFile, realpath } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
  ".json": "application/json",
  ".png": "image/png",
  ".webp": "image/webp",
};

export async function staticServer(directory, prefix = "/") {
  const root = await realpath(directory);
  return createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      );
      if (!pathname.startsWith(prefix)) {
        res.writeHead(404).end();
        return;
      }
      const name =
        pathname.slice(prefix.length) +
        (pathname.endsWith("/") ? "index.html" : "");
      const path = await realpath(resolve(root, name));
      if (!path.startsWith(root + sep)) {
        res.writeHead(404).end();
        return;
      }
      const data = await readFile(path);
      res
        .writeHead(200, {
          "Content-Type": types[extname(path)] || "application/octet-stream",
        })
        .end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
}
