import { Worker, isMainThread, workerData } from "node:worker_threads";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createKernel } from "../site/kernel.js";
import { assemble } from "../site/boats.js";
import { normalize } from "../site/settings.js";
import { sequence } from "../site/random.js";
import { plan } from "../site/plan.js";
import { stl } from "../site/stl.js";
const cat = JSON.parse(readFileSync("site/catalog.json"));
const folder = "results/campaign";
const scales = [87, 96, 100, 120, 144, 148, 150, 160, 192, 200, 220];
function mutate(base, seed) {
  const c = structuredClone(base),
    { random, below } = sequence(seed);
  const groups = Object.entries(cat.fitting_controls[c.family]);
  for (let i = 0; i < 6; i++) {
    const [group, fields] = groups[below(groups.length)];
    const keys = Object.keys(fields),
      key = keys[below(keys.length)],
      spec = fields[key],
      o = c.fittings[group];
    if ("enabled" in o) o.enabled = true;
    o[key] = spec.enum
      ? spec.enum[below(spec.enum.length)]
      : spec.type === "boolean"
        ? !o[key]
        : spec.type === "integer"
          ? spec.minimum + below(spec.maximum - spec.minimum + 1)
          : Number(
              (spec.minimum + random() * (spec.maximum - spec.minimum)).toFixed(
                3,
              ),
            );
  }
  if (c.gear)
    Object.assign(c.gear, {
      join_bow: random() < 0.6,
      taper_bow: random() < 0.35,
      taper_stern: random() < 0.65,
      taper_percent: 10 + below(31),
    });
  const motor = c.power || c.open_power;
  if (motor)
    Object.assign(motor, {
      outboards: 1 + below(4),
      size_percent: 75 + below(25),
      tilt_deg: below(31),
      mount: random() < 0.5 ? "offset" : "transom",
    });
  if ((c.sloop || c.cat_rig) && random() < 0.3)
    c.wire_mast = cat.presets.wiretraditional25.wire_mast;
  return c;
}
async function run({ family, n, index }) {
  const g = await createKernel(readFileSync("site/fleet.wasm"));
  const results = [];
  for (let i = 0; i < n; i++) {
    const group = Math.floor(i / 10),
      scale = scales[group % scales.length];
    const seed = 20261217 + index * 100000 + i * 100;
    const [{ config: base }] = plan(cat, {
      seed: seed - (i % 10) * 100,
      selection: family,
      count: 1,
      scale,
    });
    let c,
      rejections = 0;
    while (!c) {
      try {
        c = normalize(cat, mutate(base, seed + rejections));
      } catch (e) {
        if (++rejections === 20) throw e;
      }
    }
    const fine = i % 10 === 9;
    const record = { family, i, seed, scale, fine, rejections };
    g.begin(c.printer, fine);
    try {
      assemble(g, c, cat);
      const m = g.printable();
      stl(m.xyz);
      record.triangles = m.triangles;
      g.finish(true);
    } catch (e) {
      record.error = e.message || String(e);
      record.config = c;
      g.finish(false);
      console.error(family, i, record.error.slice(0, 160));
    }
    results.push(record);
    if ((i + 1) % 10 === 0 || i + 1 === n)
      writeFileSync(folder + "/" + family + ".json", JSON.stringify(results));
  }
  console.log(
    family,
    results.length,
    results.filter((t) => t.error).length,
    "errors",
  );
}
if (isMainThread) {
  mkdirSync(folder, { recursive: true });
  const jobs = Object.keys(cat.families)
    .map((family, index) => ({
      family,
      index,
      n: Number(process.argv[2] || 200),
    }))
    .filter((j) => !process.argv[3] || j.family.match(process.argv[3]));
  const queue = jobs.slice();
  async function stream() {
    while (queue.length) {
      const job = queue.shift();
      await new Promise((resolve, reject) => {
        const worker = new Worker(new URL(import.meta.url), {
          workerData: job,
        });
        worker.on("error", reject);
        worker.on("exit", (code) =>
          code ? reject(Error(job.family + " stopped")) : resolve(),
        );
      });
    }
  }
  await Promise.all(Array.from({ length: 6 }, stream));
  const rows = jobs.flatMap((j) =>
    JSON.parse(readFileSync(folder + "/" + j.family + ".json")),
  );
  const errors = rows.filter((t) => t.error);
  console.log(
    rows.length,
    "builds",
    rows.filter((t) => t.fine).length,
    "print quality",
    errors.length,
    "failures",
  );
  if (errors.length) process.exitCode = 1;
  if (!process.argv[3]) await import("./summary.js");
} else await run(workerData);
