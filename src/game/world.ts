import { clamp, mulberry32 } from "@/game/math";

export const MAP_R = 210;

export type AABB = {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
};

export type BoxSpec = {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  ry: number;
  kind: "wall" | "roof" | "trim" | "road" | "crate";
};

export type SpawnPoint = { x: number; z: number; kind: "weapon" | "ammo" | "heal" | "armor"; weapon?: string };

export type WorldData = {
  buildings: AABB[];
  boxes: BoxSpec[];
  trees: { x: number; z: number; s: number; palm: boolean }[];
  rocks: { x: number; z: number; s: number }[];
  loots: { x: number; z: number; kind: SpawnPoint["kind"]; weapon?: string }[];
  jeeps: { x: number; z: number; yaw: number }[];
};

const ROAD_HALF = 7;
const RING_R = 98;
const RING_HALF = 6.5;

export function roadMask(x: number, z: number) {
  const cross = Math.abs(z) < ROAD_HALF || Math.abs(x) < ROAD_HALF ? 1 : 0;
  const r = Math.hypot(x, z);
  const ring = Math.abs(r - RING_R) < RING_HALF ? 1 : 0;
  return Math.max(cross, ring);
}

export function terrainHeight(x: number, z: number) {
  const d2 = x * x + z * z;
  const island = Math.max(0, 1 - d2 / (MAP_R * MAP_R));
  const edge = Math.min(1, island * 3.4);
  const hills =
    Math.sin(x * 0.02) * Math.cos(z * 0.017) * 5.2 +
    Math.sin(x * 0.008 + z * 0.006) * 6.4 +
    Math.cos(x * 0.05 + 1.2) * Math.sin(z * 0.042) * 1.5;
  const road = roadMask(x, z);
  return edge * (1.6 + Math.max(-0.4, hills)) * (1 - road * 0.72);
}

function pushBox(boxes: BoxSpec[], x: number, y: number, z: number, sx: number, sy: number, sz: number, kind: BoxSpec["kind"], ry = 0) {
  boxes.push({ x, y, z, sx, sy, sz, ry, kind });
}

function addWall(buildings: AABB[], boxes: BoxSpec[], x: number, z: number, sx: number, sz: number, h: number, base: number) {
  buildings.push({
    minX: x - sx / 2,
    maxX: x + sx / 2,
    minZ: z - sz / 2,
    maxZ: z + sz / 2,
    minY: 0,
    maxY: base + h,
  });
  pushBox(boxes, x, base + h / 2, z, sx, h, sz, "wall");
}

function addCompound(buildings: AABB[], boxes: BoxSpec[], cx: number, cz: number, w: number, d: number, floors: number) {
  const t = 0.8;
  const h = floors * 3.15;
  const base = terrainHeight(cx, cz);
  const door = 2.5;
  addWall(buildings, boxes, cx, cz - d / 2, w, t, h, base);
  const seg = Math.max(0.6, (w - door) / 2);
  addWall(buildings, boxes, cx - (door / 2 + seg / 2), cz + d / 2, seg, t, h, base);
  addWall(buildings, boxes, cx + (door / 2 + seg / 2), cz + d / 2, seg, t, h, base);
  // Lintel — high enough to walk under.
  pushBox(boxes, cx, base + h * 0.86, cz + d / 2, door, h * 0.28, t, "wall");
  buildings.push({
    minX: cx - door / 2,
    maxX: cx + door / 2,
    minZ: cz + d / 2 - t / 2,
    maxZ: cz + d / 2 + t / 2,
    minY: base + 2.15,
    maxY: base + h,
  });
  addWall(buildings, boxes, cx - w / 2, cz, t, d, h, base);
  addWall(buildings, boxes, cx + w / 2, cz, t, d, h, base);
  pushBox(boxes, cx, base + h + 0.18, cz, w + 0.7, 0.42, d + 0.7, "roof");
  pushBox(boxes, cx, base + 1.2, cz + d / 2 + 0.55, door * 0.95, 0.12, 1.15, "trim");
}

export function buildWorld(): WorldData {
  const buildings: AABB[] = [];
  const boxes: BoxSpec[] = [];
  const spots: [number, number, number, number, number][] = [
    [76, 54, 24, 16, 2],
    [-88, 42, 20, 16, 2],
    [68, -74, 22, 16, 1],
    [-74, -66, 18, 18, 2],
    [128, 24, 16, 12, 1],
    [-136, -22, 18, 14, 1],
    [24, 128, 18, 14, 2],
    [-22, -132, 20, 14, 1],
    [156, 88, 14, 12, 1],
    [-148, 96, 16, 12, 1],
    [146, -96, 16, 14, 2],
    [-128, -108, 18, 12, 1],
    [36, 78, 12, 10, 1],
    [-48, -36, 14, 12, 1],
    [104, -36, 12, 16, 2],
    [-18, 58, 12, 10, 1],
  ];
  for (const [x, z, w, d, f] of spots) addCompound(buildings, boxes, x, z, w, d, f);

  // Road decks sit just above the terrain sample so the cross reads from the air.
  const roadY = (x: number, z: number) => terrainHeight(x, z) + 0.08;
  for (let i = -18; i <= 18; i++) {
    const x = i * 11;
    pushBox(boxes, x, roadY(x, 0) + 0.05, 0, 11, 0.08, 9.5, "road");
    const z = i * 11;
    pushBox(boxes, 0, roadY(0, z) + 0.05, z, 9.5, 0.08, 11, "road");
  }
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const x = Math.cos(a) * RING_R;
    const z = Math.sin(a) * RING_R;
    pushBox(boxes, x, roadY(x, z) + 0.05, z, 14, 0.08, 8, "road", -a);
  }

  const rng = mulberry32(0xba771e);
  const trees: WorldData["trees"] = [];
  const rocks: WorldData["rocks"] = [];
  let guard = 0;
  while (trees.length < 220 && guard < 4000) {
    guard++;
    const x = (rng() * 2 - 1) * (MAP_R - 18);
    const z = (rng() * 2 - 1) * (MAP_R - 18);
    if (terrainHeight(x, z) < 0.55) continue;
    if (roadMask(x, z) > 0) continue;
    if (blocked(buildings, x, z, 3.2)) continue;
    trees.push({ x, z, s: 0.75 + rng() * 0.9, palm: rng() > 0.45 });
  }
  guard = 0;
  while (rocks.length < 36 && guard < 800) {
    guard++;
    const x = (rng() * 2 - 1) * (MAP_R - 16);
    const z = (rng() * 2 - 1) * (MAP_R - 16);
    if (terrainHeight(x, z) < 0.4) continue;
    if (roadMask(x, z) > 0) continue;
    if (blocked(buildings, x, z, 2)) continue;
    rocks.push({ x, z, s: 0.5 + rng() * 1.1 });
  }

  const weaponBag = ["pistol", "pistol", "smg", "rifle", "rifle", "shotgun", "sniper"];
  const loots: WorldData["loots"] = [];
  guard = 0;
  while (loots.length < 96 && guard < 2500) {
    guard++;
    const x = (rng() * 2 - 1) * (MAP_R - 22);
    const z = (rng() * 2 - 1) * (MAP_R - 22);
    if (terrainHeight(x, z) < 0.45) continue;
    if (blocked(buildings, x, z, 1.2)) continue;
    const roll = rng();
    if (roll < 0.46) loots.push({ x, z, kind: "weapon", weapon: weaponBag[Math.floor(rng() * weaponBag.length)] });
    else if (roll < 0.7) loots.push({ x, z, kind: "ammo" });
    else if (roll < 0.86) loots.push({ x, z, kind: "heal" });
    else loots.push({ x, z, kind: "armor" });
  }

  const jeeps = [
    { x: 22, z: 0, yaw: Math.PI / 2 },
    { x: -18, z: 64, yaw: 0 },
  ];

  return { buildings, boxes, trees, rocks, loots, jeeps };
}

function blocked(buildings: AABB[], x: number, z: number, pad: number) {
  for (const b of buildings) {
    if (x > b.minX - pad && x < b.maxX + pad && z > b.minZ - pad && z < b.maxZ + pad) return true;
  }
  return false;
}

export function collideCircle(
  x: number,
  z: number,
  radius: number,
  buildings: AABB[],
  feetY = 0,
  bodyH = 1.7,
) {
  for (const b of buildings) {
    if (b.minY > feetY + bodyH - 0.15) continue;
    if (b.maxY < feetY + 0.25) continue;
    const cx = clamp(x, b.minX, b.maxX);
    const cz = clamp(z, b.minZ, b.maxZ);
    let dx = x - cx;
    let dz = z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 < radius * radius) {
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        const push = radius - d;
        x += (dx / d) * push;
        z += (dz / d) * push;
      } else {
        const left = x - b.minX;
        const right = b.maxX - x;
        const north = z - b.minZ;
        const south = b.maxZ - z;
        const m = Math.min(left, right, north, south);
        if (m === left) x = b.minX - radius;
        else if (m === right) x = b.maxX + radius;
        else if (m === north) z = b.minZ - radius;
        else z = b.maxZ + radius;
      }
    }
  }
  const h = Math.hypot(x, z);
  const limit = MAP_R - 3;
  if (h > limit) {
    const s = limit / h;
    x *= s;
    z *= s;
  }
  return { x, z };
}

export function segmentHitsBuilding(x0: number, z0: number, x1: number, z1: number, buildings: AABB[]) {
  for (const b of buildings) {
    if (b.minY > 1.85) continue;
    if (segAabb2d(x0, z0, x1, z1, b)) return true;
  }
  return false;
}

function segAabb2d(x0: number, z0: number, x1: number, z1: number, b: AABB) {
  // Liang–Barsky against the rectangle.
  let t0 = 0;
  let t1 = 1;
  const dx = x1 - x0;
  const dz = z1 - z0;
  const p = [-dx, dx, -dz, dz];
  const q = [x0 - b.minX, b.maxX - x0, z0 - b.minZ, b.maxZ - z0];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return false;
    } else {
      const r = q[i] / p[i];
      if (p[i] < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1 && t1 >= 0 && t0 <= 1;
}

export function rayAABB(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, b: AABB) {
  let tmin = 0;
  let tmax = 1e9;
  const xs = [b.minX, b.maxX];
  const ys = [b.minY, b.maxY];
  const zs = [b.minZ, b.maxZ];
  const o = [ox, oy, oz];
  const d = [dx, dy, dz];
  const mins = [xs[0], ys[0], zs[0]];
  const maxs = [xs[1], ys[1], zs[1]];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-8) {
      if (o[i] < mins[i] || o[i] > maxs[i]) return null;
    } else {
      let t1 = (mins[i] - o[i]) / d[i];
      let t2 = (maxs[i] - o[i]) / d[i];
      if (t1 > t2) {
        const s = t1;
        t1 = t2;
        t2 = s;
      }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
  }
  if (tmax < 0) return null;
  return tmin >= 0 ? tmin : tmax;
}

/** Ray vs vertical capsule. Returns distance or null. */
export function rayCapsule(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  radius: number,
) {
  const bax = bx - ax;
  const bay = by - ay;
  const baz = bz - az;
  const oax = ox - ax;
  const oay = oy - ay;
  const oaz = oz - az;
  const baba = bax * bax + bay * bay + baz * baz;
  const bard = bax * dx + bay * dy + baz * dz;
  const baoa = bax * oax + bay * oay + baz * oaz;
  const rdoa = dx * oax + dy * oay + dz * oaz;
  const oaoa = oax * oax + oay * oay + oaz * oaz;
  const aa = baba - bard * bard;
  const bb = baba * rdoa - baoa * bard;
  const cc = baba * oaoa - baoa * baoa - radius * radius * baba;
  const hitCap = (px: number, py: number, pz: number) => {
    const ocx = ox - px;
    const ocy = oy - py;
    const ocz = oz - pz;
    const b2 = dx * ocx + dy * ocy + dz * ocz;
    const c2 = ocx * ocx + ocy * ocy + ocz * ocz - radius * radius;
    const h2 = b2 * b2 - c2;
    if (h2 < 0) return null;
    const t = -b2 - Math.sqrt(h2);
    return t > 0 ? t : null;
  };
  if (aa < 1e-6) {
    return hitCap(ax, ay, az) ?? hitCap(bx, by, bz);
  }
  const h = bb * bb - aa * cc;
  if (h >= 0) {
    const t = (-bb - Math.sqrt(h)) / aa;
    const y = baoa + t * bard;
    if (t > 0 && y > 0 && y < baba) return t;
  }
  const yEnd = baoa;
  if (yEnd <= 0) return hitCap(ax, ay, az);
  return hitCap(bx, by, bz);
}
