/**
 * The 3D hero scene (lazy chunk, loaded only on capable devices after first paint).
 * Six glossy red cells slowly spin and float, each with its own speed and phase;
 * the group tilts very slightly towards the pointer (max 5°). One geometry and
 * one material are shared by all cells. Rendering stops when `active` is false.
 */
import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Color, MathUtils, MeshPhysicalMaterial, type Group, type Mesh } from "three";
import { createCellGeometry } from "./cellGeometry";

/** Max parallax tilt: 5 degrees. */
const MAX_TILT = MathUtils.degToRad(5);

interface CellSpec {
  position: [number, number, number];
  scale: number;
  tilt: [number, number];
  spin: number;
  float: number;
  phase: number;
}

// Hand-placed, compact cluster (fits the frame with margin, so no cell is ever cut):
// larger cells in front, smaller ones behind; calm speeds (rad/s).
const CELLS: readonly CellSpec[] = [
  { position: [-0.45, 0.2, 0.5], scale: 0.95, tilt: [1.05, 0.35], spin: 0.16, float: 0.07, phase: 0 },
  { position: [0.85, -0.4, 0.15], scale: 0.8, tilt: [0.7, -0.5], spin: -0.12, float: 0.06, phase: 1.7 },
  { position: [0.3, 0.95, -0.6], scale: 0.65, tilt: [1.35, 0.2], spin: 0.1, float: 0.05, phase: 3.1 },
  { position: [-1.15, -0.75, -0.4], scale: 0.62, tilt: [0.45, 0.9], spin: -0.14, float: 0.07, phase: 4.4 },
  { position: [1.25, 0.7, -1.1], scale: 0.48, tilt: [0.9, -0.2], spin: 0.18, float: 0.05, phase: 2.3 },
  { position: [-0.15, -1.1, 0.25], scale: 0.52, tilt: [1.2, -0.7], spin: 0.13, float: 0.06, phase: 5.2 },
];

/** Colours from the design tokens (never hard-coded). */
function tokenColor(name: string, fallback: string): Color {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return new Color(value || fallback);
}

function Cells() {
  const group = useRef<Group>(null);
  const meshes = useRef<(Mesh | null)[]>([]);
  const pointer = useRef({ x: 0, y: 0 });
  const geometry = useMemo(() => createCellGeometry(), []);
  const material = useMemo(
    () =>
      new MeshPhysicalMaterial({
        color: tokenColor("--color-brand-deep", "#8b2a33").lerp(tokenColor("--color-brand", "#c8404b"), 0.45),
        roughness: 0.42,
        metalness: 0,
        clearcoat: 0.55,
        clearcoatRoughness: 0.3,
        sheen: 1,
        sheenRoughness: 0.45,
        sheenColor: tokenColor("--color-artery", "#f2a3ac"),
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
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    CELLS.forEach((cell, index) => {
      const mesh = meshes.current[index];
      if (!mesh) return;
      mesh.rotation.y += cell.spin * delta;
      mesh.position.y = cell.position[1] + Math.sin(t * 0.6 + cell.phase) * cell.float;
    });
    const g = group.current;
    if (g) {
      // Ease towards the pointer: never more than 5°, never fast.
      g.rotation.x = MathUtils.damp(g.rotation.x, pointer.current.y * MAX_TILT, 2, delta);
      g.rotation.y = MathUtils.damp(g.rotation.y, pointer.current.x * MAX_TILT, 2, delta);
    }
  });

  return (
    <group ref={group}>
      {CELLS.map((cell, index) => (
        <group key={index} position={cell.position} rotation={[cell.tilt[0], 0, cell.tilt[1]]}>
          <mesh
            ref={(mesh) => {
              meshes.current[index] = mesh;
            }}
            geometry={geometry}
            material={material}
            scale={cell.scale}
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
  const artery = useMemo(() => tokenColor("--color-artery", "#f2a3ac"), []);
  return (
    <Canvas
      dpr={[1, 1.5]}
      frameloop={active ? "always" : "demand"}
      gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
      camera={{ position: [0, 0, 9], fov: 30 }}
      onCreated={() => requestAnimationFrame(() => requestAnimationFrame(onReady))}
      aria-hidden="true"
    >
      <ambientLight intensity={0.45} />
      {/* soft key light from the upper front */}
      <directionalLight position={[3, 4, 5]} intensity={2.4} />
      {/* rim lights from behind: pink edge glow */}
      <directionalLight position={[-4, 2, -5]} intensity={2.2} color={artery} />
      <pointLight position={[3, -3, -3]} intensity={18} distance={12} color={artery} />
      <Cells />
    </Canvas>
  );
}
