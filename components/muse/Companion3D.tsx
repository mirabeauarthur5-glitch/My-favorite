"use client";
import { useEffect, useRef, useState } from "react";
import { Mascot } from "@/components/Mascot";
import { ANIMAL_LABEL, COAT_COLORS, type Animal, type Coat } from "@/lib/muse/companion";

/*
  Compagnon de MUSE en vraie 3D (three.js, chargé seulement quand il s'affiche).
  - Respire, cligne des yeux, suit le doigt ou la souris du regard, remue la queue.
  - Un toucher : petit saut et tour sur lui-même. Glisser : on le fait tourner.
  - `mood="thinking"` : il penche la tête pendant que MUSE réfléchit.
  - prefers-reduced-motion : image fixe (une seule image rendue). Sans WebGL : l'ourson dessiné.
  - Le rendu s'arrête quand il sort de l'écran ou que l'onglet est caché.
*/

export type CompanionMood = "idle" | "thinking" | "happy";

type Props = {
  animal: Animal;
  coat: Coat;
  name?: string;
  size?: number;
  mood?: CompanionMood;
  interactive?: boolean;
  className?: string;
};

type Api = { rebuild: (animal: Animal, coat: Coat) => void; dispose: () => void };

export function Companion3D({ animal, coat, name, size = 160, mood = "idle", interactive = true, className }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const moodRef = useRef<CompanionMood>(mood);
  const [failed, setFailed] = useState(false);
  const label = name ? `${name}, ${ANIMAL_LABEL[animal].article}` : ANIMAL_LABEL[animal].label;

  moodRef.current = mood;

  useEffect(() => {
    let cancelled = false;
    const el = host.current;
    if (!el) return;
    import("three")
      .then((THREE) => {
        if (cancelled || !host.current) return;
        try {
          api.current = mountScene(THREE, el, { animal, coat, interactive, moodRef });
        } catch {
          setFailed(true);
        }
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      api.current?.dispose();
      api.current = null;
    };
    // Monté une fois : les changements d'animal et de couleur passent par rebuild().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    api.current?.rebuild(animal, coat);
  }, [animal, coat]);

  if (failed) {
    return (
      <div className={className} role="img" aria-label={label} style={{ width: size, height: size }}>
        <Mascot size={size} mood="happy" />
      </div>
    );
  }

  return (
    <div
      ref={host}
      role="img"
      aria-label={label}
      className={`relative select-none ${interactive ? "cursor-grab touch-pan-y active:cursor-grabbing" : ""} ${className ?? ""}`}
      style={{ width: size, height: size }}
    />
  );
}

/* ───────────────────────────── scène ───────────────────────────── */

type Three = typeof import("three");

type Rig = {
  root: import("three").Group;
  body: import("three").Object3D;
  head: import("three").Group;
  eyes: import("three").Object3D[];
  ears: import("three").Object3D[];
  tail: import("three").Object3D | null;
  dispose: () => void;
};

function mountScene(
  THREE: Three,
  el: HTMLDivElement,
  opts: { animal: Animal; coat: Coat; interactive: boolean; moodRef: React.MutableRefObject<CompanionMood> }
): Api {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.domElement.setAttribute("aria-hidden", "true");
  renderer.domElement.style.display = "block";
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  el.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(0, 0.45, 8.2);
  camera.lookAt(0, 0.05, 0);

  scene.add(new THREE.HemisphereLight(0xfffdf8, 0x8a7a5a, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 1.7);
  key.position.set(2.5, 3.5, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xc49f68, 0.9);
  rim.position.set(-3, 2, -3);
  scene.add(rim);

  // Ombre douce au sol (dégradé radial), vert forêt, jamais noire.
  const shadowCanvas = document.createElement("canvas");
  shadowCanvas.width = shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext("2d")!;
  const grad = sctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, "rgba(31,47,40,0.42)");
  grad.addColorStop(1, "rgba(31,47,40,0)");
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.3;
  scene.add(shadow);

  let rig = buildAnimal(THREE, opts.animal, opts.coat);
  scene.add(rig.root);

  /* ── taille ── */
  const resize = () => {
    const w = el.clientWidth || 1;
    const h = el.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (!running) renderer.render(scene, camera);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(el);

  /* ── regard, glisser, toucher ── */
  const look = { x: 0, y: 0 };
  let dragRot = 0;
  let dragging = false;
  let downX = 0;
  let downRot = 0;
  let moved = false;
  let hopStart = -10;
  let popStart = 0;

  const onLook = (e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    look.x = Math.max(-1, Math.min(1, (e.clientX - cx) / (window.innerWidth / 2)));
    look.y = Math.max(-1, Math.min(1, (e.clientY - cy) / (window.innerHeight / 2)));
    if (dragging) {
      const dx = e.clientX - downX;
      if (Math.abs(dx) > 6) moved = true;
      dragRot = downRot + dx * 0.012;
    }
  };
  const onDown = (e: PointerEvent) => {
    dragging = true;
    moved = false;
    downX = e.clientX;
    downRot = dragRot;
  };
  const onUp = () => {
    if (dragging && !moved) hopStart = clock.getElapsedTime();
    dragging = false;
  };
  window.addEventListener("pointermove", onLook, { passive: true });
  if (opts.interactive) {
    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  /* ── boucle ── */
  const t0 = performance.now();
  const clock = { getElapsedTime: () => (performance.now() - t0) / 1000 };
  let running = false;
  let raf = 0;
  let visible = true;
  let nextBlink = 1.5;
  let blinkUntil = 0;
  let nextTwitch = 3;
  let twitchStart = -10;

  const ease = (x: number) => 1 - Math.pow(1 - x, 3);
  const popEase = (x: number) => {
    // petit dépassement (ressort) pour l'apparition
    const c = 1.9;
    return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
  };

  const frame = () => {
    raf = requestAnimationFrame(frame);
    const t = clock.getElapsedTime();
    const mood = opts.moodRef.current;

    // apparition
    const p = Math.min(1, (t - popStart) / 0.6);
    const s = p >= 1 ? 1 : Math.max(0.001, popEase(p));
    rig.root.scale.setScalar(s);

    // respiration
    const breath = Math.sin(t * (mood === "thinking" ? 1.4 : 2.1));
    rig.body.scale.y = 1 + breath * 0.025;
    let y = breath * 0.03;

    // saut + tour sur lui-même
    const hp = (t - hopStart) / 0.75;
    let spin = 0;
    if (hp >= 0 && hp < 1) {
      y += Math.sin(hp * Math.PI) * 0.55;
      spin = ease(hp) * Math.PI * 2;
    }
    if (mood === "happy") y += Math.abs(Math.sin(t * 5)) * 0.05;
    rig.root.position.y = y;
    shadow.scale.setScalar(1 - Math.min(0.35, Math.max(0, y) * 0.5));

    // rotation : glisser, revient doucement face à toi
    if (!dragging) dragRot += (0 - dragRot) * 0.06;
    rig.root.rotation.y = dragRot + spin + Math.sin(t * 0.5) * 0.08;

    // regard
    const tx = look.x * 0.55;
    const ty = look.y * 0.3;
    rig.head.rotation.y += (tx - rig.head.rotation.y) * 0.08;
    rig.head.rotation.x += (ty - rig.head.rotation.x) * 0.08;
    const tilt = mood === "thinking" ? 0.22 + Math.sin(t * 1.3) * 0.06 : Math.sin(t * 0.8) * 0.04;
    rig.head.rotation.z += (tilt - rig.head.rotation.z) * 0.06;

    // clignement
    if (t > nextBlink) {
      blinkUntil = t + 0.13;
      nextBlink = t + 2.4 + Math.random() * 2.8;
    }
    const eyeY = t < blinkUntil ? 0.12 : 1;
    for (const e of rig.eyes) e.scale.y += (eyeY - e.scale.y) * 0.6;

    // oreilles qui frémissent
    if (t > nextTwitch) {
      twitchStart = t;
      nextTwitch = t + 3 + Math.random() * 4;
    }
    const tw = (t - twitchStart) / 0.4;
    rig.ears.forEach((ear, i) => {
      const base = (ear.userData.baseZ as number) ?? 0;
      ear.rotation.z = base + (tw >= 0 && tw < 1 && i === 0 ? Math.sin(tw * Math.PI * 3) * 0.18 : 0);
    });

    // queue
    if (rig.tail) rig.tail.rotation.y = Math.sin(t * (mood === "happy" ? 7 : 2.6)) * 0.35;

    renderer.render(scene, camera);
  };

  const start = () => {
    if (running || reduce || !visible || document.hidden) return;
    running = true;
    raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    running = false;
    cancelAnimationFrame(raf);
  };

  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) start();
    else stop();
  });
  io.observe(el);
  const onVis = () => (document.hidden ? stop() : start());
  document.addEventListener("visibilitychange", onVis);

  resize();
  if (reduce) {
    rig.root.scale.setScalar(1);
    renderer.render(scene, camera);
  } else {
    popStart = 0;
    start();
  }

  return {
    rebuild(animal, coat) {
      scene.remove(rig.root);
      rig.dispose();
      rig = buildAnimal(THREE, animal, coat);
      scene.add(rig.root);
      if (reduce) {
        renderer.render(scene, camera);
      } else {
        popStart = clock.getElapsedTime();
        hopStart = popStart + 0.15;
      }
    },
    dispose() {
      stop();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pointermove", onLook);
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      rig.dispose();
      shadow.geometry.dispose();
      (shadow.material as import("three").Material).dispose();
      shadowTex.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

/* ─────────────────────────── animaux ─────────────────────────── */

function buildAnimal(THREE: Three, animal: Animal, coat: Coat): Rig {
  const c = COAT_COLORS[coat];
  const geos: import("three").BufferGeometry[] = [];
  const mats: import("three").Material[] = [];

  const mat = (color: string, opts: { sheen?: boolean; rough?: number; opacity?: number } = {}) => {
    const m = new THREE.MeshPhysicalMaterial({
      color,
      roughness: opts.rough ?? 0.62,
      metalness: 0,
      sheen: opts.sheen === false ? 0 : 0.35,
      sheenRoughness: 0.75,
      sheenColor: new THREE.Color("#fffdf8"),
      transparent: opts.opacity !== undefined,
      opacity: opts.opacity ?? 1,
    });
    mats.push(m);
    return m;
  };
  const geo = <G extends import("three").BufferGeometry>(g: G) => {
    geos.push(g);
    return g;
  };
  const mesh = (g: import("three").BufferGeometry, m: import("three").Material, pos: [number, number, number], scale: [number, number, number] = [1, 1, 1], rot: [number, number, number] = [0, 0, 0]) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(...pos);
    o.scale.set(...scale);
    o.rotation.set(...rot);
    return o;
  };

  const sphere = geo(new THREE.SphereGeometry(1, 40, 28));
  const fur = mat(c.fur);
  const bellyMat = mat(animal === "pingouin" ? "#f8f4e9" : c.belly);
  const inner = mat(c.inner);
  const eyeMat = mat("#1f2f28", { sheen: false, rough: 0.25 });
  const shine = mat("#fffdf8", { sheen: false, rough: 0.2 });
  const blush = mat("#bf7164", { sheen: false, opacity: 0.55 });
  const noseMat = mat("#5a3b33", { sheen: false, rough: 0.35 });
  const goldMat = mat("#d9a35b", { rough: 0.45 });

  const root = new THREE.Group();

  /* corps */
  const body = new THREE.Group();
  body.position.y = -0.5;
  const penguin = animal === "pingouin";
  body.add(mesh(sphere, fur, [0, 0, 0], penguin ? [0.78, 0.9, 0.72] : [0.74, 0.66, 0.64]));
  body.add(mesh(sphere, bellyMat, [0, -0.04, 0.3], penguin ? [0.58, 0.74, 0.5] : [0.48, 0.46, 0.4]));
  root.add(body);

  /* pattes */
  const footMat = penguin ? goldMat : fur;
  root.add(mesh(sphere, footMat, [-0.3, -1.12, 0.22], [0.2, 0.12, 0.27]));
  root.add(mesh(sphere, footMat, [0.3, -1.12, 0.22], [0.2, 0.12, 0.27]));
  if (penguin) {
    root.add(mesh(sphere, fur, [-0.74, -0.45, 0.05], [0.12, 0.46, 0.24], [0, 0, 0.35]));
    root.add(mesh(sphere, fur, [0.74, -0.45, 0.05], [0.12, 0.46, 0.24], [0, 0, -0.35]));
  } else {
    root.add(mesh(sphere, fur, [-0.55, -0.42, 0.32], [0.16, 0.22, 0.16], [0, 0, 0.5]));
    root.add(mesh(sphere, fur, [0.55, -0.42, 0.32], [0.16, 0.22, 0.16], [0, 0, -0.5]));
  }

  /* tête */
  const head = new THREE.Group();
  head.position.y = penguin ? 0.45 : 0.5;
  root.add(head);
  head.add(mesh(sphere, fur, [0, 0, 0], [0.7, 0.64, 0.64]));
  if (penguin) head.add(mesh(sphere, bellyMat, [0, -0.06, 0.2], [0.55, 0.5, 0.48]));

  /* yeux (le groupe s'écrase pour cligner) */
  const eyes: import("three").Object3D[] = [];
  for (const sx of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(sx * 0.24, 0.06, 0.58);
    g.add(mesh(sphere, eyeMat, [0, 0, 0], [0.085, 0.1, 0.06]));
    g.add(mesh(sphere, shine, [0.03, 0.035, 0.05], [0.026, 0.026, 0.02]));
    head.add(g);
    eyes.push(g);
  }
  /* joues */
  head.add(mesh(sphere, blush, [-0.4, -0.13, 0.46], [0.1, 0.07, 0.04], [0, -0.6, 0]));
  head.add(mesh(sphere, blush, [0.4, -0.13, 0.46], [0.1, 0.07, 0.04], [0, 0.6, 0]));

  /* museau */
  if (penguin) {
    const beak = geo(new THREE.ConeGeometry(0.1, 0.26, 24));
    head.add(mesh(beak, goldMat, [0, -0.1, 0.68], [1, 1, 0.8], [Math.PI / 2, 0, 0]));
  } else if (animal === "renard") {
    head.add(mesh(sphere, bellyMat, [0, -0.2, 0.36], [0.5, 0.3, 0.32]));
    const snout = geo(new THREE.ConeGeometry(0.22, 0.42, 32));
    head.add(mesh(snout, bellyMat, [0, -0.16, 0.66], [1, 1, 0.85], [Math.PI / 2, 0, 0]));
    head.add(mesh(sphere, noseMat, [0, -0.16, 0.88], [0.06, 0.05, 0.05]));
  } else {
    head.add(mesh(sphere, bellyMat, [0, -0.16, 0.52], [0.26, 0.2, 0.16]));
    head.add(mesh(sphere, noseMat, [0, -0.1, 0.67], animal === "lapin" ? [0.045, 0.035, 0.03] : [0.07, 0.05, 0.04]));
    if (animal === "lapin") {
      const tooth = geo(new THREE.BoxGeometry(0.07, 0.08, 0.02));
      head.add(mesh(tooth, shine, [0, -0.27, 0.66]));
    }
  }

  /* moustaches */
  if (animal === "chaton" || animal === "lapin") {
    const whisker = geo(new THREE.CylinderGeometry(0.006, 0.006, 0.4, 6));
    const wm = mat("#5f665e", { sheen: false });
    for (const sx of [-1, 1])
      for (const k of [-1, 0, 1]) head.add(mesh(whisker, wm, [sx * 0.36, -0.14 + k * 0.05, 0.56], [1, 1, 1], [0, 0, Math.PI / 2 + sx * k * 0.15]));
  }

  /* oreilles */
  const ears: import("three").Object3D[] = [];
  const ear = (sx: number, build: (g: import("three").Group) => void, pos: [number, number, number], baseZ: number) => {
    const g = new THREE.Group();
    g.position.set(...pos);
    g.rotation.z = baseZ;
    g.userData.baseZ = baseZ;
    build(g);
    head.add(g);
    ears.push(g);
  };
  if (animal === "ourson") {
    for (const sx of [-1, 1])
      ear(sx, (g) => {
        g.add(mesh(sphere, fur, [0, 0, 0], [0.22, 0.22, 0.14]));
        g.add(mesh(sphere, inner, [0, 0, 0.08], [0.12, 0.12, 0.06]));
      }, [sx * 0.46, 0.46, -0.02], 0);
  } else if (animal === "chaton" || animal === "renard") {
    const big = animal === "renard";
    const cone = geo(new THREE.ConeGeometry(big ? 0.24 : 0.21, big ? 0.52 : 0.4, 4));
    const cin = geo(new THREE.ConeGeometry(big ? 0.13 : 0.11, big ? 0.34 : 0.26, 4));
    for (const sx of [-1, 1])
      ear(sx, (g) => {
        g.add(mesh(cone, fur, [0, 0, 0], [1, 1, 0.55], [0, Math.PI / 4, 0]));
        g.add(mesh(cin, inner, [0, -0.04, 0.07], [1, 1, 0.3], [0, Math.PI / 4, 0]));
      }, [sx * 0.38, 0.55, 0], -sx * 0.32);
  } else if (animal === "lapin") {
    const cap = geo(new THREE.CapsuleGeometry(0.12, 0.62, 8, 20));
    for (const sx of [-1, 1])
      ear(sx, (g) => {
        g.add(mesh(cap, fur, [0, 0.42, 0], [1, 1, 0.6]));
        g.add(mesh(cap, inner, [0, 0.42, 0.05], [0.55, 0.85, 0.3]));
      }, [sx * 0.22, 0.5, -0.05], -sx * 0.16);
  }

  /* queue */
  let tail: import("three").Object3D | null = null;
  const tg = new THREE.Group();
  tg.position.set(0, -0.75, -0.55);
  if (animal === "renard") {
    tg.add(mesh(sphere, fur, [0.55, 0.3, -0.05], [0.26, 0.26, 0.6], [0.9, 0.9, 0]));
    tg.add(mesh(sphere, bellyMat, [0.8, 0.55, -0.2], [0.19, 0.19, 0.25], [0.9, 0.9, 0]));
    tail = tg;
  } else if (animal === "chaton") {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.35, 0.1, -0.2),
      new THREE.Vector3(0.75, 0.45, -0.15),
      new THREE.Vector3(0.7, 0.9, 0),
    ]);
    tg.add(new THREE.Mesh(geo(new THREE.TubeGeometry(curve, 24, 0.07, 10, false)), fur));
    tg.add(mesh(sphere, fur, [0.7, 0.9, 0], [0.07, 0.07, 0.07]));
    tail = tg;
  } else if (animal === "lapin") {
    tg.add(mesh(sphere, mat("#fffdf8"), [0, 0.1, 0.05], [0.19, 0.19, 0.19]));
    tail = tg;
  } else if (animal === "ourson") {
    tg.add(mesh(sphere, fur, [0, 0.05, 0.1], [0.12, 0.12, 0.12]));
    tail = tg;
  }
  if (tail) root.add(tail);

  return {
    root,
    body,
    head,
    eyes,
    ears,
    tail,
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
