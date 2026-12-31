import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {createKernel} from "../site/kernel.js";
import {assemble} from "../site/boats.js";
import {reference} from "../site/hull.js";

// Locate real parts in the orthographic top view using the same model and bounds.
export async function checkPicking(host, editor) {
  const cat = JSON.parse(readFileSync("site/catalog.json"));
  const c = structuredClone(cat.presets.cruiser32);
  const g = await createKernel(readFileSync("site/fleet.wasm"));
  g.begin(c.printer, false, true);
  assemble(g,c,cat);
  const parts = [...g.parts.values()].flat();
  const bounds = parts.map(p=>p.boundingBox());
  const extent = axis => [
    Math.min(...bounds.map(b=>b.min[axis])),
    Math.max(...bounds.map(b=>b.max[axis])),
  ];
  const [xmin,xmax] = extent(0), [ymin,ymax] = extent(1);
  const canvas = editor.locator("canvas");
  const ready = () => editor.locator("#export:enabled").waitFor();
  async function position(x,y, view = "Top") {
    await editor.getByRole("button",{name:view,exact:true}).click();
    await canvas.scrollIntoViewIfNeeded();
    const rect = await canvas.boundingBox();
    const [low,high] = view === "Side" ? extent(2) : [ymin,ymax];
    const pixels = 0.8 * Math.min(rect.width/(xmax-xmin), rect.height/(high-low));
    return {x:rect.x+rect.width/2+(x-(xmin+xmax)/2)*pixels,
            y:rect.y+rect.height/2-(y-(low+high)/2)*pixels};
  }
  async function tap(x,y) {
    const point = await position(x,y);
    await host.touchscreen.tap(point.x,point.y);
  }
  const selected = async key => assert.equal(await editor.locator(
    'details[open] [data-section="'+key+'"]:focus').count(),1,key);
  const radar = g.parts.get("Radar")[0].boundingBox();
  await tap((radar.min[0]+radar.max[0])/2,0);
  await selected("radome");
  const rail = editor.locator('[data-section="gear"] [data-spacing]');
  const posts = g.parts.get("Stanchions");
  const post = posts.filter(p => p.boundingBox().max[1] < 0).at(-2).boundingBox();
  const point = await position((post.min[0]+post.max[0])/2, (post.min[2]+post.max[2])/2, "Side");
  await host.mouse.click(point.x, point.y);
  assert.ok(await rail.evaluate(input => input === document.activeElement));
  await rail.fill("5.5");
  await ready();
  const printer = editor.locator('[data-section="printer"] label').filter({hasText:"Max Span"}).locator("input");
  assert.equal(await printer.inputValue(),"5.5");
  await editor.getByText("Seating & upholstery",{exact:true}).click();
  await editor.getByLabel("Recess bow and fit seats").check();
  await ready();
  const d=reference(c,cat);
  await tap(0.80*d.L,0);
  await selected("bow_seating");
  const pt = await position((radar.min[0]+radar.max[0])/2,0);
  await host.mouse.move(pt.x,pt.y);
  await host.mouse.down();
  await host.mouse.move(pt.x+18,pt.y+12,{steps:3});
  await host.mouse.move(pt.x,pt.y,{steps:3});
  await host.mouse.up();
  assert.equal(await editor.locator('fieldset[data-section]:focus').count(),0);
  g.finish(true);
  c.printer.max_span_mm = 5.5;
  g.begin(c.printer, false, true);
  assemble(g,c,cat);
  assert.ok(g.parts.get("Stanchions").length > posts.length);
  g.finish(true);
}
