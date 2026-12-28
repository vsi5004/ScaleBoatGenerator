import { gunzipSync } from "./fflate.js";

async function fetchBytes(url) {
  const response = await fetch(url);
  if (!response.ok) throw Error("Missing local file " + url);
  return new Uint8Array(await response.arrayBuffer());
}

export async function unpack(data) {
  if (data[0] !== 31 || data[1] !== 139) return data;
  if (typeof DecompressionStream === "undefined") return gunzipSync(data);
  const stream = new Blob([data])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function digest(bytes) {
  const sum = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(sum), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}
export async function loadEngine() {
  const index = fetch("./lofts/index.json")
    .then((r) => r.json())
    .catch(() => null);
  const bytes = await fetchBytes("./fleet.wasm.gz")
    .then(unpack)
    .catch(() => fetchBytes("./fleet.wasm"));
  const [module, version, manifest] = await Promise.all([
    WebAssembly.compile(bytes),
    digest(bytes).catch(() => null),
    index,
  ]);
  return {
    module,
    version,
    bundles: version && manifest?.engine === version ? manifest.bundles : {},
  };
}

export function restoreBundle(cache, bytes) {
  const size = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
  const header = JSON.parse(
    new TextDecoder().decode(bytes.subarray(4, 4 + size)),
  );
  let pos = size + 4;
  for (const [key, count] of header) {
    const end = pos + 4 * count;
    if (count % 9 || end > bytes.length) throw Error("Incomplete loft bundle");
    cache.set(
      key,
      new Float32Array(
        bytes.buffer.slice(bytes.byteOffset + pos, bytes.byteOffset + end),
      ),
      false,
    );
    pos = end;
  }
}

export async function preload(g, engine, key, quality) {
  const file = key + (quality ? "-print" : "") + ".bin";
  if (!engine.bundles[file] || g.lastFile === file) return;
  try {
    const data = await fetchBytes("./lofts/" + file);
    if ((await digest(data)) !== engine.bundles[file]) return;
    restoreBundle(g.loftCache, await unpack(data));
  } catch {
    /* Offline or incomplete optional assets fall back to the live kernel. */
  } finally {
    g.lastFile = file;
  }
}

// One recent custom preview per family, capped at 2 MiB each. Print geometry
// never reads user-writable preview storage.
export function historyStore(version) {
  const loaded = new Set();
  let timer;
  const db = new Promise((resolve) => {
    if (!version || typeof indexedDB === "undefined") return resolve(null);
    const request = indexedDB.open("marina-fleet-lofts", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("families");
    request.onsuccess = () => resolve(request.result);
    request.onerror = request.onblocked = () => resolve(null);
  }).catch(() => null);
  return {
    async restore(cache, family) {
      if (loaded.has(family)) return;
      loaded.add(family);
      try {
        const database = await db;
        if (!database) return;
        const record = await new Promise((resolve, reject) => {
          const request = database
            .transaction("families")
            .objectStore("families")
            .get(family);
          request.onsuccess = () => resolve(request.result);
          request.onerror = reject;
        });
        if (record?.version === version)
          for (const [key, v] of record.items) {
            if (
              v instanceof Float32Array &&
              v.length % 9 === 0 &&
              v.every(Number.isFinite)
            )
              cache.set(key, v, true);
          }
      } catch {
        /* Private browsing can disable storage. */
      }
    },
    save(g, family) {
      const items = [];
      let bytes = 0;
      for (const key of g.current.keys()) {
        const cache = g.loftCache;
        if (!cache.dirty.has(key)) continue;
        const v = cache.get(key);
        if (bytes + v.byteLength > 2 * 1024 * 1024) continue;
        items.push([key, v]);
        bytes += v.byteLength;
      }
      if (!items.length) return;
      clearTimeout(timer);
      timer = setTimeout(async () => {
        try {
          const database = await db;
          database
            ?.transaction("families", "readwrite")
            .objectStore("families")
            .put({ version, items }, family);
        } catch {
          /* Quota exhaustion must not interrupt generation. */
        }
      }, 350);
    },
  };
}
