import * as T from "./three.module.js";
import { OrbitControls } from "./OrbitControls.js";
export function viewer(canvas, onPick) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-60, 60, 40, -40, 0.01, 3500);
  camera.up.set(0, 0, 1);
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
  });
  const controls = new OrbitControls(camera, canvas);
  controls.screenSpacePanning = true;
  const draw = () => renderer.render(scene, camera);
  controls.addEventListener("change", draw);
  const light = new T.DirectionalLight(0xfffcf5, 2.35);
  light.position.set(45, -50, 88);
  const fill = new T.DirectionalLight(0xd0faff, 1.4);
  fill.position.set(-40, 55, 33);
  scene.add(light, fill, new T.HemisphereLight(0xffffff, 0xbed7ef, 1.4));
  const palette = [0x38748e, 0x6aaeb3, 0x224c63].map(
    (color) => new T.MeshStandardMaterial({ color, roughness: 0.62 }),
  );
  const meshes = new Map();
  const raycaster = new T.Raycaster();
  let tap, pendingClick = false;
  canvas.addEventListener("pointerdown", e => {
    pendingClick = false;
    tap = e.isPrimary && e.button === 0 && !e.ctrlKey && !e.shiftKey && !e.metaKey
      ? { id: e.pointerId, x: e.clientX, y: e.clientY }
      : null;
  });
  canvas.addEventListener("pointermove", e => {
    if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 5) tap = null;
  });
  canvas.addEventListener("pointercancel", () => { tap = null; pendingClick = false; });
  canvas.addEventListener("pointerup", e => {
    const click = tap;
    tap = null;
    pendingClick = click && e.pointerId === click.id &&
      Math.hypot(e.clientX - click.x, e.clientY - click.y) <= 5;
  });
  canvas.addEventListener("click", e => {
    if (!pendingClick) return;
    pendingClick = false;
    const rect = canvas.getBoundingClientRect();
    raycaster.setFromCamera({
      x: 2 * (e.clientX - rect.left) / rect.width - 1,
      y: 1 - 2 * (e.clientY - rect.top) / rect.height,
    }, camera);
    const hit = raycaster.intersectObjects([...meshes.values()], false)[0];
    if (!hit) return;
    const { group, surfaces } = hit.object.userData;
    const run = surfaces?.find(([first, end]) => first <= hit.faceIndex && hit.faceIndex < end);
    onPick(group, run?.[2]);
  });
  const bounds = new T.Box3();
  let view = "3D";
  function fit(next) {
    view = next;
    const size = bounds.getSize(new T.Vector3());
    const [x, y, z] = {
      Side: [0, -1, 0],
      Top: [0, -0.0001, 1],
      Bow: [1, 0, 0],
      Stern: [-1, 0, 0],
      "3D": [-0.69, -1, 0.51],
    }[next];
    const width =
      y === 0 ? size.y : size.x + (next === "3D" ? size.y * 0.33 : 0);
    const height =
      next === "Top" ? size.y : size.z + (next === "3D" ? size.x * 0.32 : 0);
    const half =
      Math.max(1, width, (height * canvas.clientWidth) / canvas.clientHeight) *
      0.625;
    camera.zoom = camera.right / half;
    bounds.getCenter(controls.target);
    camera.position
      .copy(controls.target)
      .add(new T.Vector3(x, y, z).normalize().multiplyScalar(850));
    camera.updateProjectionMatrix();
    controls.update();
    draw();
  }
  new ResizeObserver(() => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!h || !w) return;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(w, h, false);
    Object.assign(camera, {
      left: -60,
      right: 60,
      top: (60 * h) / w,
      bottom: (-60 * h) / w,
    });
    camera.updateProjectionMatrix();
    if (!bounds.isEmpty()) fit(view);
  }).observe(canvas);
  function update(layers, reset) {
    const keep = new Set();
    bounds.makeEmpty();
    let triangles = 0;
    for (const [group, items] of Object.entries(layers))
      for (const { id, xyz, surfaces } of items) {
        if (keep.has(id)) continue;
        keep.add(id);
        if (!meshes.has(id)) {
          const geometry = new T.BufferGeometry();
          geometry.setAttribute("position", new T.BufferAttribute(xyz, 3));
          geometry.computeVertexNormals();
          geometry.computeBoundingBox();
          const tone = /Wipers|Rail|Mount|Outboard|Solar|Window|Trim/.test(
            group,
          )
            ? 2
            : /Seat|seat|bench|Leaning post|Cushion|Roof|Hatch|Plank|Radar|T-top/.test(group)
              ? 1
              : 0;
          const mesh = new T.Mesh(geometry, palette[tone]);
          scene.add(mesh);
          meshes.set(id, mesh);
        }
        const mesh = meshes.get(id);
        mesh.userData = { group, surfaces };
        const geom = mesh.geometry;
        triangles += geom.attributes.position.count / 3;
        bounds.union(geom.boundingBox);
      }
    for (const [id, mesh] of meshes)
      if (!keep.has(id)) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        meshes.delete(id);
      }
    if (reset) fit(view);
    else draw();
    return { triangles, size: bounds.getSize(new T.Vector3()).toArray() };
  }
  return { update, fit, known: () => Array.from(meshes.keys()) };
}
