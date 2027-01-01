import { JAR } from "./shader";

const INNER = JAR.brim - JAR.floor;

/** The wave in the layer boundaries. The same sum as `bend` in the shader. */
const bend = (angle: number, y: number) =>
  0.016 * Math.sin(angle * 2 + y * 3.1) + 0.011 * Math.sin(angle * 3 - y * 5.3 + 1.7) + 0.005 * Math.sin(angle * 7 + y * 2.2 + 0.6);

/** Screen position of a point on the jar, as fractions of the jar's box. Mirrors the camera in the shader. */
export function project(x: number, share: number, z: number, pitch: number, aspect: number) {
  const y = JAR.floor + share * INNER - JAR.target;
  const depth = JAR.distance - (y * Math.sin(pitch) + z * Math.cos(pitch));
  const up = y * Math.cos(pitch) - z * Math.sin(pitch);
  const scale = JAR.distance / depth / (JAR.viewHeight / 2);
  return { left: 0.5 + (x * scale) / aspect / 2, top: 0.5 - (up * scale) / 2 };
}

/** How high up the front of the dust is this point, as a share of the scale? Null when it is beside the jar. */
export function pick(left: number, top: number, yaw: number, pitch: number, aspect: number): number | null {
  const half = JAR.viewHeight / 2;
  const px = (left * 2 - 1) * aspect * half;
  const py = (1 - top * 2) * half;
  const F = JAR.distance;
  const [sin, cos] = [Math.sin(pitch), Math.cos(pitch)];
  const from = [0, JAR.target + F * sin, F * cos];
  const ray = [px, -sin * F + cos * py, -cos * F - sin * py];
  const a = ray[0] ** 2 + ray[2] ** 2;
  const b = from[2] * ray[2];
  const c = from[2] ** 2 - JAR.dustRadius ** 2;
  const disc = b * b - a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / a;
  const y = from[1] + ray[1] * t - JAR.floor;
  return (y + bend(Math.atan2(ray[0] * t, from[2] + ray[2] * t) + yaw, y)) / INNER;
}
