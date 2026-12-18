import * as THREE from "three";
import { COLORS, createSlab, drawText, fillCard, fillDot, roundRect, setOpacity } from "./canvas-slab";
import { TIMELINE as T, easeInOut, easeOut, fadeWindow, progress } from "../story/timeline";

const CARD_HOME_Y = 1.25;
const TOGGLE = new THREE.Vector3(0.63, 0.1, 0);
const CURSOR_START = new THREE.Vector3(-3.6, 0.5, 1.8);

function createCursor() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0, -0.62);
  shape.lineTo(0.16, -0.47);
  shape.lineTo(0.29, -0.74);
  shape.lineTo(0.39, -0.69);
  shape.lineTo(0.27, -0.43);
  shape.lineTo(0.48, -0.43);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  const mesh = new THREE.Mesh(geometry, [
    new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 }),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }),
  ]);
  mesh.castShadow = true;
  return mesh;
}

export function createWifi(scene: THREE.Scene) {
  const group = new THREE.Group();
  group.position.set(3.4, CARD_HOME_Y, -4.1);
  group.rotation.set(0.95, -0.25, 0);
  scene.add(group);

  const card = createSlab<{ on: boolean }>(2.5, 1.15, 0.08, 0.22, (c, width, _depth, state) => {
    fillCard(c, width, 1.15, "#fbf9f4");
    drawText(c, "Wi-Fi", 0.26, 0.5, 0.24, 600);
    drawText(c, state.on ? "Home network" : "Off", 0.26, 0.84, 0.15, 400, COLORS.muted);
    const x = width - 0.98;
    const y = 0.36;
    c.fillStyle = state.on ? COLORS.good : "#cfc8bc";
    roundRect(c, x, y, 0.72, 0.42, 0.21);
    c.fill();
    fillDot(c, state.on ? x + 0.51 : x + 0.21, y + 0.21, 0.16, "#fff");
  });
  group.add(card.mesh);

  const sign = new THREE.Group();
  sign.rotation.y = -0.35;
  scene.add(sign);
  const arcs = [0.3, 0.55, 0.8].map((radius) => {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.055, 10, 40, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x1f1d1a, roughness: 0.5, transparent: true }),
    );
    arc.rotation.z = Math.PI / 4;
    arc.castShadow = true;
    sign.add(arc);
    return arc;
  });
  const dot = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0x1f1d1a, transparent: true }),
  );
  dot.castShadow = true;
  sign.add(dot);
  const slash = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.08, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xb9674e, transparent: true }),
  );
  slash.rotation.z = -Math.PI / 4;
  slash.position.set(0, 0.42, 0.1);
  slash.castShadow = true;
  sign.add(slash);

  const cursor = createCursor();
  scene.add(cursor);
  const cursorTilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0.35));

  const ripple = new THREE.Mesh(
    new THREE.RingGeometry(0.2, 0.26, 40),
    new THREE.MeshBasicMaterial({ color: 0xb9674e, transparent: true, opacity: 0, side: THREE.DoubleSide }),
  );
  ripple.position.copy(TOGGLE);
  ripple.rotation.x = -Math.PI / 2;
  group.add(ripple);

  const cursorPoint = new THREE.Vector3();

  function update(p: number, time: number, online: boolean) {
    const opacity = fadeWindow(p, 0.4103, 0.5235, 0.02) * (1 - progress(p, 0.9015, 0.914));
    const visible = opacity > 0;
    group.visible = visible;
    sign.visible = visible;
    cursor.visible = visible && p > 0.425;
    if (!visible) return;

    card.draw({ on: online });
    card.mesh.material.opacity = opacity;
    group.position.y = CARD_HOME_Y + (1 - easeOut(progress(p, 0.4103, 0.4287))) * 1.5;
    sign.position.set(group.position.x - 0.2, group.position.y + 1.25 + Math.sin(time * 1.2) * 0.04, group.position.z - 0.3);

    const off = progress(p, ...T.arcsOff);
    arcs.forEach((arc, i) => {
      const fade = easeOut(progress(off, i * 0.12, i * 0.12 + 0.6));
      arc.position.y = -fade * 0.06 * (i + 1);
      arc.material.opacity = opacity * (1 - fade * 0.55);
      arc.material.color.setHex(fade > 0.4 ? 0x8a847a : 0x1f1d1a);
    });
    dot.material.opacity = opacity;
    const slashIn = easeOut(progress(off, 0.25, 1));
    slash.scale.x = Math.max(0.001, slashIn);
    slash.material.opacity = opacity * slashIn;

    const travel = easeInOut(progress(p, ...T.toWifi));
    const press = Math.max(0, 1 - Math.abs(p - T.click) / 0.006);
    cursorPoint.copy(CURSOR_START).lerp(TOGGLE, travel);
    cursorPoint.y += 0.35 + Math.sin(travel * Math.PI) * 0.8 - press * 0.25;
    group.updateMatrixWorld();
    cursor.position.copy(cursorPoint.applyMatrix4(group.matrixWorld));
    cursor.quaternion.copy(group.quaternion).multiply(cursorTilt);

    const ring = progress(p, T.click, T.click + 0.02);
    ripple.scale.setScalar(1 + ring * 3);
    setOpacity(ripple.material, p >= T.click && ring < 1 ? (1 - ring) * 0.8 : 0);
    ripple.material.transparent = true;
  }

  return { sign, card: group, update };
}
