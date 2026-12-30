import { plan } from "./plan.js";
import { sectionForPart } from "./picking.js";
import { viewer } from "./view.js";
import { fields, normalize, spec } from "./settings.js";
const $ = (s) => document.querySelector(s);
const el = (tag, text = "") =>
  Object.assign(document.createElement(tag), { textContent: text });
const title = (s) =>
  s.replaceAll("_", " ").replace(/^./, (x) => x.toUpperCase());
const status = (message, type = "") => {
  $("#status").className = type;
  $("#status").textContent = message;
};
// The Astro wrapper owns navigation and theme. Only read a same-origin parent.
if (
  window.parent !== window &&
  new URLSearchParams(location.search).has("embed")
) {
  document.body.classList.add("embedded");
  if (
    document.referrer &&
    new URL(document.referrer).origin === location.origin
  ) {
    const root = window.parent.document.documentElement;
    const sync = () =>
      document.body.classList.toggle("dark", !root.classList.contains("light"));
    new MutationObserver(sync).observe(root, {
      attributes: true,
      attributeFilter: ["class"],
    });
    sync();
  }
}
const expand = $("#expand");
function togglePreview(only) {
  document.body.classList.toggle("expanded", only);
  expand.setAttribute("aria-expanded", String(!only));
  expand.textContent = only ? "Edit" : "Expand";
  expand.title = only ? "Show boat settings" : "Expand boat preview";
}
expand.onclick = () =>
  togglePreview(!document.body.classList.contains("expanded"));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("dialog").open) togglePreview(false);
});
const cat = await (await fetch("./catalog.json")).json();
function startViewer() {
  try {
    return viewer($("canvas"), selectPart);
  } catch (error) {
    status(
      "The 3D preview needs WebGL 2. Enable hardware acceleration or try another browser.",
      "error",
    );
    throw error;
  }
}
const view = startViewer();
const worker = new Worker("./worker.js", { type: "module" });
const form = $("form");
let key,
  c,
  version = 0,
  built = -1,
  pending = null,
  active = null,
  timer,
  reset = true;
const dimension = (a) => a.map((x) => x.toFixed(2)).join(" × ") + " mm";
function download(ext, data, name = key) {
  const a = el("a");
  a.href = URL.createObjectURL(
    new Blob([data], {
      type:
        ext === "json"
          ? "application/json"
          : ext === "zip"
            ? "application/zip"
            : "model/stl",
    }),
  );
  a.download = name + "-1-" + c.scale + "." + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function start() {
  if (active || !pending) return;
  active = pending;
  pending = null;
  status(active.exporting ? "Starting export" : "Building preview", "busy");
  worker.postMessage({ key, ...active, known: view.known() });
}
function edit(reframe = false) {
  reset ||= reframe;
  const id = ++version;
  $("#export").disabled = true;
  pending = null;
  clearTimeout(timer);
  $("#family").textContent = cat.families[c.family] + " · 1:" + c.scale;
  $("h1").textContent =
    c.length_ft + "′ " + cat.labels[key].split("′ ")[1].split(" ·")[0];
  $("#advice").textContent = "";
  status("Updating…", "busy");
  timer = setTimeout(
    () => {
      try {
        if (!form.checkValidity())
          throw Error("Check the highlighted settings");
        pending = { c: normalize(cat, c), id };
        start();
      } catch (e) {
        status(e.message + " · Previous preview retained", "error");
      }
    },
    reframe ? 0 : 16,
  );
}
worker.onerror = (e) => {
  lock(false);
  status(e.message || "Unable to start CAD worker", "error");
  active = null;
};
worker.onmessage = ({ data: m }) => {
  if (m.partial) {
    if (active.id === version) view.update(m.partial, true);
    return;
  }
  if (m.stage) {
    if (active.id === version) status(m.stage, "busy");
    return;
  }
  if (active.id === version) {
    if (active.exporting) lock(false);
    const inspection = m.report?.inspection ?? m.inspection;
    if (inspection) $("#advice").textContent = inspection.warnings.join(" ");
    if (m.zip) {
      download("zip", m.zip, "fleet-" + active.batch.seed);
      status(active.batch.count + " boats checked and archived");
    } else if (m.error) status(m.error, "error");
    else if (m.bytes) {
      download("stl", m.bytes);
      status("STL exported");
    } else {
      const result = view.update(m.layers, reset);
      reset = false;
      built = version;
      status("");
      $("#report").textContent = dimension(result.size) +
        (m.wire ? "   ·   Cut wire to " + m.wire.toFixed(2) + " mm" : "");
    }
    $("#export").disabled = built !== version;
  }
  active = null;
  start();
};
$("#export").onclick = () => {
  lock(true);
  pending = { id: version, c: normalize(cat, c), exporting: true };
  start();
};
const spacingInputs = new Set();
function configureNumber(input, schema, value) {
  input.type = "number";
  input.required = true;
  const { minimum, exclusiveMinimum, maximum } = schema;
  const integer = schema.type === "integer";
  if ((minimum ?? exclusiveMinimum) >= 0)
    input.inputMode = integer ? "numeric" : "decimal";
  if (maximum != null) input.max = maximum;
  if (integer) {
    input.step = 1;
    if (minimum != null) input.min = minimum;
    if (exclusiveMinimum != null) input.min = Math.floor(exclusiveMinimum) + 1;
    return;
  }
  const range = maximum - (minimum ?? exclusiveMinimum);
  input.step = range <= 0.2 ? 0.001 : range <= 1 ? 0.01 : 0.1;
  // A native min would anchor the spinner grid to the lower bound (e.g.
  // 0.75 ft). Anchor it to the entered value so imported precision survives.
  function syncStepBase() {
    const n = input.valueAsNumber;
    if (Number.isFinite(n)) input.defaultValue = input.value;
    input.setCustomValidity(
      n < minimum ? "Minimum: " + minimum :
      n <= exclusiveMinimum ? "Must exceed " + exclusiveMinimum : "",
    );
  }
  input.value = value;
  syncStepBase();
  input.addEventListener("input", syncStepBase);
}
function field(box, obj, k, p) {
  const s = spec(cat, p);
  const text = (
    s.enum && s.title?.startsWith("Engine") ? title(k) : s.title || title(k)
  ).replace(
    / (Ft|Mm|In|Rad|Deg)$/,
    (unit) => " (" + unit.trim().toLowerCase() + ")",
  );
  const label = el("label", text);
  const input = el(s.enum ? "select" : "input");
  if (s.enum)
    for (const name of s.enum) input.add(new Option(title(name), name));
  if (s.type === "boolean") {
    input.type = "checkbox";
    input.checked = obj[k];
    label.prepend(input);
  } else {
    if (!s.enum) configureNumber(input, s, obj[k]);
    input.value = obj[k];
    label.append(input);
  }
  input.title =
    s.description ||
    [s.minimum, s.maximum].filter((v) => v != null).join(" – ");
  if (k === "max_span_mm") spacingInputs.add(input);
  input.oninput = () => {
    if (k === "max_span_mm") {
      for (const other of spacingInputs) {
        if (other === input) continue;
        other.value = input.value;
        other.defaultValue = input.value;
        other.setCustomValidity(input.validationMessage);
      }
    }
    obj[k] = s.enum
      ? input.value
      : s.type === "boolean"
        ? input.checked
        : input.valueAsNumber;
    if (obj === c.fittings?.bow_seating && k === "enabled") controls();
    edit(
      ["scale", "length_ft", "beam_ft", "freeboard_ft", "mast_ratio"].includes(
        k,
      ),
    );
  };
  box.append(label);
  return label;
}
function section(name, expanded = false) {
  const box = el("div");
  box.className = "fields";
  if (expanded) form.append(box);
  else {
    const group = el("details");
    group.append(el("summary", name), box);
    form.append(group);
  }
  return box;
}
function selectPart(part, surface) {
  if (!c || built !== version) return;
  const key = surface ?? sectionForPart(part, c);
  const fields = form.querySelector(`[data-section="${key}"]`);
  const panel = fields?.closest("details");
  if (!panel) return;
  togglePreview(false);
  panel.open = true;
  const summary = panel.querySelector("summary");
  const target = ["Stanchions", "Bridge rail posts"].includes(part)
    ? fields.querySelector("input[data-spacing]") ?? summary
    : summary;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "center" });
}
function controls() {
  const opened = new Set(
    [...form.querySelectorAll("details[open] summary")].map(
      (s) => s.textContent,
    ),
  );
  spacingInputs.clear();
  form.replaceChildren();
  const main = section("", true);
  for (const k of ["length_ft", "beam_ft", "freeboard_ft"])
    field(main, c, k, cat.schema.properties[k]);
  const label = el("label", "Scale"),
    select = el("select");
  for (const n of [87, 96, 100, 120, 144, 148, 150, 160, 192, 200, 220])
    select.add(new Option("1:" + n, n));
  select.add(new Option("Custom", "custom"));
  select.value = c.scale;
  if (!select.value) select.value = "custom";
  label.append(select);
  main.append(label);
  const manual = field(main, c, "scale", {
    ...cat.schema.properties.scale,
    title: "Custom 1 : n",
  });
  manual.hidden = select.value !== "custom";
  select.onchange = () => {
    if (select.value === "custom") {
      manual.hidden = false;
      manual.querySelector("input").select();
    } else {
      c.scale = +select.value;
      controls();
      edit(true);
    }
  };
  const hull = section("Hull shape");
  hull.dataset.section = "hull";
  for (const k of ["bow_rise", "stern_rise", "bow_rake", "stern_rake"])
    field(hull, c, k, cat.schema.properties[k]);
  function group(key, name, obj, props) {
    const box = section(name);
    box.dataset.section = key;
    for (const k of Object.keys(obj)) {
      if (obj === c.gear && k === "hatch" && c.fittings?.bow_seating?.enabled) continue;
      field(box, obj, k, props[k]);
    }
    if (["gear", "side_rails", "bridge_rails"].includes(key)) {
      const spacing = field(box, c.printer, "max_span_mm", {
        ...fields(cat, "printer").max_span_mm,
        title: "Max post spacing (mm)",
        description: "Maximum distance between supports on the printed model. Shorter spans add posts.",
      });
      spacing.querySelector("input").dataset.spacing = "";
    }
    return box;
  }
  function option(k, text, defaults) {
    const lab = el("label", text),
      input = el("input");
    input.type = "checkbox";
    input.checked = !!c[k];
    input.onchange = () => {
      c[k] = input.checked ? structuredClone(defaults) : null;
      controls();
      edit(true);
    };
    lab.prepend(input);
    main.append(lab);
  }
  if (c.sloop || c.cat_rig)
    option(
      "wire_mast",
      "Separate wire mast",
      cat.presets.wiremodern40.wire_mast,
    );
  if (c.sloop || c.power || c.open_power || c.trawler || c.yacht)
    option("gear", "Deck hardware", cat.presets.cruiser32.gear);
  const groups = {
    gear: "Railings & hatch",
    power: "Outboards & cabin",
    open_power: "Outboards & windshield",
    sloop: "Sloop",
    catamaran: "Twin hulls",
    cat_rig: "Sailing rig",
    wire_mast: "Mast socket",
    dinghy: "Dinghy",
    trawler: "Wheelhouse & deck",
    yacht: "Flybridge",
  };
  for (const [k, name] of Object.entries(groups))
    if (c[k]) group(k, name, c[k], fields(cat, k));
  const seating = c.fittings?.bow_seating;
  if (seating) {
    const box = group("bow_seating", "Bow seating", seating, cat.fitting_controls[c.family].bow_seating);
    box.append(el("small", c.family === "runabout"
      ? "Replaces foredeck boards, hatch and bow locker while enabled."
      : "Replaces foredeck boards and hatch while enabled."));
  }
  for (const [k, o] of Object.entries(c.fittings || {}))
    if (k !== "kind" && k !== "bow_seating" &&
        !(seating?.enabled && (k === "hatch" || k === "foredeck" ||
          (k === "locker" && c.family === "runabout"))))
      group(
        k,
        k === "rod_holders" ? "Roof rod holders" : k === "radome" ? "Radar" : title(k),
        o,
        cat.fitting_controls[c.family][k],
      );
  group("printer", "Printer settings", c.printer, fields(cat, "printer"));
  for (const group of form.querySelectorAll("details"))
    group.open = opened.has(group.firstChild.textContent);
}
function card(btn, id) {
  const img = el("img");
  img.alt = "";
  img.src = "./boats/" + cat.thumbnails[id];
  btn.replaceChildren(img, el("span", cat.labels[id]));
}
function load(id, data = cat.presets[id]) {
  const next = normalize(cat, data);
  c = next;
  key = id;
  card($("#choose"), key);
  controls();
  edit(true);
  $("aside").scrollTop = 0;
}
for (const id of Object.keys(cat.presets)) {
  const btn = el("button");
  card(btn, id);
  $("#library").append(btn);
  btn.onclick = () => {
    const draft = structuredClone(cat.presets[id]);
    if (Number.isInteger(c.scale) && c.scale >= 87 && c.scale <= 220)
      draft.scale = c.scale;
    load(id, draft);
    $("dialog").close();
  };
}
$("#choose").onclick = () => $("dialog").showModal();
$("#close").onclick = () => $("dialog").close();
$("#reset").onclick = () => load(key);
$("#save").onclick = () => {
  try {
    download("json", JSON.stringify(normalize(cat, c), null, 2));
  } catch (e) {
    status(e.message, "error");
  }
};
$("#import").onclick = () => $("#file").click();
$("#file").onchange = async (e) => {
  try {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 1000000) throw Error("Settings file too large");
    const data = normalize(cat, JSON.parse(await file.text()));
    const options = Object.keys(cat.presets).filter(
      (k) => cat.presets[k].family === data.family,
    );
    const id =
      options.find((k) =>
        ["power", "sloop", "wire_mast", "gear"].every(
          (prop) => !!cat.presets[k][prop] === !!data[prop],
        ),
      ) || options[0];
    load(id, data);
  } catch (error) {
    status(error.message, "error");
  } finally {
    e.target.value = "";
  }
};
for (const name of ["3D", "Side", "Top", "Bow", "Stern"]) {
  const btn = el("button", name);
  btn.setAttribute("aria-pressed", name === "3D");
  btn.onclick = () => {
    for (const item of $("nav").children)
      item.setAttribute("aria-pressed", item === btn);
    view.fit(name);
  };
  $("nav").append(btn);
}
function lock(busy) {
  $("aside").inert = busy;
  $("#export").disabled = busy || built !== version;
}
for (const [value, text] of Object.entries(cat.mixes))
  $("#mix").add(new Option(text, value));
for (const [value, text] of Object.entries(cat.families))
  $("#mix").add(new Option(text + " only", value));
$("#mix").value = cat.random_mix;
function options() {
  return {
    selection: $("#mix").value,
    scale: c.scale,
    count: $("#count").valueAsNumber,
    seed: $("#seed").valueAsNumber,
  };
}
$("#random").onclick = () => {
  try {
    const opts = options();
    const [item] = plan(cat, { ...opts, count: 1 });
    load(item.preset, item.config);
    $("#seed").value = opts.seed + 1;
  } catch (e) {
    status(e.message, "error");
  }
};
$("#batch").onclick = () => {
  if (active || pending || built !== version) {
    status("Wait for a valid preview before exporting", "error");
    return;
  }
  lock(true);
  pending = { id: version, batch: options(), exporting: true };
  start();
};
form.onsubmit = (e) => e.preventDefault();
load(cat.default_preset);
