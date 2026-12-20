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
  walking,
  groupWonMyr,
  groupTargetMyr,
  onSelect,
  onUnavailable,
}: {
  desks: DeskView[];
  selectedId: OfficeRoleId | null;
  preset: CameraPreset;
  presetTick: number;
  walking: boolean;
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
  const walkingRef = useRef(walking);
  walkingRef.current = walking;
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
    scene.background = new THREE.Color(0x9fd4f5);
    scene.fog = new THREE.Fog(0xcfe9fb, 42, 72);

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

    scene.add(new THREE.HemisphereLight(0xfff4dc, 0xf0d7a8, 1.35));
    const sun = new THREE.DirectionalLight(0xffe2a8, 1.85);
    sun.position.set(12, 20, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -18;
    sun.shadow.camera.right = 18;
    sun.shadow.camera.top = 18;
    sun.shadow.camera.bottom = -18;
    scene.add(sun);
    scene.add(new THREE.AmbientLight(0xfff7ea, 0.35));
    addSunbeams(scene);
    addSkyWash(scene);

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
    const walkers = new Map<OfficeRoleId, Walker>();
    for (const desk of desks) {
      const layout = DESK_LAYOUT[desk.role.id];
      const group = buildDesk(desk.role.id, desk.stats.status === "Active");
      group.position.set(layout.x, 0, layout.z);
      scene.add(group);
      deskGroups.set(desk.role.id, group);
      const person = group.getObjectByName("person");
      if (person) {
        scene.attach(person);
        walkers.set(desk.role.id, createWalker(desk.role.id, person, layout.x, layout.z));
      }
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

      const dt = Math.min(0.05, t - (tick as unknown as { last?: number }).last! || 0.016);
      (tick as unknown as { last?: number }).last = t;
      for (const desk of desks) {
        const halo = deskGroups.get(desk.role.id)?.getObjectByName("halo");
        if (halo) {
          const pulse = 1 + Math.sin(t * 2.2 + DESK_LAYOUT[desk.role.id].x) * 0.08;
          halo.scale.set(pulse, pulse, pulse);
        }
        const walker = walkers.get(desk.role.id);
        if (walker) stepWalker(walker, dt, t, walkingRef.current);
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
        const statusNode = node.querySelector("[data-status]");
        const walker = walkers.get(desk.role.id);
        if (statusNode) statusNode.textContent = walker?.activity ?? "Working";
        const compact = radius > 15;
        node.querySelectorAll("span").forEach((span, index) => {
          if (index === 0) return;
          (span as HTMLElement).style.display = compact ? "none" : "";
        });
        const lx = walker ? walker.group.position.x : group.position.x;
        const lz = walker ? walker.group.position.z : group.position.z;
        projected.set(lx, 2.45, lz).project(camera);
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
    <div className="relative h-[64vh] min-h-[420px] overflow-hidden rounded-[24px] border border-[var(--line)] bg-[#9fd4f5] md:h-[74vh]">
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
            <span data-status={desk.role.id} className="block text-[10px] font-semibold text-[var(--teal)]">
              Working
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
  const marble = new THREE.MeshStandardMaterial({ color: 0xf7f1e6, roughness: 0.28, metalness: 0.08 });
  const oak = new THREE.MeshStandardMaterial({ color: 0xe0b56a, roughness: 0.55 });
  const carpet = new THREE.MeshStandardMaterial({ color: 0xf3d48a, roughness: 0.86 });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 26), marble);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  addZone(scene, oak, 0, 9.2, 16, 5.2);
  addZone(scene, carpet, -3.5, -6, 16, 9.5);
  addZone(scene, new THREE.MeshStandardMaterial({ color: 0x7ec8f0, roughness: 0.8 }), -2.4, 2.2, 12, 4.4);
  addZone(scene, new THREE.MeshStandardMaterial({ color: 0xf2a36b, roughness: 0.82 }), 9.2, 4.6, 8.5, 9);
  addRug(scene, -7.3, -8.2, 6.6, 3.0, 0xc4922a);
  addRug(scene, -2.0, -3.6, 16.4, 2.8, 0x1f6f8a);
  addRug(scene, 9.2, -6.2, 5.4, 3.6, 0x1d6f9a);
  addRug(scene, -2.4, 2.2, 10.5, 3.4, 0xf2c14e);

  addOuterShell(scene);
  addRoom(scene, -9.2, -8.2, 3.4, 3.2, "CEO", 0xc4922a);
  addRoom(scene, -5.4, -8.2, 3.2, 3.2, "KAI", 0x8a5a32);
  addRoom(scene, -9.2, -3.6, 3.2, 3.0, "CRO", 0xe0a325);
  addRoom(scene, -5.6, -3.6, 3.2, 3.0, "COO", 0x1f9d6a);
  addRoom(scene, -2.0, -3.6, 3.2, 3.0, "CFO", 0x2457c5);
  addRoom(scene, 1.6, -3.6, 3.2, 3.0, "CMO", 0xe2557a);
  addRoom(scene, 5.2, -3.6, 3.2, 3.0, "CTO", 0x1aa6a6);
  addRoom(scene, 9.2, -6.2, 6.4, 5.2, "BOARD", 0x2f6fdb);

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
  const mullion = new THREE.MeshStandardMaterial({ color: 0xd7c39a, metalness: 0.45, roughness: 0.35 });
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
    color: 0xe7f6ff,
    transparent: true,
    opacity: 0.28,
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
  accent: number,
) {
  const glass = glassMaterial();
  const frame = new THREE.MeshStandardMaterial({ color: 0xc6a15b, metalness: 0.55, roughness: 0.32 });
  const accentWall = new THREE.Mesh(
    new THREE.BoxGeometry(w - 0.2, 2.2, 0.05),
    new THREE.MeshStandardMaterial({ color: accent, roughness: 0.55 }),
  );
  accentWall.position.set(x, 1.15, z - d / 2 + 0.08);
  scene.add(accentWall);
  const gap = 1.05;
  const side = (w - gap) / 2;
  const walls = [
    [w, 2.4, 0.06, 0, 1.2, -d / 2],
    [side, 2.4, 0.06, -(gap / 2 + side / 2), 1.2, d / 2],
    [side, 2.4, 0.06, gap / 2 + side / 2, 1.2, d / 2],
    [0.06, 2.4, d, -w / 2, 1.2, 0],
    [0.06, 2.4, d, w / 2, 1.2, 0],
  ] as const;
  for (const [bw, bh, bd, ox, oy, oz] of walls) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), glass);
    wall.position.set(x + ox, oy, z + oz);
    scene.add(wall);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.1, 0.7), frame);
  door.position.set(x - gap / 2, 1.05, z + d / 2 + 0.28);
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
    new THREE.MeshStandardMaterial({ color: 0xe0c27a, metalness: 0.82, roughness: 0.22 }),
  );
  frame.position.set(x, y, z);
  const back = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.06, height + 0.06, 0.04),
    new THREE.MeshStandardMaterial({
      color: 0x10141a,
      emissive: 0x3a2a10,
      emissiveIntensity: 0.7,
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
    new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.35, metalness: 0.08 }),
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
    new THREE.MeshStandardMaterial({ color: 0xc48a45, roughness: 0.42 }),
  );
  table.position.set(9.2, 0.78, -6.2);
  scene.add(table);
  const chairColors = [0x1aa6c8, 0x2457c5, 0x1aa6c8, 0x2457c5];
  for (let i = 0; i < 8; i += 1) {
    const chair = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.7, 0.38),
      new THREE.MeshStandardMaterial({ color: chairColors[i % chairColors.length] }),
    );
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
  ctx.fillStyle = "#123a6b";
  ctx.fillRect(0, 0, 768, 420);
  ctx.fillStyle = "#ffe08a";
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
    new THREE.MeshStandardMaterial({ color: 0xc46a45 }),
  );
  counter.position.set(10.4, 0.48, 0.6);
  scene.add(counter);
  const island = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 1.05, 0.9),
    new THREE.MeshStandardMaterial({ color: 0x6b3a28 }),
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
      new THREE.MeshStandardMaterial({ color: [0xf2a0b5, 0x8fd4c8, 0xf2d36b][Math.round(x * 10) % 3] }),
    );
    stool.position.set(x, 0.35, 3.0);
    scene.add(stool);
  }
  const pendant = new THREE.PointLight(0xffd7a1, 1.4, 7);
  pendant.position.set(9.2, 2.6, 1.6);
  scene.add(pendant);
  const mugColors = [0xe2557a, 0x1aa6a6, 0xf2c14e, 0x2457c5];
  mugColors.forEach((color, index) => {
    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.06, 0.12, 10),
      new THREE.MeshStandardMaterial({ color }),
    );
    mug.position.set(9.9 + index * 0.18, 1.05, 0.55);
    scene.add(mug);
  });
  const fruit = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xe23b3b }),
  );
  fruit.position.set(8.0, 1.18, 2.2);
  const fruit2 = fruit.clone();
  fruit2.material = new THREE.MeshStandardMaterial({ color: 0xf2c14e });
  fruit2.position.x = 8.28;
  scene.add(fruit, fruit2);
}

function addLounge(scene: THREE.Scene) {
  const rug = new THREE.Mesh(
    new THREE.CircleGeometry(1.8, 24),
    new THREE.MeshStandardMaterial({ color: 0x2bb3a8, roughness: 0.9 }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(9.4, 0.03, 5.4);
  scene.add(rug);
  const sofa = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.55, 0.9),
    new THREE.MeshStandardMaterial({ color: 0xe0a325 }),
  );
  sofa.position.set(9.2, 0.4, 4.7);
  scene.add(sofa);
  const chaise = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.55, 1.6),
    new THREE.MeshStandardMaterial({ color: 0xe36b5b }),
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
    new THREE.MeshStandardMaterial({ color: 0x2f6fdb }),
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
    new THREE.MeshStandardMaterial({ color: 0xe2557a }),
  );
  bean.position.set(4.4, 0.32, 8.2);
  scene.add(bean);
  const bean2 = bean.clone();
  bean2.material = new THREE.MeshStandardMaterial({ color: 0x1aa6a6 });
  bean2.position.set(5.1, 0.32, 8.6);
  scene.add(bean2);
  const arcade = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 1.5, 0.6),
    new THREE.MeshStandardMaterial({ color: 0x1a1f24, emissive: 0x12343c, emissiveIntensity: 0.4 }),
  );
  arcade.position.set(8.0, 0.75, 8.3);
  scene.add(arcade);
  const green = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 20),
    new THREE.MeshStandardMaterial({ color: 0x3cb85a, roughness: 0.9 }),
  );
  green.rotation.x = -Math.PI / 2;
  green.position.set(4.6, 0.025, 6.5);
  scene.add(green);
  const paddle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.03, 12),
    new THREE.MeshStandardMaterial({ color: 0xd23b3b }),
  );
  paddle.rotation.x = Math.PI / 2;
  paddle.position.set(5.5, 0.86, 7.4);
  const paddle2 = paddle.clone();
  paddle2.material = new THREE.MeshStandardMaterial({ color: 0xf7f4ee });
  paddle2.position.x = 6.9;
  scene.add(paddle, paddle2);
  const panels = [0x3d8fd6, 0xf2c14e, 0x1f9d6a, 0xe2557a];
  panels.forEach((color, index) => {
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.7, 0.06),
      new THREE.MeshStandardMaterial({ color }),
    );
    panel.position.set(-7.4 + index * 1.6, 1.7, 0.15);
    scene.add(panel);
  });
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
    new THREE.MeshStandardMaterial({ color: 0xf4efe6 }),
  );
  pot.position.set(x, 0.14, z);
  const leaves = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x3cb85a }),
  );
  leaves.position.set(x, 0.62, z);
  scene.add(pot, leaves);
}

const LOOKS: Record<OfficeRoleId, { jacket: number; shirt: number; hair: number; tie: number; pants: number; glasses: boolean; skin: number }> = {
  ceo: { jacket: 0x0c2340, shirt: 0xfff8ee, hair: 0x1c140e, tie: 0xc4922a, pants: 0x1a2740, glasses: false, skin: 0xe8c2a0 },
  kai: { jacket: 0x1f4e79, shirt: 0xf7f1e4, hair: 0x2b2118, tie: 0xc4922a, pants: 0x243044, glasses: true, skin: 0xf1d2b0 },
  cro: { jacket: 0xd4922a, shirt: 0xfff6e8, hair: 0x3a2416, tie: 0x0c2340, pants: 0x2a3344, glasses: false, skin: 0xc9956c },
  coo: { jacket: 0x1f9d6a, shirt: 0xf4fff8, hair: 0x1a1a1a, tie: 0xe8c36a, pants: 0x1d3330, glasses: true, skin: 0xe0b48a },
  cfo: { jacket: 0x2457c5, shirt: 0xf7fbff, hair: 0x4a3424, tie: 0xf2c14e, pants: 0x1c2740, glasses: false, skin: 0xf0c8a4 },
  cmo: { jacket: 0xe2557a, shirt: 0xfff4f7, hair: 0x6b2d4a, tie: 0xffffff, pants: 0x3a2430, glasses: false, skin: 0xf3d0b4 },
  cto: { jacket: 0x1aa6a6, shirt: 0xf3ffff, hair: 0x243044, tie: 0x2457c5, pants: 0x1a2c33, glasses: true, skin: 0xd7a57c },
  rep1: { jacket: 0x3d8fd6, shirt: 0xfff8d8, hair: 0x2a1c12, tie: 0x1f9d6a, pants: 0x243044, glasses: false, skin: 0xc98b62 },
  rep2: { jacket: 0xf2c14e, shirt: 0xffffff, hair: 0x111111, tie: 0x2457c5, pants: 0x2c3340, glasses: true, skin: 0xe8bc96 },
  rep3: { jacket: 0x1f9d6a, shirt: 0xf4fff6, hair: 0x5a3a22, tie: 0xe2557a, pants: 0x1e3330, glasses: false, skin: 0xf0c9a6 },
};

const CHAIR_COLORS: Record<OfficeRoleId, number> = {
  ceo: 0xc4922a,
  kai: 0x8a5a32,
  cro: 0xe0a325,
  coo: 0x1f9d6a,
  cfo: 0x2457c5,
  cmo: 0xe2557a,
  cto: 0x1aa6a6,
  rep1: 0x3d8fd6,
  rep2: 0xf2c14e,
  rep3: 0x1f9d6a,
};

function buildDesk(roleId: OfficeRoleId, active: boolean) {
  const group = new THREE.Group();
  group.userData.roleId = roleId;
  const look = LOOKS[roleId];

  const desk = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.08, 0.8),
    new THREE.MeshStandardMaterial({ color: 0xd7a15a, roughness: 0.48 }),
  );
  desk.position.y = 0.74;
  desk.castShadow = true;
  group.add(desk);

  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x102033,
    emissive: 0x3aa0c8,
    emissiveIntensity: 0.7,
  });
  const leftScreen = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.04), screenMat);
  leftScreen.position.set(-0.28, 1.02, -0.18);
  const rightScreen = leftScreen.clone();
  rightScreen.position.x = 0.28;
  group.add(leftScreen, rightScreen);

  const chair = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.5, 0.42),
    new THREE.MeshStandardMaterial({ color: CHAIR_COLORS[roleId] }),
  );
  chair.position.set(0, 0.4, 0.7);
  group.add(chair);

  const person = new THREE.Group();
  person.name = "person";
  person.userData.roleId = roleId;
  person.position.set(0, 0, 0.55);
  const pants = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.16, 0.28, 3, 8),
    new THREE.MeshStandardMaterial({ color: look.pants }),
  );
  pants.position.y = 0.42;
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.18, 0.34, 4, 8),
    new THREE.MeshStandardMaterial({ color: look.jacket }),
  );
  body.position.y = 0.92;
  const shirt = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.22, 0.04),
    new THREE.MeshStandardMaterial({ color: look.shirt }),
  );
  shirt.position.set(0, 0.98, 0.16);
  const tie = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.2, 0.02),
    new THREE.MeshStandardMaterial({ color: look.tie }),
  );
  tie.position.set(0, 0.94, 0.18);
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 12, 10),
    new THREE.MeshStandardMaterial({ color: look.skin }),
  );
  head.name = "head";
  head.position.y = 1.32;
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.165, 10, 8, 0, Math.PI * 2, 0, Math.PI / 1.7),
    new THREE.MeshStandardMaterial({ color: look.hair }),
  );
  hair.position.y = 1.36;
  const armL = limb(look.jacket);
  armL.name = "armL";
  armL.position.set(-0.22, 0.95, 0);
  const armR = limb(look.jacket);
  armR.name = "armR";
  armR.position.set(0.22, 0.95, 0);
  const legL = limb(look.pants);
  legL.name = "legL";
  legL.position.set(-0.08, 0.38, 0);
  const legR = limb(look.pants);
  legR.name = "legR";
  legR.position.set(0.08, 0.38, 0);
  person.add(pants, body, shirt, tie, head, hair, armL, armR, legL, legR);
  if (look.glasses) {
    const glasses = new THREE.Mesh(
      new THREE.TorusGeometry(0.05, 0.008, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0x222222 }),
    );
    glasses.position.set(-0.06, 1.33, 0.14);
    const glassesR = glasses.clone();
    glassesR.position.x = 0.06;
    person.add(glasses, glassesR);
  }
  person.traverse((obj) => {
    obj.userData.roleId = roleId;
  });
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

function limb(color: number) {
  const mesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.045, 0.28, 3, 6),
    new THREE.MeshStandardMaterial({ color }),
  );
  mesh.castShadow = true;
  return mesh;
}

function addRug(scene: THREE.Scene, x: number, z: number, w: number, d: number, color: number) {
  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.88 }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(x, 0.03, z);
  scene.add(rug);
}

function addSunbeams(scene: THREE.Scene) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffe7a8,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const x of [-8, -2, 4, 10]) {
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 8), mat);
    beam.position.set(x, 2.2, -11.6);
    beam.rotation.x = -0.55;
    scene.add(beam);
  }
}

function addSkyWash(scene: THREE.Scene) {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(48, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0x8fd0f7, side: THREE.BackSide, fog: false }),
  );
  scene.add(sky);
}

type Walker = {
  id: OfficeRoleId;
  group: THREE.Object3D;
  home: THREE.Vector3;
  path: THREE.Vector3[];
  index: number;
  state: "work" | "out" | "act" | "back";
  timer: number;
  activity: string;
  canWalk: boolean;
};

const WAYPOINTS: Record<string, { x: number; z: number; links: string[] }> = {
  hall_exec: { x: -7.2, z: -6.15, links: ["door_ceo", "door_kai", "hall_csuite"] },
  hall_csuite: { x: -2.0, z: -1.55, links: ["hall_exec", "hall_sales", "hall_east", "door_cro", "door_coo", "door_cfo", "door_cmo", "door_cto"] },
  hall_sales: { x: -2.2, z: 4.15, links: ["hall_csuite", "hall_reception", "hall_east"] },
  hall_reception: { x: 0.2, z: 10.1, links: ["hall_sales", "play"] },
  hall_east: { x: 6.6, z: -1.2, links: ["hall_csuite", "hall_sales", "door_board", "pantry"] },
  door_ceo: { x: -9.2, z: -6.35, links: ["hall_exec", "seat_ceo"] },
  door_kai: { x: -5.4, z: -6.35, links: ["hall_exec", "seat_kai"] },
  door_cro: { x: -9.2, z: -1.85, links: ["hall_csuite", "seat_cro"] },
  door_coo: { x: -5.6, z: -1.85, links: ["hall_csuite", "seat_coo"] },
  door_cfo: { x: -2.0, z: -1.85, links: ["hall_csuite", "seat_cfo"] },
  door_cmo: { x: 1.6, z: -1.85, links: ["hall_csuite", "seat_cmo"] },
  door_cto: { x: 5.2, z: -1.85, links: ["hall_csuite", "seat_cto"] },
  door_board: { x: 9.2, z: -3.35, links: ["hall_east", "meeting"] },
  seat_ceo: { x: -9.2, z: -7.65, links: ["door_ceo"] },
  seat_kai: { x: -5.4, z: -7.65, links: ["door_kai"] },
  seat_cro: { x: -9.2, z: -3.05, links: ["door_cro"] },
  seat_coo: { x: -5.6, z: -3.05, links: ["door_coo"] },
  seat_cfo: { x: -2.0, z: -3.05, links: ["door_cfo"] },
  seat_cmo: { x: 1.6, z: -3.05, links: ["door_cmo"] },
  seat_cto: { x: 5.2, z: -3.05, links: ["door_cto"] },
  seat_rep1: { x: -6.2, z: 2.75, links: ["hall_sales"] },
  seat_rep2: { x: -2.4, z: 2.75, links: ["hall_sales"] },
  seat_rep3: { x: 1.4, z: 2.75, links: ["hall_sales"] },
  meeting: { x: 9.2, z: -4.7, links: ["door_board"] },
  pantry: { x: 8.3, z: 3.35, links: ["hall_east", "lounge"] },
  lounge: { x: 8.6, z: 6.3, links: ["pantry", "play"] },
  play: { x: 6.2, z: 6.3, links: ["lounge", "hall_reception"] },
};

const DESTINATIONS = [
  { node: "pantry", activity: "Coffee break" },
  { node: "meeting", activity: "In meeting" },
  { node: "lounge", activity: "Relaxing" },
  { node: "play", activity: "Relaxing" },
  { node: "hall_reception", activity: "In meeting" },
];

function seatNode(id: OfficeRoleId) {
  return `seat_${id}`;
}

function createWalker(id: OfficeRoleId, group: THREE.Object3D, x: number, z: number): Walker {
  const home = new THREE.Vector3(x, 0, z + 0.55);
  group.position.copy(home);
  return {
    id,
    group,
    home,
    path: [],
    index: 0,
    state: "work",
    timer: 2 + (id.charCodeAt(0) % 7),
    activity: "Working",
    canWalk: id !== "ceo",
  };
}

function route(from: string, to: string) {
  const queue = [from];
  const prev = new Map<string, string | null>([[from, null]]);
  while (queue.length) {
    const node = queue.shift()!;
    if (node === to) break;
    for (const next of WAYPOINTS[node]?.links ?? []) {
      if (!prev.has(next)) {
        prev.set(next, node);
        queue.push(next);
      }
    }
  }
  if (!prev.has(to)) return [];
  const nodes: string[] = [];
  let cursor: string | null = to;
  while (cursor) {
    nodes.push(cursor);
    cursor = prev.get(cursor) ?? null;
  }
  return nodes.reverse().map((node) => new THREE.Vector3(WAYPOINTS[node].x, 0, WAYPOINTS[node].z));
}

function stepWalker(walker: Walker, dt: number, t: number, walking: boolean) {
  const person = walker.group;
  if (!walker.canWalk || !walking) {
    if (Math.hypot(person.position.x - walker.home.x, person.position.z - walker.home.z) > 0.08) {
      moveToward(walker, walker.home, dt, t);
      walker.activity = "Heading to desk";
    } else {
      person.position.copy(walker.home);
      poseSeated(person, t, walker.id);
      walker.activity = "Working";
      walker.state = "work";
      walker.path = [];
    }
    return;
  }

  walker.timer -= dt;
  if (walker.state === "work") {
    person.position.copy(walker.home);
    poseSeated(person, t, walker.id);
    walker.activity = "Working";
    if (walker.timer <= 0) {
      const dest = DESTINATIONS[Math.floor(Math.random() * DESTINATIONS.length)];
      walker.path = route(seatNode(walker.id), dest.node);
      walker.index = 1;
      walker.state = "out";
      walker.activity = dest.activity === "Coffee break" ? "Coffee break" : dest.activity;
      walker.timer = 4.5;
    }
    return;
  }

  if (walker.state === "out" || walker.state === "back") {
    const point = walker.path[walker.index];
    if (!point) {
      walker.state = walker.state === "out" ? "act" : "work";
      walker.timer = walker.state === "act" ? 3.2 : 5 + Math.random() * 4;
      walker.activity = walker.state === "work" ? "Working" : walker.activity;
      return;
    }
    walker.activity = walker.state === "back" ? "Heading to desk" : walker.activity;
    if (moveToward(walker, point, dt, t)) walker.index += 1;
    return;
  }

  poseStanding(person, t);
  if (walker.timer <= 0) {
    walker.path = route(
      nearestNode(person.position),
      seatNode(walker.id),
    );
    walker.index = 1;
    walker.state = "back";
  }
}

function nearestNode(position: THREE.Vector3) {
  let best = "hall_sales";
  let dist = Infinity;
  for (const [name, node] of Object.entries(WAYPOINTS)) {
    const d = Math.hypot(position.x - node.x, position.z - node.z);
    if (d < dist) {
      dist = d;
      best = name;
    }
  }
  return best;
}

function moveToward(walker: Walker, point: THREE.Vector3, dt: number, t: number) {
  const person = walker.group;
  const dx = point.x - person.position.x;
  const dz = point.z - person.position.z;
  const dist = Math.hypot(dx, dz);
  const step = 1.55 * dt;
  if (dist <= step) {
    person.position.x = point.x;
    person.position.z = point.z;
    return true;
  }
  person.position.x += (dx / dist) * step;
  person.position.z += (dz / dist) * step;
  person.position.y = Math.abs(Math.sin(t * 9)) * 0.04;
  person.rotation.y = Math.atan2(dx, dz);
  poseWalk(person, t);
  return false;
}

function poseWalk(person: THREE.Object3D, t: number) {
  const swing = Math.sin(t * 9) * 0.55;
  person.getObjectByName("legL")!.rotation.x = swing;
  person.getObjectByName("legR")!.rotation.x = -swing;
  person.getObjectByName("armL")!.rotation.x = -swing * 0.7;
  person.getObjectByName("armR")!.rotation.x = swing * 0.7;
  person.getObjectByName("head")!.rotation.y = 0;
}

function poseSeated(person: THREE.Object3D, t: number, id: OfficeRoleId) {
  person.position.y = 0.18;
  person.rotation.y = Math.PI;
  person.getObjectByName("legL")!.rotation.x = -1.15;
  person.getObjectByName("legR")!.rotation.x = -1.15;
  person.getObjectByName("armL")!.rotation.x = -0.55;
  person.getObjectByName("armR")!.rotation.x = -0.7 + Math.sin(t * 8 + id.length) * 0.12;
  person.getObjectByName("head")!.rotation.y = Math.sin(t * 0.7 + id.length) * 0.16;
}

function poseStanding(person: THREE.Object3D, t: number) {
  person.position.y = 0;
  person.getObjectByName("legL")!.rotation.x = 0;
  person.getObjectByName("legR")!.rotation.x = 0;
  person.getObjectByName("armL")!.rotation.x = Math.sin(t * 1.4) * 0.08;
  person.getObjectByName("armR")!.rotation.x = -0.2;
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
