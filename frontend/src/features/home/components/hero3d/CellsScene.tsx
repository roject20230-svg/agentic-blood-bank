/**
 * The 3D hero scene (lazy chunk, loaded only on capable devices after first
 * paint and first interaction, see capability.ts).
 *
 * Nine red blood cells float in "plasma": each tumbles on its own axis, sways
 * a little, and drifts slowly across the frame (in the reading direction),
 * looping back off-screen. Depth = size + fog: far cells are smaller, slower
 * and paler. The whole group leans towards the pointer (max 10°) and rises a
 * little as the hero scrolls away. On load the cells scale in one by one.
 *
 * Look: matte membrane (roughness 0.55, light clearcoat), a darker sunken
 * centre (vertex colours), a fine bump texture, soft key + warm fill + pink
 * rim light. One geometry and one material are shared; no post-processing.
 * Rendering stops when `active` is false (off-screen or hidden tab).
 */
import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Color, MathUtils, MeshPhysicalMaterial, Vector3, type Group, type Mesh } from "three";
import { createCellGeometry } from "./cellGeometry";
import { createSurfaceTexture } from "./surfaceTexture";

const CAMERA_Z = 9;
const FOV = 30;
/** Max pointer tilt: 10 degrees. */
const MAX_TILT = MathUtils.degToRad(10);
/** How far (world units) the cells rise while the hero scrolls out of view. */
const SCROLL_LIFT = 1.2;
/** Longest frame step used for motion (a paused tab never causes a jump). */
const MAX_STEP = 1 / 20;

interface CellSpec {
  /** Start across the frame: -1 (start edge) … 1 (end edge). */
  u: number;
  y: number;
  /** Depth: + towards the camera. */
  z: number;
  scale: number;
  /** Drift speed across the frame (world units / s). */
  flow: number;
  /** Tumble axis and speed (rad / s). */
  axis: [number, number, number];
  tumble: number;
  /** Starting orientation. */
  tilt: [number, number, number];
  /** Vertical sway amplitude and phase. */
  sway: number;
  phase: number;
}

// Four depth layers: near (big, a bit faster) → far (small, slow, foggy). Calm speeds only.
const CELLS: readonly CellSpec[] = [
  { u: -0.15, y: 0.15, z: 1.4, scale: 0.8, flow: 0.13, axis: [0.3, 1, 0.2], tumble: 0.22, tilt: [1.1, 0.2, 0.3], sway: 0.08, phase: 0 },
  { u: 0.6, y: -0.95, z: 0.8, scale: 0.8, flow: 0.12, axis: [1, 0.4, 0], tumble: -0.18, tilt: [0.6, 0.9, 0], sway: 0.07, phase: 1.6 },
  { u: -0.75, y: -0.7, z: 0.3, scale: 0.72, flow: 0.11, axis: [0.2, 0.6, 1], tumble: 0.2, tilt: [1.3, 0, 0.6], sway: 0.06, phase: 3.2 },
  { u: 0.3, y: 1.05, z: -0.6, scale: 0.66, flow: 0.09, axis: [0.8, 1, 0.3], tumble: -0.25, tilt: [0.4, 0.3, 1], sway: 0.06, phase: 4.1 },
  { u: 0.95, y: 0.35, z: -1.4, scale: 0.6, flow: 0.08, axis: [0, 1, 0.7], tumble: 0.17, tilt: [0.9, 1.2, 0.2], sway: 0.05, phase: 2.2 },
  { u: -0.5, y: 1.25, z: -2.2, scale: 0.55, flow: 0.07, axis: [1, 0.2, 0.5], tumble: 0.24, tilt: [1.5, 0.4, 0], sway: 0.05, phase: 5.3 },
  { u: 0.05, y: -1.45, z: -2.8, scale: 0.52, flow: 0.065, axis: [0.4, 1, 0.9], tumble: -0.2, tilt: [0.2, 0.8, 0.9], sway: 0.05, phase: 0.8 },
  { u: -1, y: 0.0, z: -3.8, scale: 0.48, flow: 0.055, axis: [0.7, 0.5, 1], tumble: 0.16, tilt: [1, 0, 1.2], sway: 0.04, phase: 3.9 },
  { u: 0.7, y: -0.25, z: -4.6, scale: 0.45, flow: 0.05, axis: [1, 1, 0.2], tumble: -0.15, tilt: [0.5, 1.4, 0.4], sway: 0.04, phase: 2.7 },
];

/** Colours from the design tokens (never hard-coded). */
function tokenColor(name: string, fallback: string): Color {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return new Color(value || fallback);
}

/** Wrap `value` into [-half, half). */
function wrap(value: number, half: number): number {
  const span = half * 2;
  return ((((value + half) % span) + span) % span) - half;
}

/** Ease-out cubic for the intro scale. */
const easeOut = (t: number) => 1 - (1 - t) ** 3;

function Cells() {
  const group = useRef<Group>(null);
  const holders = useRef<(Group | null)[]>([]);
  const meshes = useRef<(Mesh | null)[]>([]);
  const pointer = useRef({ x: 0, y: 0 });
  const time = useRef(0);
  const axes = useMemo(() => CELLS.map((cell) => new Vector3(...cell.axis).normalize()), []);
  // Flow in the reading direction: left → right in English, right → left in Arabic.
  const direction = useMemo(() => (document.documentElement.dir === "rtl" ? -1 : 1), []);

  const geometry = useMemo(
    // Centre a little darker than the token, so the dimple reads even when a cell faces the camera.
    () => createCellGeometry({ centre: tokenColor("--color-cell", "#8f1d28").multiplyScalar(0.7), rim: tokenColor("--color-brand", "#c8404b") }),
    [],
  );
  const material = useMemo(
    () =>
      new MeshPhysicalMaterial({
        color: "#ffffff", // the vertex colours carry the reds
        vertexColors: true,
        roughness: 0.55,
        metalness: 0,
        clearcoat: 0.2,
        clearcoatRoughness: 0.5,
        sheen: 0.45,
        sheenRoughness: 0.55,
        sheenColor: tokenColor("--color-artery", "#f2a3ac"),
        bumpMap: createSurfaceTexture(),
        bumpScale: 1.4,
      }),
    [],
  );

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      pointer.current = { x: (event.clientX / window.innerWidth) * 2 - 1, y: (event.clientY / window.innerHeight) * 2 - 1 };
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      geometry.dispose();
      material.bumpMap?.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, MAX_STEP);
    time.current += dt;
    const t = time.current;
    const aspect = state.size.width / Math.max(1, state.size.height);
    const halfView = Math.tan(MathUtils.degToRad(FOV / 2));

    CELLS.forEach((cell, index) => {
      const holder = holders.current[index];
      const mesh = meshes.current[index];
      if (!holder || !mesh) return;
      // Half the visible width at this depth, plus a margin so cells wrap off-screen.
      const half = (CAMERA_Z - cell.z) * halfView * aspect + cell.scale * 1.6;
      holder.position.set(
        wrap(cell.u * half + direction * cell.flow * t, half),
        cell.y + Math.sin(t * 0.45 + cell.phase) * cell.sway,
        cell.z,
      );
      mesh.rotateOnAxis(axes[index] ?? mesh.up, cell.tumble * dt);
      // Intro: scale in one after another (0.09 s apart, 0.9 s each).
      const intro = easeOut(MathUtils.clamp((t - 0.1 - index * 0.09) / 0.9, 0, 1));
      mesh.scale.setScalar(cell.scale * Math.max(intro, 0.0001));
    });

    const g = group.current;
    if (g) {
      const scroll = MathUtils.clamp(window.scrollY / Math.max(1, window.innerHeight), 0, 1);
      // Ease towards the pointer (max 10°) and lift gently with the scroll; never fast.
      g.rotation.x = MathUtils.damp(g.rotation.x, pointer.current.y * MAX_TILT - scroll * 0.2, 2, dt);
      g.rotation.y = MathUtils.damp(g.rotation.y, pointer.current.x * MAX_TILT, 2, dt);
      g.position.y = MathUtils.damp(g.position.y, scroll * SCROLL_LIFT, 3, dt);
    }
  });

  return (
    <group ref={group}>
      {CELLS.map((cell, index) => (
        <group
          key={index}
          ref={(holder) => {
            holders.current[index] = holder;
          }}
        >
          <mesh
            ref={(mesh) => {
              meshes.current[index] = mesh;
            }}
            geometry={geometry}
            material={material}
            rotation={cell.tilt}
            scale={0.0001}
          />
        </group>
      ))}
    </group>
  );
}

export interface CellsSceneProps {
  /** Render continuously only while true (hero visible and tab shown). */
  active: boolean;
  /** Called once the first frame is on screen (triggers the cross-fade). */
  onReady: () => void;
}

/** Default export for React.lazy / dynamic import. */
export default function CellsScene({ active, onReady }: CellsSceneProps) {
  const colors = useMemo(
    () => ({
      artery: tokenColor("--color-artery", "#f2a3ac"),
      deep: tokenColor("--color-brand-deep", "#8b2a33"),
      cream: tokenColor("--color-cream", "#fffaee"),
      warm: tokenColor("--color-gold-soft", "#fbf1de"),
      blush: tokenColor("--color-blush", "#fde8ea"),
    }),
    [],
  );
  return (
    <Canvas
      dpr={[1, 1.5]}
      frameloop={active ? "always" : "demand"}
      gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
      camera={{ position: [0, 0, CAMERA_Z], fov: FOV }}
      onCreated={() => requestAnimationFrame(() => requestAnimationFrame(onReady))}
      aria-hidden="true"
    >
      {/* Depth: far cells fade towards the hero's blush background. */}
      <fog attach="fog" args={[colors.blush, 8.5, 17]} />
      {/* Soft overall light: warm from above, deep red bounce from below (ambient-occlusion feel). */}
      <hemisphereLight args={[colors.cream, colors.deep, 0.5]} />
      {/* Soft key light, upper front. */}
      <directionalLight position={[3, 4.5, 4]} intensity={1.6} color={colors.cream} />
      {/* Warm fill from the other side. */}
      <directionalLight position={[-5, 0.5, 3]} intensity={0.45} color={colors.warm} />
      {/* Pink rim lights from behind: the edges glow slightly. */}
      <directionalLight position={[-3, 3, -6]} intensity={2.6} color={colors.artery} />
      <pointLight position={[3, -3, -4]} intensity={22} distance={14} color={colors.artery} />
      <Cells />
    </Canvas>
  );
}
