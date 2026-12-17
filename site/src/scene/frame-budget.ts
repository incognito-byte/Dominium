const SLOW_FRAME_MS = 24;
const WINDOW = 60;
const SLOW_SHARE = 0.5;
const LONG_PAUSE_MS = 250;

export function createFrameBudget() {
  let last: number | undefined;
  let frames = 0;
  let slow = 0;

  return {
    isStruggling(now: number): boolean {
      const gap = last === undefined ? 0 : now - last;
      last = now;
      if (gap === 0 || gap > LONG_PAUSE_MS) return false;
      frames++;
      if (gap > SLOW_FRAME_MS) slow++;
      if (frames < WINDOW) return false;
      const struggling = slow / frames > SLOW_SHARE;
      frames = 0;
      slow = 0;
      return struggling;
    },
  };
}
