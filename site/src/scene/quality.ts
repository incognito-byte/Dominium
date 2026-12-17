const lowPower =
  matchMedia("(pointer: coarse)").matches || Math.min(screen.width, screen.height) < 600;

export const QUALITY = lowPower
  ? { pixelRatio: 1.5, shadowMapSize: 1024, texelScale: 0.6, groundTextureSize: 512 }
  : { pixelRatio: 2, shadowMapSize: 2048, texelScale: 1, groundTextureSize: 1024 };
