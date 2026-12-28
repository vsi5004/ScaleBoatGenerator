import { sequence } from "./random.js";
import { normalize } from "./settings.js";

function variation(base, t, year, random) {
  const c = structuredClone(base);
  const round = (v, n = 2) => Number(v.toFixed(n));
  const pick = (a, b) => a + random() * (b - a);
  c.length_ft = round(pick(t.minimum_ft, t.maximum_ft), 1);
  const factor = c.length_ft / base.length_ft;
  c.beam_ft = round(c.beam_ft * factor * pick(0.955, 1.045));
  c.freeboard_ft = round(c.freeboard_ft * factor * pick(0.93, 1.07));
  c.bow_rise = round(c.bow_rise * pick(0.86, 1.14), 3);
  if (c.yacht) {
    c.yacht.arch_height_ft = round(c.yacht.arch_height_ft * pick(0.91, 1.08));
    c.yacht.saloon_height_ft = round(
      c.yacht.saloon_height_ft * pick(0.94, 1.06),
    );
  }
  const ratio = c.freeboard_ft / base.freeboard_ft;
  if (c.catamaran) {
    c.catamaran.hull_beam_ft = round(
      c.catamaran.hull_beam_ft * (c.beam_ft / base.beam_ft),
      3,
    );
    c.catamaran.tunnel_height_ft = round(
      c.catamaran.tunnel_height_ft * ratio,
      3,
    );
  }
  if (c.dinghy) {
    c.dinghy.floor_depth_ft = round(c.dinghy.floor_depth_ft * ratio, 3);
    c.dinghy.seat_height_ft = round(c.dinghy.seat_height_ft * ratio, 3);
  }
  if (c.cat_rig) {
    c.cat_rig.mast_ratio = round(pick(1.1, 1.36), 3);
    c.cat_rig.boom_ratio = round(pick(0.34, 0.43), 3);
  }
  if (c.sloop) {
    c.sloop.mast_ratio = round(c.sloop.mast_ratio * pick(0.93, 1.07), 3);
    c.sloop.boom_ratio = round(c.sloop.boom_ratio * pick(0.94, 1.06), 3);
  }
  const motor = c.power || c.open_power;
  if (motor)
    motor.style =
      year < 2000 ? "classic" : c.family === "runabout" ? "sport" : "modern";
  if (c.power) c.power.outboards = year < 1990 || c.length_ft < 30 ? 1 : 2;
  if (c.open_power) {
    c.open_power.outboards =
      c.family === "center_console" && year >= 1995 && c.length_ft >= 27
        ? 2
        : 1;
    c.open_power.windshield_ft = round(
      c.open_power.windshield_ft * pick(0.9, 1.1),
    );
  }
  if (c.trawler) {
    c.trawler.house_height_ft = round(
      c.trawler.house_height_ft * pick(0.92, 1.08),
    );
    c.trawler.stack_height_ft = round(
      c.trawler.stack_height_ft * pick(0.8, 1.3),
    );
  }
  if (c.gear) c.gear.hatch = random() < 0.8;
  return c;
}
export function plan(cat, { seed, selection, count, scale }) {
  if (!Number.isInteger(count) || count < 1 || count > 12)
    throw Error("Choose 1–12 boats");
  const { random, below } = sequence(seed);
  const choices =
    cat.templates[selection] ||
    cat.templates.all.filter((t) => t.family === selection);
  const block = choices.flatMap((t) => Array(t.weight).fill(t));
  if (selection === "balanced")
    for (let i = block.length - 1; i > 0; i--) {
      const j = below(i + 1);
      [block[i], block[j]] = [block[j], block[i]];
    }
  return Array.from({ length: count }, (_, i) => {
    const t =
      selection === "balanced"
        ? block.pop()
        : block[Math.floor(random() * block.length)];
    const year = t.first_year + below(t.last_year - t.first_year + 1);
    const c = variation(cat.presets[t.preset], t, year, random);
    c.scale = scale;
    return {
      id: String(i + 1).padStart(3, "0") + "-" + c.family,
      preset: t.preset,
      year,
      config: normalize(cat, c),
    };
  });
}
