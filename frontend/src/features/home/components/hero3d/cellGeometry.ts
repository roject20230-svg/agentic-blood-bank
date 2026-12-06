/**
 * Red blood cell shape, based on the Evans & Fung (1972) biconcave-disc equation:
 *   z(ρ) = ± ½ · √(1 − ρ²) · (c0 + c1·ρ² + c2·ρ⁴),   ρ = r / R  (R = 1).
 * The measured values (c0 0.207, c1 2.003, c2 −1.123) give a fairly flat cell;
 * we use a thinner centre and a fuller rim (c0 0.12, c1 2.3, c2 −1.3) so the
 * dimple reads clearly at hero size, like a medical illustration:
 * rim ≈ 0.32 half-thickness, centre ≈ 0.06 (about 5 : 1).
 * The profile is spun around the Y axis (LatheGeometry), and every vertex gets
 * a colour: dark in the sunken centre, brighter on the rim (fake ambient
 * occlusion, no post-processing).
 */
import { BufferAttribute, Color, LatheGeometry, MathUtils, Vector2 } from "three";

const C0 = 0.12;
const C1 = 2.3;
const C2 = -1.3;

/** Half-thickness of the cell at normalised radius ρ (0 = centre, 1 = rim). */
export function halfThickness(rho: number): number {
  const r2 = rho * rho;
  return 0.5 * Math.sqrt(Math.max(0, 1 - r2)) * (C0 + C1 * r2 + C2 * r2 * r2);
}

export interface CellColors {
  /** Colour of the sunken centre. */
  centre: Color;
  /** Colour of the thick rim. */
  rim: Color;
}

/**
 * Lathe geometry of one cell, with vertex colours.
 * @param colors - centre and rim colours (from the design tokens).
 * @param profilePoints - samples on each face (denser near the rim, via sin spacing).
 * @param radialSegments - segments around the axis (≤ 64 for performance).
 */
export function createCellGeometry(colors: CellColors, profilePoints = 28, radialSegments = 64): LatheGeometry {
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

  // Vertex colours: centre colour inside the dimple, rim colour on the torus.
  const position = geometry.getAttribute("position");
  const colorArray = new Float32Array(position.count * 3);
  const mixed = new Color();
  for (let i = 0; i < position.count; i += 1) {
    const rho = Math.hypot(position.getX(i), position.getZ(i));
    const t = MathUtils.smoothstep(rho, 0.25, 0.8);
    mixed.copy(colors.centre).lerp(colors.rim, t);
    colorArray.set([mixed.r, mixed.g, mixed.b], i * 3);
  }
  geometry.setAttribute("color", new BufferAttribute(colorArray, 3));
  return geometry;
}
