"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { formatMyr } from "@/lib/format";
import type { DeskStats, OfficeRole } from "@/lib/office";
import type { OfficeRoleId } from "@/lib/types";

export type CameraPreset =
  | "overview"
  | "reception"
  | "executive"
  | "meeting"
  | "sales"
  | "relax";

type DeskView = {
  role: OfficeRole;
  stats: DeskStats;
};

const DESK_LAYOUT: Record<OfficeRoleId, { x: number; z: number; color: number }> = {
  ceo: { x: -9.2, z: -8.2, color: 0xc4922a },
  kai: { x: -5.4, z: -8.2, color: 0xc4922a },
  cro: { x: -9.2, z: -3.6, color: 0x0f6e6b },
  coo: { x: -5.6, z: -3.6, color: 0x0f6e6b },
  cfo: { x: -2.0, z: -3.6, color: 0x0f6e6b },
  cmo: { x: 1.6, z: -3.6, color: 0x0f6e6b },
  cto: { x: 5.2, z: -3.6, color: 0x0f6e6b },
  rep1: { x: -6.2, z: 2.2, color: 0x1f7a4d },
  rep2: { x: -2.4, z: 2.2, color: 0x1f7a4d },
  rep3: { x: 1.4, z: 2.2, color: 0x1f7a4d },
};

const PRESETS: Record<CameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  overview: { pos: new THREE.Vector3(16, 16, 20), target: new THREE.Vector3(0, 0.8, -0.5) },
  reception: { pos: new THREE.Vector3(1.2, 6.8, 21.5), target: new THREE.Vector3(1.4, 1.9, 11.2) },
  executive: { pos: new THREE.Vector3(0.4, 11, 4.2), target: new THREE.Vector3(-1.6, 1.1, -5.8) },
  meeting: { pos: new THREE.Vector3(14, 6.5, -1), target: new THREE.Vector3(9.2, 1.2, -6.2) },
  sales: { pos: new THREE.Vector3(-2, 6.5, 8), target: new THREE.Vector3(-2.4, 1, 2.2) },
  relax: { pos: new THREE.Vector3(14, 6.2, 10), target: new THREE.Vector3(8.5, 1, 5.5) },
};

const FLOW: OfficeRoleId[][] = [
  ["cmo", "cro", "rep1", "coo", "cfo"],
  ["cmo", "cro", "rep2", "coo", "cfo"],
  ["cmo", "cro", "rep3", "coo", "cfo"],
];

const LOGO_ASPECT = {
  handyman: 978 / 441,
  maggen: 1536 / 1024,
  genesis: 1536 / 1024,
  drsolar: 357 / 108,
};

export function ThreeOffice({
  desks,
  selectedId,
  preset,
  presetTick,
  groupWonMyr,
  groupTargetMyr,
  onSelect,
  onUnavailable,
}: {
  desks: DeskView[];
  selectedId: OfficeRoleId | null;
  preset: CameraPreset;
  presetTick: number;
  groupWonMyr: number;
  groupTargetMyr: number;
  onSelect: (id: OfficeRoleId) => void;
  onUnavailable: () => void;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const apiRef = useRef<{
    setPreset: (preset: CameraPreset) => void;
    focusDesk: (id: OfficeRoleId) => void;
  } | null>(null);
  const revenueRef = useRef({ groupWonMyr, groupTargetMyr });
  revenueRef.current = { groupWonMyr, groupTargetMyr };
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl") || probe.getContext("experimental-webgl");
    if (!gl) {
      onUnavailable();
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xd9e2e8);
    scene.fog = new THREE.Fog(0xd9e2e8, 34, 58);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.copy(PRESETS.overview.pos);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";

    scene.add(new THREE.HemisphereLight(0xfff6e8, 0x6d7c86, 1.05));
    const sun = new THREE.DirectionalLight(0xfff1d2, 1.2);
    sun.position.set(10, 18, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);

    const loader = new THREE.TextureLoader();
    const textures: THREE.Texture[] = [];
    const loadLogo = (url: string) => {
      const texture = loader.load(url);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      textures.push(texture);
      return texture;
    };
    const logos = {
      handyman: loadLogo("/logos/handyman-group.jpg"),
      maggen: loadLogo("/logos/maggen-energy.png"),
      genesis: loadLogo("/logos/genesis-solar.png"),
      drsolar: loadLogo("/logos/dr-solar.jpg"),
    };

    buildHeadquarters(scene, logos, revenueRef);

    const deskGroups = new Map<OfficeRoleId, THREE.Group>();
    const animated: Array<{ group: THREE.Group; phase: number }> = [];
    for (const desk of desks) {
      const layout = DESK_LAYOUT[desk.role.id];
      const group = buildDesk(desk.role.id, layout.color, desk.stats.status === "Active");
      group.position.set(layout.x, 0, layout.z);
      scene.add(group);
      deskGroups.set(desk.role.id, group);
      animated.push({ group, phase: layout.x + layout.z });
    }

    const particles = buildFlow(scene);

    const target = PRESETS.overview.target.clone();
    const desiredPos = PRESETS.overview.pos.clone();
    const desiredTarget = PRESETS.overview.target.clone();
    let theta = 0.68;
    let phi = 0.9;
    let radius = 26;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let pinchStart = 0;
    let moved = false;

    function applyOrbit() {
      desiredPos.set(
        desiredTarget.x + radius * Math.sin(phi) * Math.sin(theta),
        desiredTarget.y + radius * Math.cos(phi),
        desiredTarget.z + radius * Math.sin(phi) * Math.cos(theta),
      );
    }

    function setPreset(next: CameraPreset) {
      const view = PRESETS[next];
      desiredTarget.copy(view.target);
      const offset = view.pos.clone().sub(view.target);
      radius = offset.length();
      if (camera.aspect < 0.9) radius *= 1.25;
      theta = Math.atan2(offset.x, offset.z);
      phi = Math.acos(THREE.MathUtils.clamp(offset.y / radius, -1, 1));
      applyOrbit();
    }

    function focusDesk(id: OfficeRoleId) {
      const layout = DESK_LAYOUT[id];
      desiredTarget.set(layout.x, 1.15, layout.z);
      radius = 6.4;
      applyOrbit();
    }

    apiRef.current = { setPreset, focusDesk };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    function pick(clientX: number, clientY: number) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(scene.children, true);
      for (const hit of hits) {
        let obj: THREE.Object3D | null = hit.object;
        while (obj) {
          const id = obj.userData.roleId as OfficeRoleId | undefined;
          if (id) {
            onSelect(id);
            focusDesk(id);
            return;
          }
          obj = obj.parent;
        }
      }
    }

    const el = renderer.domElement;
    const onPointerDown = (event: PointerEvent) => {
      dragging = true;
      moved = false;
      lastX = event.clientX;
      lastY = event.clientY;
      el.setPointerCapture(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
      theta -= dx * 0.005;
      phi = THREE.MathUtils.clamp(phi + dy * 0.005, 0.32, 1.28);
      lastX = event.clientX;
      lastY = event.clientY;
      applyOrbit();
    };
    const onPointerUp = (event: PointerEvent) => {
      dragging = false;
      if (!moved) pick(event.clientX, event.clientY);
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      radius = THREE.MathUtils.clamp(radius + event.deltaY * 0.012, 5.5, 34);
      applyOrbit();
    };
    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 2) pinchStart = touchDistance(event);
    };
    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length === 2) {
        event.preventDefault();
        const dist = touchDistance(event);
        if (pinchStart > 0) {
          radius = THREE.MathUtils.clamp(radius * (pinchStart / dist), 5.5, 34);
          applyOrbit();
        }
        pinchStart = dist;
      }
    };

    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("pointermove", onPointerMove);
    el.addEventListener("pointerup", onPointerUp);
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });

    const resize = () => {
      const width = mount.clientWidth;
      const height = mount.clientHeight;
      camera.aspect = width / Math.max(height, 1);
      camera.fov = camera.aspect < 0.9 ? 64 : 42;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(mount);

    let frame = 0;
    const started = performance.now();
    const projected = new THREE.Vector3();
    let lastScreenKey = "";

    const tick = () => {
      frame = requestAnimationFrame(tick);
      const t = (performance.now() - started) / 1000;
      camera.position.lerp(desiredPos, 0.08);
      target.lerp(desiredTarget, 0.08);
      camera.lookAt(target);

      const screenKey = `${revenueRef.current.groupWonMyr}:${revenueRef.current.groupTargetMyr}`;
      if (screenKey !== lastScreenKey) {
        paintRevenueScreen(scene, revenueRef.current.groupWonMyr, revenueRef.current.groupTargetMyr);
        lastScreenKey = screenKey;
      }

      for (const item of animated) {
        const person = item.group.getObjectByName("person");
        const head = item.group.getObjectByName("head");
        const arm = item.group.getObjectByName("arm");
        const halo = item.group.getObjectByName("halo");
        if (person) person.position.y = 0.72 + Math.sin(t * 1.6 + item.phase) * 0.025;
        if (head) head.rotation.y = Math.sin(t * 0.7 + item.phase) * 0.18;
        if (arm) arm.rotation.x = -0.7 + Math.sin(t * 8 + item.phase) * 0.12;
        if (halo) {
          const pulse = 1 + Math.sin(t * 2.2 + item.phase) * 0.08;
          halo.scale.set(pulse, pulse, pulse);
        }
      }

      particles.forEach((particle, index) => {
        const path = FLOW[index % FLOW.length];
        const travel = (t * 0.16 + index * 0.15) % 1;
        particle.position.copy(pointOnPath(path, travel));
      });

      renderer.render(scene, camera);

      const rect = mount.getBoundingClientRect();
      for (const desk of desks) {
        const node = labelRefs.current[desk.role.id];
        const group = deskGroups.get(desk.role.id);
        if (!node || !group) continue;
        projected.set(group.position.x, 2.45, group.position.z).project(camera);
        const rawX = (projected.x * 0.5 + 0.5) * rect.width;
        const rawY = (-projected.y * 0.5 + 0.5) * rect.height;
        const x = Math.min(rect.width - 70, Math.max(70, rawX));
        const y = Math.min(rect.height - 10, Math.max(42, rawY));
        const nearFocus = group.position.distanceTo(desiredTarget) < 7.5 || radius > 18;
        const visible = projected.z < 1 && nearFocus;
        node.style.transform = `translate(-50%, -100%) translate(${x}px, ${y}px)`;
        node.style.opacity = visible ? "1" : "0";
        node.style.pointerEvents = visible ? "auto" : "none";
      }
    };
    tick();
    setReady(true);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerup", onPointerUp);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach((item) => disposeMaterial(item));
        else if (material) disposeMaterial(material);
      });
      textures.forEach((texture) => texture.dispose());
      renderer.dispose();
      renderer.domElement.remove();
      apiRef.current = null;
    };
    // Scene mounts once; live labels and revenue update through refs and React state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    apiRef.current?.setPreset(preset);
  }, [preset, presetTick]);

  useEffect(() => {
    if (selectedId) apiRef.current?.focusDesk(selectedId);
  }, [selectedId]);

  return (
    <div className="relative h-[58vh] min-h-[380px] overflow-hidden rounded-[24px] border border-[var(--line)] bg-[#d9e2e8] md:h-[72vh]">
      <div ref={mountRef} className="absolute inset-0" />
      <div className="pointer-events-none absolute inset-0">
        {desks.map((desk) => (
          <button
            key={desk.role.id}
            type="button"
            ref={(node) => {
              labelRefs.current[desk.role.id] = node;
            }}
            onClick={() => onSelect(desk.role.id)}
            className={`pointer-events-auto absolute left-0 top-0 max-w-[8.5rem] rounded-xl border px-2 py-1 text-left shadow-sm md:max-w-[11rem] ${
              selectedId === desk.role.id
                ? "border-[var(--navy)] bg-[var(--navy)] text-white"
                : "border-white/70 bg-white/90 text-[var(--ink)]"
            } ${selectedId && selectedId !== desk.role.id ? "hidden md:block" : ""}`}
          >
            <span className="block truncate text-[10px] font-semibold uppercase tracking-[0.08em] md:text-[11px]">
              {desk.role.id === "ceo" || desk.role.id === "kai" || desk.role.id.startsWith("rep")
                ? desk.role.name
                : desk.role.id.toUpperCase()}
            </span>
            <span className={`text-[11px] font-semibold md:text-xs ${selectedId === desk.role.id ? "block" : "hidden md:block"}`}>
              {desk.stats.activeDeals} · {formatMyr(desk.stats.wonRevenueMyr, true)}
            </span>
          </button>
        ))}
      </div>
      {!ready ? (
        <p className="absolute inset-x-0 bottom-3 text-center text-xs text-[var(--muted)]">Loading headquarters…</p>
      ) : null}
    </div>
  );
}

function disposeMaterial(material: THREE.Material) {
  const mapped = material as THREE.MeshStandardMaterial;
  if (mapped.map && mapped.map.userData?.owned) mapped.map.dispose();
  material.dispose();
}

function touchDistance(event: TouchEvent) {
  const [a, b] = [event.touches[0], event.touches[1]];
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

function buildHeadquarters(
  scene: THREE.Scene,
  logos: Record<"handyman" | "maggen" | "genesis" | "drsolar", THREE.Texture>,
  revenueRef: { current: { groupWonMyr: number; groupTargetMyr: number } },
) {
  const marble = new THREE.MeshStandardMaterial({ color: 0x2c3338, roughness: 0.35, metalness: 0.15 });
  const oak = new THREE.MeshStandardMaterial({ color: 0xb08958, roughness: 0.62 });
  const carpet = new THREE.MeshStandardMaterial({ color: 0x3e4a52, roughness: 0.9 });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 26), marble);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  addZone(scene, oak, 0, 9.2, 16, 5.2);
  addZone(scene, carpet, -3.5, -6, 16, 9.5);
  addZone(scene, oak, -2.4, 2.2, 12, 4.4);
  addZone(scene, carpet, 9.2, 4.6, 8.5, 9);

  addOuterShell(scene);
  addRoom(scene, -9.2, -8.2, 3.4, 3.2, "CEO");
  addRoom(scene, -5.4, -8.2, 3.2, 3.2, "KAI");
  addRoom(scene, -9.2, -3.6, 3.2, 3.0, "CRO");
  addRoom(scene, -5.6, -3.6, 3.2, 3.0, "COO");
  addRoom(scene, -2.0, -3.6, 3.2, 3.0, "CFO");
  addRoom(scene, 1.6, -3.6, 3.2, 3.0, "CMO");
  addRoom(scene, 5.2, -3.6, 3.2, 3.0, "CTO");
  addRoom(scene, 9.2, -6.2, 6.4, 5.2, "BOARD");

  addReception(scene);
  addLogoPlaque(scene, logos.handyman, LOGO_ASPECT.handyman, 4.6, 0, 11.6, 2.3);
  addLogoPlaque(scene, logos.maggen, LOGO_ASPECT.maggen, 2.1, -4.2, 11.6, 2.15);
  addLogoPlaque(scene, logos.genesis, LOGO_ASPECT.genesis, 2.1, 4.2, 11.6, 2.15);
  addLogoPlaque(scene, logos.drsolar, LOGO_ASPECT.drsolar, 2.4, 7.4, 11.55, 2.05);

  addLogoPlaque(scene, logos.handyman, LOGO_ASPECT.handyman, 1.8, -9.2, -9.55, 1.7);
  addLogoPlaque(scene, logos.maggen, LOGO_ASPECT.maggen, 1.3, -9.2, -4.85, 1.55);
  addLogoPlaque(scene, logos.handyman, LOGO_ASPECT.handyman, 1.5, -2.4, 0.55, 1.35);
  addLogoPlaque(scene, logos.maggen, LOGO_ASPECT.maggen, 1.2, -6.2, 0.55, 1.3);
  addLogoPlaque(scene, logos.genesis, LOGO_ASPECT.genesis, 1.15, 0.7, 0.55, 1.25);
  addLogoPlaque(scene, logos.drsolar, LOGO_ASPECT.drsolar, 1.35, 2.2, 0.55, 1.2);
  addLogoPlaque(scene, logos.handyman, LOGO_ASPECT.handyman, 1.4, -5.6, -4.85, 1.5);

  addBoardroom(scene, revenueRef.current.groupWonMyr, revenueRef.current.groupTargetMyr);
  addPantry(scene);
  addLounge(scene);
  addPlayground(scene);

  addPlant(scene, -13.2, 10.5);
  addPlant(scene, 13.2, 10.5);
  addPlant(scene, -13.2, -11);
  addPlant(scene, 13.2, -11);
  addCeilingLights(scene);
}

function addZone(
  scene: THREE.Scene,
  material: THREE.Material,
  x: number,
  z: number,
  w: number,
  d: number,
) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.015, z);
  scene.add(mesh);
}

function addOuterShell(scene: THREE.Scene) {
  const glass = glassMaterial();
  const mullion = new THREE.MeshStandardMaterial({ color: 0x1a1d20, metalness: 0.6, roughness: 0.35 });
  const back = new THREE.Mesh(new THREE.BoxGeometry(29.2, 3.6, 0.1), glass);
  back.position.set(0, 1.8, -12.4);
  scene.add(back);
  const front = back.clone();
  front.position.z = 12.4;
  scene.add(front);
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.6, 24.8), glass);
  left.position.set(-14.6, 1.8, 0);
  scene.add(left);
  const right = left.clone();
  right.position.x = 14.6;
  scene.add(right);
  for (const x of [-14.6, 14.6]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.6, 0.12), mullion);
    post.position.set(x, 1.8, 0);
    scene.add(post);
  }
}

function glassMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: 0xd5e7ee,
    transparent: true,
    opacity: 0.22,
    roughness: 0.08,
    metalness: 0.04,
  });
}

function addRoom(
  scene: THREE.Scene,
  x: number,
  z: number,
  w: number,
  d: number,
  name: string,
) {
  const glass = glassMaterial();
  const frame = new THREE.MeshStandardMaterial({ color: 0x16191c, metalness: 0.55, roughness: 0.4 });
  const walls = [
    [w, 2.4, 0.06, 0, 1.2, -d / 2],
    [w, 2.4, 0.06, 0, 1.2, d / 2],
    [0.06, 2.4, d, -w / 2, 1.2, 0],
    [0.06, 2.4, d, w / 2, 1.2, 0],
  ] as const;
  for (const [bw, bh, bd, ox, oy, oz] of walls) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), glass);
    wall.position.set(x + ox, oy, z + oz);
    scene.add(wall);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.1, 0.05), frame);
  door.position.set(x, 1.05, z + d / 2);
  scene.add(door);

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#0c2340";
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = "#e8c36a";
    ctx.font = "bold 28px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(name, 128, 42);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.owned = true;
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.28),
    new THREE.MeshStandardMaterial({ map: texture }),
  );
  plate.position.set(x, 2.15, z + d / 2 + 0.04);
  scene.add(plate);
}

function addLogoPlaque(
  scene: THREE.Scene,
  texture: THREE.Texture,
  aspect: number,
  width: number,
  x: number,
  z: number,
  y: number,
) {
  const height = width / aspect;
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.18, height + 0.18, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xc6a15b, metalness: 0.75, roughness: 0.28 }),
  );
  frame.position.set(x, y, z);
  const back = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.06, height + 0.06, 0.04),
    new THREE.MeshStandardMaterial({
      color: 0x07090c,
      emissive: 0x1a1408,
      emissiveIntensity: 0.45,
    }),
  );
  back.position.set(x, y, z + 0.03);
  const logo = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: texture }),
  );
  logo.position.set(x, y, z + 0.06);
  scene.add(frame, back, logo);
}

function addReception(scene: THREE.Scene) {
  const desk = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 1.05, 1.1),
    new THREE.MeshStandardMaterial({ color: 0x1c2126, roughness: 0.35, metalness: 0.2 }),
  );
  desk.position.set(0, 0.52, 8.6);
  desk.castShadow = true;
  scene.add(desk);
  const top = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 0.06, 1.25),
    new THREE.MeshStandardMaterial({ color: 0xc6a15b, metalness: 0.5, roughness: 0.3 }),
  );
  top.position.set(0, 1.08, 8.6);
  scene.add(top);
}

function addBoardroom(scene: THREE.Scene, won: number, target: number) {
  const table = new THREE.Mesh(
    new THREE.BoxGeometry(4.6, 0.1, 1.6),
    new THREE.MeshStandardMaterial({ color: 0x3b2718, roughness: 0.4 }),
  );
  table.position.set(9.2, 0.78, -6.2);
  scene.add(table);
  const chairMat = new THREE.MeshStandardMaterial({ color: 0x1d2428 });
  for (let i = 0; i < 8; i += 1) {
    const chair = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.7, 0.38), chairMat);
    const side = i < 4 ? -1 : 1;
    chair.position.set(7.6 + (i % 4) * 1.05, 0.4, -6.2 + side * 1.15);
    scene.add(chair);
  }
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 1.5),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  screen.name = "revenue-screen";
  screen.position.set(9.2, 1.8, -8.7);
  scene.add(screen);
  paintRevenueScreen(scene, won, target);
}

function paintRevenueScreen(scene: THREE.Scene, won: number, target: number) {
  const screen = scene.getObjectByName("revenue-screen") as THREE.Mesh | undefined;
  if (!screen) return;
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 420;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const pct = target > 0 ? Math.min(100, (won / target) * 100) : 0;
  ctx.fillStyle = "#0c2340";
  ctx.fillRect(0, 0, 768, 420);
  ctx.fillStyle = "#e8c36a";
  ctx.font = "bold 36px sans-serif";
  ctx.fillText("HANDYMAN GROUP", 40, 70);
  ctx.fillStyle = "#ffffff";
  ctx.font = "28px sans-serif";
  ctx.fillText("Group revenue progress", 40, 130);
  ctx.font = "bold 42px sans-serif";
  ctx.fillText(`${formatMyr(won)} / ${formatMyr(target)}`, 40, 200);
  ctx.fillStyle = "#24384f";
  ctx.fillRect(40, 250, 680, 28);
  ctx.fillStyle = "#c4922a";
  ctx.fillRect(40, 250, 680 * (pct / 100), 28);
  ctx.fillStyle = "#e8c36a";
  ctx.font = "bold 32px sans-serif";
  ctx.fillText(`${pct.toFixed(1)}% of RM35M target`, 40, 340);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.owned = true;
  const material = screen.material as THREE.MeshBasicMaterial;
  material.map?.dispose();
  material.map = texture;
  material.needsUpdate = true;
}

function addPantry(scene: THREE.Scene) {
  const counter = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 0.95, 0.8),
    new THREE.MeshStandardMaterial({ color: 0xe8e2d6 }),
  );
  counter.position.set(10.4, 0.48, 0.6);
  scene.add(counter);
  const island = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 1.05, 0.9),
    new THREE.MeshStandardMaterial({ color: 0x2a3136 }),
  );
  island.position.set(8.2, 0.52, 2.2);
  scene.add(island);
  const coffee = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.45, 0.35),
    new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.4 }),
  );
  coffee.position.set(9.6, 1.2, 0.6);
  scene.add(coffee);
  const fridge = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 1.7, 0.7),
    new THREE.MeshStandardMaterial({ color: 0xcfd6da, metalness: 0.5, roughness: 0.3 }),
  );
  fridge.position.set(12.2, 0.85, 0.5);
  scene.add(fridge);
  for (const x of [7.5, 8.2, 8.9]) {
    const stool = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.7, 10),
      new THREE.MeshStandardMaterial({ color: 0x6b4a2b }),
    );
    stool.position.set(x, 0.35, 3.0);
    scene.add(stool);
  }
  const pendant = new THREE.PointLight(0xffd7a1, 0.8, 6);
  pendant.position.set(9.2, 2.6, 1.6);
  scene.add(pendant);
}

function addLounge(scene: THREE.Scene) {
  const rug = new THREE.Mesh(
    new THREE.CircleGeometry(1.8, 24),
    new THREE.MeshStandardMaterial({ color: 0x6d4c3a, roughness: 0.95 }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(9.4, 0.03, 5.4);
  scene.add(rug);
  const sofa = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.55, 0.9),
    new THREE.MeshStandardMaterial({ color: 0x3d4c46 }),
  );
  sofa.position.set(9.2, 0.4, 4.7);
  scene.add(sofa);
  const chaise = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.55, 1.6),
    new THREE.MeshStandardMaterial({ color: 0x3d4c46 }),
  );
  chaise.position.set(10.5, 0.4, 5.5);
  scene.add(chaise);
  const table = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 0.35, 16),
    new THREE.MeshStandardMaterial({ color: 0x8a6238 }),
  );
  table.position.set(9.1, 0.22, 5.7);
  scene.add(table);
  const chair = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.6, 0.7),
    new THREE.MeshStandardMaterial({ color: 0x8d3b32 }),
  );
  chair.position.set(7.8, 0.4, 5.8);
  scene.add(chair);
  addPlant(scene, 11.6, 6.6);
}

function addPlayground(scene: THREE.Scene) {
  const table = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.08, 1.3),
    new THREE.MeshStandardMaterial({ color: 0x1f6b45 }),
  );
  table.position.set(6.2, 0.78, 7.4);
  scene.add(table);
  const net = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.22, 1.3),
    new THREE.MeshStandardMaterial({ color: 0xf4f1ea }),
  );
  net.position.set(6.2, 0.92, 7.4);
  scene.add(net);
  const bean = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xc4922a }),
  );
  bean.position.set(4.4, 0.32, 8.2);
  scene.add(bean);
  const bean2 = bean.clone();
  bean2.position.set(5.1, 0.32, 8.6);
  scene.add(bean2);
  const arcade = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 1.5, 0.6),
    new THREE.MeshStandardMaterial({ color: 0x1a1f24, emissive: 0x12343c, emissiveIntensity: 0.4 }),
  );
  arcade.position.set(8.0, 0.75, 8.3);
  scene.add(arcade);
}

function addCeilingLights(scene: THREE.Scene) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xfff4dc });
  for (const z of [-8, -3.5, 2.2, 8.5]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(10, 0.04, 0.12), mat);
    strip.position.set(-2, 3.15, z);
    scene.add(strip);
  }
}

function addPlant(scene: THREE.Scene, x: number, z: number) {
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.18, 0.28, 10),
    new THREE.MeshStandardMaterial({ color: 0x8a5a32 }),
  );
  pot.position.set(x, 0.14, z);
  const leaves = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x2f7d4a }),
  );
  leaves.position.set(x, 0.62, z);
  scene.add(pot, leaves);
}

function buildDesk(roleId: OfficeRoleId, color: number, active: boolean) {
  const group = new THREE.Group();
  group.userData.roleId = roleId;

  const desk = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.08, 0.8),
    new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.5 }),
  );
  desk.position.y = 0.74;
  desk.castShadow = true;
  group.add(desk);

  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x102033,
    emissive: 0x1d6f8a,
    emissiveIntensity: 0.55,
  });
  const leftScreen = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.04), screenMat);
  leftScreen.position.set(-0.28, 1.02, -0.18);
  const rightScreen = leftScreen.clone();
  rightScreen.position.x = 0.28;
  group.add(leftScreen, rightScreen);

  const chair = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.5, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x2b2118 }),
  );
  chair.position.set(0, 0.4, 0.7);
  group.add(chair);

  const person = new THREE.Group();
  person.name = "person";
  person.position.set(0, 0.72, 0.55);
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.18, 0.38, 4, 8),
    new THREE.MeshStandardMaterial({ color }),
  );
  body.position.y = 0.28;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xf1d2b0 }),
  );
  head.name = "head";
  head.position.y = 0.68;
  const arm = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.045, 0.22, 3, 6),
    new THREE.MeshStandardMaterial({ color }),
  );
  arm.name = "arm";
  arm.position.set(0.2, 0.32, -0.12);
  arm.rotation.x = -0.7;
  person.add(body, head, arm);
  group.add(person);

  const hit = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 2.2, 1.8),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  hit.position.y = 1.1;
  group.add(hit);

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.72, 28),
    new THREE.MeshBasicMaterial({
      color: active ? 0x3dbe7a : 0xc4922a,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
    }),
  );
  halo.name = "halo";
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.03;
  group.add(halo);

  group.traverse((obj) => {
    obj.userData.roleId = roleId;
  });
  return group;
}

function buildFlow(scene: THREE.Scene) {
  const pathMat = new THREE.LineBasicMaterial({ color: 0xc4922a, transparent: true, opacity: 0.4 });
  for (const path of FLOW) {
    const points = path.map((id) => new THREE.Vector3(DESK_LAYOUT[id].x, 0.05, DESK_LAYOUT[id].z));
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), pathMat));
  }
  const particles: THREE.Mesh[] = [];
  const mat = new THREE.MeshBasicMaterial({ color: 0xf0c14d });
  for (let i = 0; i < 9; i += 1) {
    const particle = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), mat);
    scene.add(particle);
    particles.push(particle);
  }
  return particles;
}

function pointOnPath(path: OfficeRoleId[], t: number) {
  const segments = path.length - 1;
  const scaled = t * segments;
  const index = Math.min(segments - 1, Math.floor(scaled));
  const local = scaled - index;
  const a = DESK_LAYOUT[path[index]];
  const b = DESK_LAYOUT[path[index + 1]];
  return new THREE.Vector3(
    THREE.MathUtils.lerp(a.x, b.x, local),
    0.14,
    THREE.MathUtils.lerp(a.z, b.z, local),
  );
}
