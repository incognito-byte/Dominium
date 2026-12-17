import * as THREE from "three";
import { createSlab, drawText, fillDot, setOpacity } from "./canvas-slab";
import { TIMELINE as T, easeInOut, lerp, progress } from "../story/timeline";

export function createAppIcon(scene: THREE.Scene, reducedMotion: boolean) {
  const icon = createSlab<object>(
    2.6,
    2.6,
    0.5,
    0.62,
    (c, width, depth) => {
      const gradient = c.createLinearGradient(0, 0, width, depth);
      gradient.addColorStop(0, "#d38a6f");
      gradient.addColorStop(1, "#8a4431");
      c.fillStyle = gradient;
      c.fillRect(0, 0, width, depth);
      fillDot(c, width / 2, depth / 2 - 0.12, 0.5, "#fbf3ec");
      fillDot(c, width / 2, depth / 2 - 0.12, 0.22, "#9a4f38");
      drawText(c, "Dominium", width / 2, depth - 0.38, 0.26, 700, "#fbf3ec", "center");
    },
    260,
  );
  scene.add(icon.mesh);

  function update(p: number, time: number) {
    const up = easeInOut(progress(p, ...T.iconUp));
    icon.mesh.visible = up > 0;
    if (!icon.mesh.visible) return;
    const sway = reducedMotion ? 0 : Math.sin(time * 0.5) * 0.05;
    icon.mesh.scale.setScalar(lerp(0.2, 0.82, up));
    icon.mesh.position.set(0, lerp(2.2, 1.5, up) + Math.sin(time * 0.9) * 0.05 * up, 0);
    icon.mesh.rotation.set(lerp(0, Math.PI / 2 - 0.12, up), lerp(0.6, -0.25, up) + sway, 0);
    setOpacity(icon.mesh.material, up);
  }

  return { draw: () => icon.draw({}), update };
}
