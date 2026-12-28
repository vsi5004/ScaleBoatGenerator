import { stl as validateSTL } from "../site/stl.js";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { extname, resolve, sep } from "node:path";
import assert from "node:assert/strict";

const embedded = process.argv.includes("--portfolio");
const dist = process.argv.includes("--dist");
const base = dist ? "/tools/marina-editor/" : "/tools/marina/";
const root = resolve(
  embedded ? "results/astro-check/dist" : dist ? "dist" : "site",
);
const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
  ".json": "application/json",
  ".png": "image/png",
  ".webp": "image/webp",
};
const server = createServer((req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  const prefix = embedded ? "/" : base;
  const file = resolve(
    root,
    decodeURIComponent(path.slice(prefix.length)) +
      (path.endsWith("/") ? "index.html" : ""),
  );
  if (!path.startsWith(prefix) || !file.startsWith(root + sep)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const data = readFileSync(file);
    res
      .writeHead(200, {
        "Content-Type": mime[extname(file)] || "application/octet-stream",
      })
      .end(data);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;
mkdirSync("results/browsers", { recursive: true });
async function check(name, engine) {
  const result = { name, errors: [], screens: [] };
  let browser, page, host;
  try {
    browser = await engine.launch(
      name === "chromium" ? { args: ["--enable-unsafe-swiftshader"] } : {},
    );
    result.version = browser.version();
    host = page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      colorScheme: "dark",
      hasTouch: true,
      acceptDownloads: true,
    });
    page.setDefaultTimeout(25000);
    page.on("pageerror", (e) => result.errors.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400) result.errors.push(r.url());
    });
    await page.route("**/*", (route) => {
      if (
        embedded &&
        route
          .request()
          .url()
          .startsWith("https://static.cloudflareinsights.com/")
      )
        return route.abort();
      if (
        [origin + "/", "blob:" + origin + "/"].some((prefix) =>
          route.request().url().startsWith(prefix),
        )
      )
        return route.continue();
      result.errors.push(route.request().url());
      return route.abort();
    });
    await host.goto(origin + base);
    if (embedded) {
      const frame = host.locator("iframe");
      await frame.waitFor();
      page = host.frameLocator("iframe");
      await page.locator("body.embedded").waitFor();
      await host.locator("#theme-toggle:visible").first().click();
      await page.locator("body:not(.dark)").waitFor();
      await host.locator("#theme-toggle:visible").first().click();
      await page.locator("body.dark").waitFor();
      result.theme = true;
    }
    const ready = () => page.locator("#export:enabled").waitFor();
    await ready();
    result.preview = await page.locator("#status").innerText();
    for (const [width, height] of [
      [390, 844],
      [320, 568],
      [568, 320],
      [844, 390],
      [768, 1024],
      [1366, 768],
    ]) {
      await host.setViewportSize({ width, height });
      await page.locator("nav button").nth(2).tap();
      const layout = await page.locator("body").evaluate(() => {
        const rect = (s) => document.querySelector(s).getBoundingClientRect();
        const controls = document.querySelector("aside");
        return {
          canvas: Math.round(rect("canvas").height),
          overflow: Math.max(
            document.documentElement.scrollWidth - innerWidth,
            controls.scrollWidth - controls.clientWidth,
            rect("nav").right - innerWidth,
          ),
          nav: rect("nav").left,
        };
      });
      result.screens.push({ width, ...layout });
      await host.screenshot({
        path:
          "results/browsers/" +
          (embedded ? "portfolio-" : "") +
          name +
          width +
          ".png",
      });
      assert.ok(
        layout.canvas > (embedded ? 85 : 100) &&
          layout.overflow < 2 &&
          layout.nav >= 0,
        JSON.stringify(layout),
      );
    }
    await host.setViewportSize({ width: 390, height: 844 });
    await page.locator("#expand").tap();
    assert.ok(await page.locator("aside").isHidden());
    await page.locator("#expand").tap();
    const length = page.locator("#controls input[type=number]").first();
    await length.fill("0");
    await page.locator("output.error").waitFor();
    assert.ok(await page.locator("#export").isDisabled());
    await page.locator("#reset").tap();
    await ready();
    result.invalidRecovered = true;
    await page.locator("#choose").tap();
    assert.equal(await page.locator("#library button").count(), 17);
    await page
      .locator("#library button")
      .filter({ hasText: /yacht/i })
      .first()
      .tap();
    await ready();
    await page.locator("#controls select").first().selectOption("148");
    await ready();
    assert.match(await page.locator("#family").innerText(), /148/);
    const saving = host.waitForEvent("download");
    await page.locator("#save").tap();
    const json = readFileSync(await (await saving).path());
    assert.equal(JSON.parse(json).scale, 148);
    await page.locator("#reset").tap();
    await ready();
    await page.locator("#file").setInputFiles({
      name: "test.json",
      mimeType: "application/json",
      buffer: json,
    });
    await page.locator("#family").filter({ hasText: "148" }).waitFor();
    await ready();
    result.roundTrip = true;
    const event = host.waitForEvent("download");
    await page.locator("#export").tap();
    const file = await event;
    const stl = readFileSync(await file.path());
    result.faces = stl.readUInt32LE(80);
    assert.ok(result.faces > 1000 && stl.length === 84 + result.faces * 50);
    const xyz = new Float32Array(result.faces * 9);
    for (let i = 0; i < result.faces; i++)
      for (let j = 0; j < 9; j++)
        xyz[9 * i + j] = stl.readFloatLE(96 + 50 * i + j * 4);
    validateSTL(xyz);
    result.closed = true;
    assert.deepEqual(result.errors, []);
    result.ok = true;
  } catch (e) {
    result.failure = e.message.slice(0, 360);
    result.status = await page
      ?.locator("#status")
      .textContent({ timeout: 500 })
      .catch(() => null);
    process.exitCode = 1;
  } finally {
    await browser?.close();
  }
  console.log(JSON.stringify(result));
  writeFileSync(
    "results/browsers/" + (embedded ? "portfolio-" : "") + name + ".json",
    JSON.stringify(result, null, 2),
  );
}
try {
  for (const [name, engine] of Object.entries({ chromium, firefox, webkit }))
    if (
      !process.argv[2] ||
      process.argv[2] === "--portfolio" ||
      name.match(process.argv[2])
    )
      await check(name, engine);
} finally {
  server.close();
}
