// Retain CPU meshes only. WASM handles are owned by one assembly transaction.
export class LoftCache {
  constructor(limit = 32 * 1024 * 1024) {
    this.limit = limit;
    this.items = new Map();
    this.bytes = 0;
    this.dirty = new Set();
  }
  get(key) {
    const v = this.items.get(key);
    if (v) {
      this.items.delete(key);
      this.items.set(key, v);
    }
    return v;
  }
  set(key, v, record = true) {
    if (this.items.has(key) || v.byteLength > this.limit) return;
    this.items.set(key, v);
    this.bytes += v.byteLength;
    if (record) this.dirty.add(key);
    while (this.bytes > this.limit) {
      const first = this.items.keys().next().value;
      this.bytes -= this.items.get(first).byteLength;
      this.items.delete(first);
      this.dirty.delete(first);
    }
  }
}
