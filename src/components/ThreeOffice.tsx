"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { formatMyr } from "@/lib/format";
import type { DeskStats, OfficeRole } from "@/lib/office";
import type { OfficeRoleId } from "@/lib/types";

export type CameraPreset = "overview" | "executive" | "csuite" | "sales";

type DeskView = {
  role: OfficeRole;
  stats: DeskStats;
};

const DESK_LAYOUT: Record<OfficeRoleId, { x: number; z: number; color: number }> = {
  ceo: { x: -2.1, z: -4.2, color: 0xc4922a },
  kai: { x: 2.1, z: -4.2, color: 0xc4922a },
  cro: { x: -4.4, z: -0.4, color: 0x0f6e6b },
  coo: { x: -2.2, z: -0.4, color: 0x0f6e6b },
  cfo: { x: 0, z: -0.4, color: 0x0f6e6b },
  cmo: { x: 2.2, z: -0.4, color: 0x0f6e6b },
  cto: { x: 4.4, z: -0.4, color: 0x0f6e6b },
  rep1: { x: -3.2, z: 3.4, color: 0x1f7a4d },
  rep2: { x: 0, z: 3.4, color: 0x1f7a4d },
  rep3: { x: 3.2, z: 3.4, color: 0x1f7a4d },
};

const PRESETS: Record<CameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  overview: { pos: new THREE.Vector3(11, 12, 14), target: new THREE.Vector3(0, 0.6, 0) },
  executive: { pos: new THREE.Vector3(0, 6.2, -0.4), target: new THREE.Vector3(0, 1, -4.2) },
  csuite: { pos: new THREE.Vector3(0, 6.4, 5.2), target: new THREE.Vector3(0, 1, -0.4) },
  sales: { pos: new THREE.Vector3(0, 6.2, 9.4), target: new THREE.Vector3(0, 1, 3.4) },
};

const FLOW: OfficeRoleId[][] = [
  ["cmo", "cro", "rep1", "coo", "cfo"],
  ["cmo", "cro", "rep2", "coo", "cfo"],
  ["cmo", "cro", "rep3", "coo", "cfo"],
];

export function ThreeOffice({
  desks,
  selectedId,
  preset,
  presetTick,
  onSelect,
  onUnavailable,
}: {
  desks: DeskView[];
  selectedId: OfficeRoleId | null;
  preset: CameraPreset;
  presetTick: number;
  onSelect: (id: OfficeRoleId) => void;
  onUnavailable: () => void;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const apiRef = useRef<{
    setPreset: (preset: CameraPreset) => void;
    focusDesk: (id: OfficeRoleId) => void;
  } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    if (!gl) {
      onUnavailable();
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe7eef2);
    scene.fog = new THREE.Fog(0xe7eef2, 22, 40);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
    camera.position.copy(PRESETS.overview.pos);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";

    scene.add(new THREE.HemisphereLight(0xfff6e4, 0x8aa0ad, 1.05));
    const sun = new THREE.DirectionalLight(0xfff1d2, 1.15);
    sun.position.set(8, 14, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 16),
      new THREE.MeshStandardMaterial({ color: 0xc4a574, roughness: 0.72 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const slate = new THREE.Mesh(
      new THREE.PlaneGeometry(16.4, 4.2),
      new THREE.MeshStandardMaterial({ color: 0x8d9aa3, roughness: 0.55 }),
    );
    slate.rotation.x = -Math.PI / 2;
    slate.position.set(0, 0.01, 3.4);
    scene.add(slate);

    addWalls(scene);
    addSign(scene);
    addSolarMotif(scene);
    addPlant(scene, -7.2, -6.2);
    addPlant(scene, 7.2, -6.2);
    addPlant(scene, -7.2, 6.1);
    addPlant(scene, 7.2, 6.1);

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
    let theta = 0.72;
    let phi = 0.92;
    let radius = 18;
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
      const presetView = PRESETS[next];
      desiredTarget.copy(presetView.target);
      const offset = presetView.pos.clone().sub(presetView.target);
      radius = offset.length();
      theta = Math.atan2(offset.x, offset.z);
      phi = Math.acos(THREE.MathUtils.clamp(offset.y / radius, -1, 1));
      applyOrbit();
    }

    function focusDesk(id: OfficeRoleId) {
      const layout = DESK_LAYOUT[id];
      desiredTarget.set(layout.x, 1.1, layout.z);
      radius = 6.2;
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
      phi = THREE.MathUtils.clamp(phi + dy * 0.005, 0.35, 1.25);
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
      radius = THREE.MathUtils.clamp(radius + event.deltaY * 0.01, 5, 26);
      applyOrbit();
    };
    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 2) {
        pinchStart = touchDistance(event);
      }
    };
    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length === 2) {
        event.preventDefault();
        const dist = touchDistance(event);
        if (pinchStart > 0) {
          radius = THREE.MathUtils.clamp(radius * (pinchStart / dist), 5, 26);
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
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(mount);

    let frame = 0;
    const started = performance.now();
    const projected = new THREE.Vector3();

    const tick = () => {
      frame = requestAnimationFrame(tick);
      const t = (performance.now() - started) / 1000;
      camera.position.lerp(desiredPos, 0.08);
      target.lerp(desiredTarget, 0.08);
      camera.lookAt(target);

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
        const travel = (t * 0.18 + index * 0.17) % 1;
        const point = pointOnPath(path, travel);
        particle.position.copy(point);
      });

      renderer.render(scene, camera);

      const rect = mount.getBoundingClientRect();
      for (const desk of desks) {
        const node = labelRefs.current[desk.role.id];
        const group = deskGroups.get(desk.role.id);
        if (!node || !group) continue;
        projected.set(group.position.x, 2.35, group.position.z).project(camera);
        const rawX = (projected.x * 0.5 + 0.5) * rect.width;
        const rawY = (-projected.y * 0.5 + 0.5) * rect.height;
        const x = Math.min(rect.width - 78, Math.max(78, rawX));
        const y = Math.min(rect.height - 12, Math.max(48, rawY));
        const visible = projected.z < 1 && rawX > -40 && rawX < rect.width + 40;
        node.style.transform = `translate(-50%, -100%) translate(${x}px, ${y}px)`;
        node.style.opacity = visible ? "1" : "0";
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
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else if (material) material.dispose();
      });
      renderer.dispose();
      renderer.domElement.remove();
      apiRef.current = null;
    };
    // Scene is created once; live labels update through React state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    apiRef.current?.setPreset(preset);
  }, [preset, presetTick]);

  useEffect(() => {
    if (selectedId) apiRef.current?.focusDesk(selectedId);
  }, [selectedId]);

  return (
    <div className="relative h-[58vh] min-h-[360px] overflow-hidden rounded-[24px] border border-[var(--line)] bg-[#e7eef2] md:h-[70vh]">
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
            className={`pointer-events-auto absolute left-0 top-0 max-w-[9.5rem] rounded-xl border px-2 py-1 text-left shadow-sm md:max-w-[12rem] ${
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
        <p className="absolute inset-x-0 bottom-3 text-center text-xs text-[var(--muted)]">Loading 3D office…</p>
      ) : null}
    </div>
  );
}

function touchDistance(event: TouchEvent) {
  const [a, b] = [event.touches[0], event.touches[1]];
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

function addWalls(scene: THREE.Scene) {
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xd7eef2,
    transparent: true,
    opacity: 0.28,
    roughness: 0.08,
    metalness: 0.05,
  });
  const back = new THREE.Mesh(new THREE.BoxGeometry(17.2, 3.2, 0.12), glass);
  back.position.set(0, 1.6, -7.2);
  scene.add(back);
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.2, 14.4), glass);
  left.position.set(-8.5, 1.6, 0);
  scene.add(left);
  const right = left.clone();
  right.position.x = 8.5;
  scene.add(right);

  const partition = new THREE.Mesh(new THREE.BoxGeometry(12, 1.6, 0.08), glass);
  partition.position.set(0, 0.8, -2.3);
  scene.add(partition);
  const partition2 = partition.clone();
  partition2.position.z = 1.6;
  scene.add(partition2);
}

function addSign(scene: THREE.Scene) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#0c2340";
  ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = "#e8c36a";
  ctx.font = "bold 92px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("HANDYMAN GROUP", 512, 150);
  const texture = new THREE.CanvasTexture(canvas);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 1.4),
    new THREE.MeshStandardMaterial({ map: texture, emissive: 0x3a2a08, emissiveIntensity: 0.35 }),
  );
  sign.position.set(0, 2.35, -7.1);
  scene.add(sign);
}

function addSolarMotif(scene: THREE.Scene) {
  const panel = new THREE.MeshStandardMaterial({ color: 0x16365c, metalness: 0.35, roughness: 0.35 });
  for (let i = 0; i < 6; i += 1) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 1.1), panel);
    mesh.position.set(-6.4 + i * 0.85, 3.15, -6.6);
    mesh.rotation.x = -0.35;
    scene.add(mesh);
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

  const legMat = new THREE.MeshStandardMaterial({ color: 0x3f2d1c });
  for (const [x, z] of [
    [-0.65, -0.3],
    [0.65, -0.3],
    [-0.65, 0.3],
    [0.65, 0.3],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 0.06), legMat);
    leg.position.set(x, 0.35, z);
    group.add(leg);
  }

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
  const pathMat = new THREE.LineBasicMaterial({ color: 0xc4922a, transparent: true, opacity: 0.35 });
  for (const path of FLOW) {
    const points = path.map((id) => new THREE.Vector3(DESK_LAYOUT[id].x, 0.04, DESK_LAYOUT[id].z));
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), pathMat));
  }
  const particles: THREE.Mesh[] = [];
  const mat = new THREE.MeshBasicMaterial({ color: 0xf0c14d });
  for (let i = 0; i < 9; i += 1) {
    const particle = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), mat);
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
    0.12,
    THREE.MathUtils.lerp(a.z, b.z, local),
  );
}
