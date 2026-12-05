/**
 * Red blood cell shape: the Evans & Fung (1972) biconcave-disc equation,
 *   z(ρ) = ± ½ · √(1 − ρ²) · (c0 + c1·ρ² + c2·ρ⁴),   ρ = r / R  (R = 1),
 * with c0 = 0.207, c1 = 2.003, c2 = −1.123 (the measured 0.81, 7.83, −4.39 µm
 * divided by R = 3.91 µm). The profile is spun around the Y axis (LatheGeometry).
 */
import { LatheGeometry, Vector2 } from "three";

const C0 = 0.207;
const C1 = 2.003;
const C2 = -1.123;

/** Half-thickness of the cell at normalised radius ρ (0 = centre, 1 = rim). */
export function halfThickness(rho: number): number {
  const r2 = rho * rho;
  return 0.5 * Math.sqrt(Math.max(0, 1 - r2)) * (C0 + C1 * r2 + C2 * r2 * r2);
}

/**
 * Low-poly lathe geometry of one cell.
 * @param profilePoints - samples on each face (more near the rim, via sin spacing).
 * @param radialSegments - segments around the axis (≤ 64 for performance).
 */
export function createCellGeometry(profilePoints = 20, radialSegments = 48): LatheGeometry {
  const points: Vector2[] = [];
  // Bottom face, centre → rim, then top face, rim → centre: outward-facing normals.
  for (let i = 0; i <= profilePoints; i += 1) {
    const rho = Math.sin((i / profilePoints) * (Math.PI / 2));
    points.push(new Vector2(rho, -halfThickness(rho)));
  }
  for (let i = profilePoints - 1; i >= 0; i -= 1) {
    const rho = Math.sin((i / profilePoints) * (Math.PI / 2));
    points.push(new Vector2(rho, halfThickness(rho)));
  }
  const geometry = new LatheGeometry(points, radialSegments);
  geometry.computeVertexNormals();
  return geometry;
}
