import * as THREE from "three";
import { COLORS, FONT, roundRect } from "./canvas-slab";
import { TIMELINE as T, easeInOut, easeOut, lerp, progress } from "../story/timeline";
import { PLATE_HEIGHT } from "./app-window";

export const ATTACHMENT_SLOT = new THREE.Vector3(-1.1, PLATE_HEIGHT + 0.36, 2.02);

function createPageTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 600;
  canvas.height = 780;
  const c = canvas.getContext("2d")!;
  c.fillStyle = COLORS.card;
  c.fillRect(0, 0, 600, 780);
  c.fillStyle = COLORS.ink;
  c.font = `700 44px ${FONT}`;
  c.fillText("Lease agreement", 50, 100);
  c.fillStyle = "#d9d2c6";
  for (let i = 0; i < 15; i++) c.fillRect(50, 150 + i * 36, i % 4 === 3 ? 320 : 500, 13);
  c.fillStyle = COLORS.accent;
  roundRect(c, 50, 700, 96, 48, 8);
  c.fill();
  c.fillStyle = "#fff";
  c.font = `700 26px ${FONT}`;
  c.fillText("PDF", 68, 733);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function createDocuments(scene: THREE.Scene) {
  const page = createPageTexture();
  const pages = [0, 1, 2].map(() => {
    const paper = new THREE.MeshStandardMaterial({ color: 0xefe9df });
    const face = new THREE.MeshStandardMaterial({ map: page, roughness: 0.8 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.02, 1.95), [paper, paper, face, paper, paper, paper]);
    mesh.castShadow = true;
    scene.add(mesh);
    return mesh;
  });
  const start = new THREE.Vector3();
  const fanned = new THREE.Vector3();

  function update(p: number) {
    const flyIn = progress(p, ...T.pdfIn);
    const slot = easeInOut(progress(p, ...T.pdfSlot));
    pages.forEach((mesh, i) => {
      mesh.visible = flyIn > 0 && slot < 1;
      if (!mesh.visible) return;
      const arrive = easeOut(progress(flyIn, i * 0.12, 0.64 + i * 0.12));
      start.set(-9 - i * 0.6, 3.2 + i * 0.4, 1 + i * 0.3);
      fanned.set(-1.4 + i * 1.25, 1.6 + i * 0.18, 0.2 - i * 0.1);
      mesh.position.lerpVectors(start, fanned, arrive);
      mesh.position.y += Math.sin(arrive * Math.PI) * 0.8;
      mesh.rotation.set(-0.35 * (1 - slot) + (1 - arrive) * 0.9, (i - 1) * 0.22 * (1 - slot) + (1 - arrive) * 1.2, (1 - arrive) * 0.6);
      if (slot > 0) mesh.position.lerp(ATTACHMENT_SLOT, slot);
      mesh.scale.setScalar(lerp(1, 0.12, slot));
    });
  }

  return { update };
}
