export interface Move {
  from: number;
  to: number;
  change: number;
}

const SHARED_WITH_CAMERA = 0.3;

export function moves(track: number[], smallest: number): Move[] {
  const last = track.length - 1;
  const between = (start: number, end: number): Move => ({ from: start / last, to: end / last, change: track[end] - track[start] });
  const found: Move[] = [];
  let start = 0;
  let furthest = 0;
  let direction = 0;
  for (let i = 1; i <= last; i++) {
    if (direction === 0) {
      if (Math.abs(track[i] - track[start]) < smallest) continue;
      direction = Math.sign(track[i] - track[start]);
      furthest = i;
    } else if ((track[i] - track[furthest]) * direction > 0) {
      furthest = i;
    } else if ((track[furthest] - track[i]) * direction >= smallest) {
      found.push(between(start, furthest));
      start = furthest;
      furthest = i;
      direction = -direction;
    }
  }
  if (direction !== 0) found.push(between(start, furthest));
  return found;
}

function followsCamera(move: Move, cameraOnly: Move[]) {
  return cameraOnly.some((camera) => {
    const shared = Math.min(camera.to, move.to) - Math.max(camera.from, move.from);
    return Math.sign(camera.change) === Math.sign(move.change) && shared > SHARED_WITH_CAMERA * (move.to - move.from);
  });
}

export function addedMoves(cameraOnly: Move[], framed: Move[]): Move[] {
  return framed.filter((move) => !followsCamera(move, cameraOnly));
}
