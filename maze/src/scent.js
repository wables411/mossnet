// The way out, as the air knows it. From every open tile, which way is one tile nearer the exit and how many tiles
// off it is: the spores in the air drift that way (particles.js), faintly far off and plainly near, so a walker who
// stops and watches the air can read it. Nothing on the display says so.
import { WALL } from './maze.js?v=9e715db3';

export function scentOf(maze, c) {
  const W = maze.W, H = maze.H, n = W * H;
  const open = (x, y) => x >= 0 && y >= 0 && x < W && y < H && maze.grid[y * W + x] !== WALL;
  if (maze.sealed || !maze.exit || !open(maze.exit.x, maze.exit.y)) return null;
  const d = new Int32Array(n).fill(-1), dir = new Float32Array(n * 2);
  const q = [maze.exit.x, maze.exit.y]; d[maze.exit.y * W + maze.exit.x] = 0;
  const ed = maze.exit.dir || [0, 0]; dir[(maze.exit.y * W + maze.exit.x) * 2] = ed[0]; dir[(maze.exit.y * W + maze.exit.x) * 2 + 1] = ed[1];
  for (let i = 0; i < q.length; i += 2) {
    const x = q[i], y = q[i + 1], v = d[y * W + x];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!open(nx, ny) || d[ny * W + nx] >= 0) continue;
      d[ny * W + nx] = v + 1; dir[(ny * W + nx) * 2] = -dx; dir[(ny * W + nx) * 2 + 1] = -dy; q.push(nx, ny);
    }
  }
  return {
    // at world (x, z): out[0], out[1] the way to go (x, z), out[2] how strong (0 in a wall, 0..1 nearer the exit)
    at(x, z, out) {
      const gx = Math.floor(x / c), gy = Math.floor(z / c);
      if (!open(gx, gy)) { out[0] = out[1] = out[2] = 0; return out; }
      const i = gy * W + gx; if (d[i] < 0) { out[0] = out[1] = out[2] = 0; return out; }
      out[0] = dir[i * 2]; out[1] = dir[i * 2 + 1]; out[2] = 1 / (1 + d[i] / 5);
      return out;
    },
    steps(x, z) { const gx = Math.floor(x / c), gy = Math.floor(z / c); return open(gx, gy) ? d[gy * W + gx] : -1; },
  };
}
