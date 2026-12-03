/*
 * Hero backdrop: a field of sinusoidal line ribbons drifting violet → cyan.
 *
 * Lines rather than a solid mesh, because the gaps between them are what make
 * it read as motion at a glance. It idles behind the headline and stops
 * rendering entirely once the hero scrolls away — there is no reason to burn a
 * GPU on something nobody is looking at.
 */
(() => {
  const mount = document.getElementById("wave-bg");
  if (!mount || !window.THREE) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const narrow = window.matchMedia("(max-width: 760px)").matches;

  const LINES = narrow ? 22 : 40;
  const SEGMENTS = narrow ? 90 : 150;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
  camera.position.set(0, 0, 18);

  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  mount.appendChild(renderer.domElement);

  const group = new THREE.Group();
  scene.add(group);

  const violet = new THREE.Color(0xa855f7);
  const cyan = new THREE.Color(0x38bdf8);

  const ribbons = [];

  for (let i = 0; i < LINES; i++) {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(SEGMENTS * 3);
    const colors = new Float32Array(SEGMENTS * 3);
    const tNorm = i / LINES;

    for (let s = 0; s < SEGMENTS; s++) {
      const sNorm = s / SEGMENTS;
      const c = violet.clone().lerp(cyan, Math.sin(sNorm * Math.PI * 0.9 + tNorm * 0.3));
      colors[s * 3] = c.r;
      colors[s * 3 + 1] = c.g;
      colors[s * 3 + 2] = c.b;
    }

    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const material = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      // brightest through the middle of the stack, faded at the edges
      opacity: 0.16 + (1 - Math.abs(tNorm - 0.5) * 2) * 0.5,
    });

    const line = new THREE.Line(geometry, material);
    group.add(line);
    ribbons.push({ geometry, offset: i * 0.045, spread: (i - LINES / 2) * 0.08 });
  }

  let mx = 0, my = 0, tx = 0, ty = 0;
  window.addEventListener("pointermove", (e) => {
    tx = ((e.clientX / window.innerWidth) * 2 - 1) * 2.5;
    ty = (-(e.clientY / window.innerHeight) * 2 + 1) * 1.5;
  }, { passive: true });

  function resize() {
    const w = mount.clientWidth || window.innerWidth;
    const h = mount.clientHeight || 600;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(mount);
  resize();

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0 }).observe(mount);

  const clock = new THREE.Clock();

  function build(time) {
    ribbons.forEach((r) => {
      const pos = r.geometry.attributes.position.array;
      for (let s = 0; s < SEGMENTS; s++) {
        const u = (s / SEGMENTS) * 2 - 1;
        const x = u * 15;
        const w1 = Math.sin(u * 2.8 + time * 1.2 + r.offset) * 2.8;
        const w2 = Math.cos(u * 1.5 - time * 0.8) * 1.2;
        const w3 = Math.sin(u * 5.0 + time * 2.0) * 0.35;
        const pull = Math.exp(-Math.pow(u - mx / 3, 2) * 3.5) * my * 1.4;

        pos[s * 3] = x;
        pos[s * 3 + 1] = w1 + w2 + w3 + pull + r.spread * (1.2 + Math.sin(u * 3 + time) * 0.6);
        pos[s * 3 + 2] = Math.cos(u * 2.2 + time + r.offset) * 2.2 + r.spread * 2.0;
      }
      r.geometry.attributes.position.needsUpdate = true;
    });
  }

  if (reduceMotion) {
    build(0);
    renderer.render(scene, camera);
    return;
  }

  function frame() {
    requestAnimationFrame(frame);
    if (!visible) return;

    const time = clock.getElapsedTime() * 0.8;
    mx += (tx - mx) * 0.05;
    my += (ty - my) * 0.05;

    group.rotation.y = (mx / 2.5) * 0.06;
    group.rotation.x = -(my / 1.5) * 0.06;

    build(time);
    renderer.render(scene, camera);
  }
  frame();
})();
