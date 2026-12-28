# Marina · SolidCore fleet

Open the fleet folder in VS Code. Run **Fleet · Serve on localhost** and open [the editor](http://127.0.0.1:8874/). The supplied WASM modules are already built. Any static HTTP server serving the site directory with JavaScript and WASM MIME types works. The local helper uses the existing uv environment solely to serve files. Computation runs in the browser. The site can be served from a subdirectory.

## Editing

Choose a preset from the image gallery. Scale carries over when changing boats. Reset restores the selected preset, including its scale. Use Custom for an integer denominator between 87 and 220. Change the deck hardware or wire mast switches to access optional groups. A setting can depend on another control, for example the rounded bow depends on joining the rails. Input errors preserve the previous preview and disable export until the settings are valid.

JSON import accepts the desktop presets and fully expanded settings. Save JSON records a complete configuration. Seed, selection and count define a separate fleet built from library presets at the current scale. Random boat loads the first member and advances the seed. Fleet export produces a ZIP with a manifest and per-member JSON, print metrics and STL. The six mixes use the desktop weights. Choose sailing catamaran explicitly for that family.

## Implementation and limits

* The Rust adapter in src exposes section lofting and tessellation from SolidCore. The browser builds hulls, tapered houses, shaped cushions, cowls and other lofts using this adapter. JavaScript defines boat layouts and fittings. Manifold WASM supplies primitive solids, rail sweeps from sampled paths, cuts, transformations and print unions. Three.js draws the preview. fflate packages local fleets.
* Each geometry operation is keyed by arguments and upstream shape identities. The worker retains the last successful graph and discards superseded handles. The renderer keeps unchanged buffers and camera orientation during edits. Preview and print have separate caches. Preview uses 0.02 mm and 0.21 rad. Export uses the printer settings for SolidCore, with finite segment counts for mesh primitives.
* Previews show overlapping components. Export joins solids, rejects disconnected parts, rejects substantial internal cavities, takes the external shell, checks its base and tests the directed edges after welding identical float32 positions. Slicer review is still necessary. No physical print has been tested.
* This is an independent geometry implementation. Deck layouts, glazing, mounting and trim can differ from the desktop CAD model even with the same JSON. Settings support does not guarantee identical dimensions, surface detail or validation of every combination. The desktop generator remains available for STEP and the original CAD results. Natural-language descriptions are outside the browser editor.

## Reproduction

Run **Fleet · Verify all presets** or ./verify.ps1 with Node and the desktop uv environment available. It compares compact and expanded configurations, seeded plans and control effects. It exercises scale endpoints and randomized fittings at preview resolution, tests an archive and writes full-resolution STLs to results for the desktop Trimesh checks. The optional command `node tests/compare.js path/to/reports` compares those STLs to existing desktop reports. To refresh the catalog use the desktop environment's Python with `-B catalog.py` from this directory. Preview images are copied separately into site/boats.

The optional **Fleet · Build WASM** task uses Git and Docker to rebuild from the pinned SolidCore revision. Keep the parent build.ps1 and .cargo folder beside the fleet folder. The rebuild may download dependencies. Running the prebuilt editor needs no downloads. Dependency licenses and notices are in site.


## Browser performance and reliability

The local build includes a compressed engine and two sets of loft meshes for the 17 presets. The worker verifies the engine and bundle hashes before reusing preset data. Every loft lookup also includes the profile, degree and tolerances. Missing optional bundles fall back to live SolidCore. Run **Fleet · Prepare compressed assets** after changing the catalog, profiles or loft algorithm. Rebuilding WASM also refreshes the bundles.

Each kernel keeps a 32 MiB least-recently-used cache of loft coordinates in addition to its current graph of live solids. Custom preview lofts can persist in IndexedDB, up to 2 MiB per family. Clearing site data removes these. Print builds never use that user storage. New hull shapes can still take substantially longer than a preset. The first preview sends a hull before the remaining fittings. A small fitting edit usually reuses the hull and other unchanged geometry. Final export still performs the complete union and STL validation.

The report samples cockpit walls at five longitudinal positions on both sides, checks applicable floor and bridge clearances and samples unsupported undersides on a 25 by 13 grid. These checks can miss small features. The model still needs inspection in a slicer, including resin drainage and support placement. The regression tests include detached parts, open and duplicate edges, invalid mounting dimensions, cache eviction and a tilted three-engine mount that previously produced tangent geometry.

## Local analysis tasks

Use Node 22 or later from this folder. The additional VS Code tasks run the following scripts.

* `node tests/campaign.js 200` exercises 200 generated configurations per family across 11 scales. Every case goes through solid union and STL welding checks. Every tenth case uses print resolution. The logs record the seed and any invalid input draws retried during normalization. Pass an optional family expression as a second argument for a targeted repeat. Run `node tests/summary.js` after combining partial runs.
* `node --expose-gc tests/performance.js` measures the WASM geometry pipeline in Node. Engine initialization is reported separately. One pass per preset includes disk reads and decompression of each bundle, excluding browser rendering, scheduling and network time. A separate kernel without prepacked data checks the SHA-256 of each STL in the same assembly order. The 600-edit run varies cruiser radar size and wiper angle. Memory measurements cover the Node process with both preview and print kernels loaded.
* `node tests/parity.js ../../outputs results/review` compares verified exports with existing Python STL files named by preset key. Substitute your reference folder when running elsewhere. The standalone HTML report includes top and side projections and 19 transverse sections per model. Optional earlier browser STLs in results/before supply the historical comparison. Volume, sampled distance and slice overlap measure different aspects of agreement. None prove exact equivalence.

## Mobile and portfolio review

On a small screen, use Expand to inspect the boat and Edit to restore the setup pane. Drag the preview to orbit, pinch to zoom and use the camera buttons to reframe. The setup pane scrolls separately. WebGL 2 is required.

The proposed portfolio route is `/tools/marina/`. The Astro page reuses the existing Base layout, navigation and theme controls. A same-origin iframe hosts the static editor at `/tools/marina-editor/`. The editor also works in a separate tab. No portfolio navigation links, site files or deployment workflows are changed by the staging script.

* Run `node integration/stage.js` to create the two-folder overlay in results/portfolio. The source page is src/pages/tools/marina.astro. The static files under public/tools/marina-editor include the complete offline worker, WASM, preset bundles and attribution files.
* Run `./integration/check.ps1` to build a local fixture from the installed portfolio layout, styles, logo, components and dependencies. It skips the analytics script in the isolated copy. The real portfolio controls its own analytics. The VS Code task **Fleet · Serve Astro preview** serves this build on loopback port 8876.
* The hosting environment needs directory indexes, relative module requests, same-origin workers, WebAssembly and blob downloads. Serve .wasm as application/wasm and .js as JavaScript. The editor decompresses fleet.wasm.gz itself and handles already-decoded responses. Keep browser caches revalidating the unversioned scripts and asset manifest together.
* For automated checks, run `npm ci` and `npx playwright install chromium firefox webkit` once. Run `node tests/browsers.js` and, after the Astro check, `node tests/browsers.js --portfolio`. Each test uses an ephemeral loopback server and blocks external requests. Reports and screenshots are saved under results/browsers. These are desktop browser engines with touch simulation, not physical iOS or Android devices.
* The included geometry report compares this revision with the immediately preceding browser STLs. Pass their folder as the final optional argument to tests/parity.js to reproduce that baseline. The report uses the Python exports as the reference for both revisions.

## Independent releases

This folder is the root of the standalone Marina repository. The portfolio owns the Tools page and Astro wrapper. Its editor directory is a local copy of a verified release. Keep the editor out of the portfolio Git index. The older Astro overlay task is an isolated layout fixture only.

For local distribution checks use Node 22, npm ci, and npx playwright install chromium. Run npm test, npm run exports, npm run build and npm run test:dist. The build checks the supplied WASM and cached lofts, then creates release/marina-dist.zip and release/SHA256SUMS. It does not require CAD Python, Docker or publishing credentials. Send both files through the portfolio's scripts/prepare-marina.py as described in MARINA.md in that checkout. The local version marker is "local".

CI uses the checked-in site directory, including built WASM. When changing Rust, regenerate and test those artifacts before publishing. The optional Rust compilation helper uses the surrounding solid-lab workspace. Pull requests and pushes to main build and test the static distribution. Only the artifact from a successful main push on the current main revision is eligible for publication. Set the Marina repository variable MARINA_RELEASE_ENABLED to true only when publication is wanted. The release workflow uses the commit SHA for build tags and versioned asset paths. It has no SSH credentials and performs no site deployment.

The portfolio checks public releases independently. Its separate MARINA_DEPLOY_ENABLED gate prevents deployment until explicitly enabled. The editor runs at /tools/marina-editor/ and the user-facing page stays at /tools/marina/.
