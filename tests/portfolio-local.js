import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const base = "http://127.0.0.1:4327";
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    acceptDownloads: true,
    viewport: { width: 1150, height: 800 },
  });
  p.setDefaultTimeout(16000);
  await p.route("**/*", (r) =>
    r
      .request()
      .url()
      .startsWith(base + "/") ||
    r
      .request()
      .url()
      .startsWith("blob:" + base + "/")
      ? r.continue()
      : r.abort(),
  );
  p.on("pageerror", (e) => console.log("Page error", e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) console.log("HTTP", r.status(), r.url());
  });
  await p.goto(base + "/tools/");
  await p.screenshot({ path: "results/tools-desktop.png" });
  await p.locator("main a").filter({ hasText: "DXF Print" }).click();
  console.log(p.url());
  await p.locator("#demo").click();
  await p.locator("#stat-size").filter({ hasText: "420.0" }).waitFor();
  await p.locator("#confirm").check();
  await p.locator("#download:enabled").waitFor();
  const [pdf] = await Promise.all([
    p.waitForEvent("download"),
    p.locator("#download").click(),
  ]);
  assert.equal(
    readFileSync(await pdf.path())
      .subarray(0, 4)
      .toString(),
    "%PDF",
  );
  console.log("PDF verified");
  await p.locator("a.back").click();
  await p.setViewportSize({ width: 375, height: 812 });
  await p.locator("main a").filter({ hasText: "Marina" }).waitFor();
  await p.screenshot({ path: "results/tools-mobile.png", fullPage: true });
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await p.locator("main a").filter({ hasText: "Marina" }).click();
  const frame = p.frameLocator("iframe");
  await frame.locator("#export:enabled").waitFor();
  console.log(await frame.locator("#status").textContent());
  const [file] = await Promise.all([
    p.waitForEvent("download"),
    frame.locator("#export").click(),
  ]);
  const bytes = readFileSync(await file.path());
  assert.equal(bytes.readUInt32LE(80) * 50 + 84, bytes.length);
  console.log("STL verified", bytes.length);
  await p.locator("#nav-toggle").click();
  await p.locator('#primary-nav a[href="/tools"]').click();
  await p.locator("main a").filter({ hasText: "DXF Print" }).waitFor();
  console.log("Tools navigation OK");
} finally {
  await browser.close();
}
