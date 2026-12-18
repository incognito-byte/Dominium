import * as THREE from "three";
import { QUALITY } from "./quality";

export const FONT = '"Inter Tight", system-ui, sans-serif';
export const COLORS = {
  ink: "#1f1d1a",
  muted: "#7a746a",
  accent: "#b9674e",
  accentInk: "#9a4f38",
  soft: "#f5e6de",
  good: "#4f8f63",
  card: "#fffdf9",
} as const;

export type Paint<S> = (c: CanvasRenderingContext2D, width: number, depth: number, state: S) => void;

export interface Slab<S> {
  mesh: THREE.Mesh<THREE.ExtrudeGeometry, THREE.MeshStandardMaterial>;
  width: number;
  depth: number;
  canvas: HTMLCanvasElement;
  draw(state: S): void;
}

export function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

export function fillCard(c: CanvasRenderingContext2D, width: number, depth: number, fill: string = COLORS.card) {
  c.fillStyle = fill;
  c.fillRect(0, 0, width, depth);
}

export function drawText(
  c: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  weight = 400,
  color: string = COLORS.ink,
  align: CanvasTextAlign = "left",
) {
  c.font = `${weight} ${size}px ${FONT}`;
  c.fillStyle = color;
  c.textAlign = align;
  c.fillText(text, x, y);
  c.textAlign = "left";
}

const MARK_PATHS = ["M20 96V38Q20 22 36 22H64V46H44V96Z", "M60 108V68H84V20H108V92Q108 108 92 108Z"];

export function drawMark(c: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size / 88, size / 88);
  c.translate(-20, -20);
  c.fillStyle = color;
  for (const path of MARK_PATHS) c.fill(new Path2D(path));
  c.restore();
}

export function fillDot(c: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, radius, 0, Math.PI * 2);
  c.fill();
}

function roundedShape(width: number, depth: number, radius: number) {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -depth / 2;
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + depth - radius);
  shape.quadraticCurveTo(x + width, y + depth, x + width - radius, y + depth);
  shape.lineTo(x + radius, y + depth);
  shape.quadraticCurveTo(x, y + depth, x, y + depth - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

const SQUIRCLE_EXPONENT = 5;
const SQUIRCLE_POINTS = 128;

export function squircleShape(width: number, depth: number) {
  const shape = new THREE.Shape();
  const curve = (value: number) => Math.sign(value) * Math.abs(value) ** (2 / SQUIRCLE_EXPONENT);
  for (let i = 0; i < SQUIRCLE_POINTS; i++) {
    const angle = (i / SQUIRCLE_POINTS) * Math.PI * 2;
    const x = (width / 2) * curve(Math.cos(angle));
    const y = (depth / 2) * curve(Math.sin(angle));
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

export function createSlab<S>(
  width: number,
  depth: number,
  height: number,
  corner: number | THREE.Shape,
  paint: Paint<S>,
  basePixelsPerUnit = 230,
): Slab<S> {
  const pixelsPerUnit = basePixelsPerUnit * QUALITY.texelScale;
  const outline = typeof corner === "number" ? roundedShape(width, depth, corner) : corner;
  const geometry = new THREE.ExtrudeGeometry(outline, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 8,
  });
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, (position.getX(i) + width / 2) / width, (position.getY(i) + depth / 2) / depth);
  }
  geometry.rotateX(-Math.PI / 2);

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * pixelsPerUnit);
  canvas.height = Math.round(depth * pixelsPerUnit);
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.6, transparent: true }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  let drawnKey = "";
  return {
    mesh,
    width,
    depth,
    canvas,
    draw(state) {
      const key = JSON.stringify(state);
      if (key === drawnKey) return;
      drawnKey = key;
      context.save();
      context.scale(pixelsPerUnit, pixelsPerUnit);
      context.clearRect(0, 0, width, depth);
      paint(context, width, depth, state);
      context.restore();
      texture.needsUpdate = true;
    },
  };
}

export function setOpacity(material: THREE.Material, opacity: number) {
  material.opacity = opacity;
  material.transparent = opacity < 1;
}
