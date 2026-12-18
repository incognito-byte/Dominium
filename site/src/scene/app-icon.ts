import * as THREE from "three";
import { createSlab, drawMark, setOpacity, squircleShape } from "./canvas-slab";
import { TIMELINE as T, easeInOut, lerp, progress } from "../story/timeline";

export function createAppIcon(scene: THREE.Scene, reducedMotion: boolean) {
  const icon = createSlab<object>(
    2.6,
    2.6,
    0.5,
    squircleShape(2.6, 2.6),
    (c, width, depth) => {
      c.fillStyle = "#f2f0ea";
      c.fillRect(0, 0, width, depth);
      drawMark(c, width / 2, depth / 2, width * 0.55, "#17201c");
    },
    260,
  );
  scene.add(icon.mesh);

  function update(p: number, time: number) {
    const up = easeInOut(progress(p, ...T.iconUp));
    const appear = progress(p, ...T.handoff);
    icon.mesh.visible = appear > 0;
    if (!icon.mesh.visible) return;
    const sway = reducedMotion ? 0 : Math.sin(time * 0.5) * 0.05;
    icon.mesh.scale.setScalar(lerp(0.71, 0.82, up));
    icon.mesh.position.set(0, lerp(2.2, 2.4, up) + Math.sin(time * 0.9) * 0.05 * up, 0);
    icon.mesh.rotation.set(lerp(0, Math.PI / 2 - 0.12, up), lerp(0.6, -0.25, up) + sway, 0);
    setOpacity(icon.mesh.material, appear);
  }

  return { draw: () => icon.draw({}), update };
}
