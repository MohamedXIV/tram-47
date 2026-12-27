import { getLocationDef } from './contentRegistry';
import type { LocationId, Point2D } from './types';

/**
 * Pure TypeScript 2D Waypoint Navigation, A* Obstacle Avoidance & Crowd Steering
 *
 * Provides deterministic, zero-Babylon spatial navigation for all 1947 Cairo scenes:
 * - Walkable bounds + real furniture/counter/table obstacles per scene archetype
 * - Fast 2D grid A* pathfinding with obstacle clearance & line-of-sight smoothing
 * - Local crowd separation so NPCs walk cleanly around furniture, doors, and each other
 */

export interface NavObstacle2D {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface SceneNavProfile {
  location: LocationId;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  cellSize: number;
  obstacles: readonly NavObstacle2D[];
}

const DEFAULT_CELL_SIZE = 0.45;
const OBSTACLE_PADDING = 0.16;

export function getSceneNavigationProfile(location: LocationId): SceneNavProfile {
  const def = getLocationDef(location);
  const archetype = def?.sceneArchetype;
  const venueKind = def?.venueProfile?.kind;

  if (location === 'hara_alley' || archetype === 'exterior_hara') {
    return {
      location,
      minX: -5.4,
      maxX: 6.0,
      minZ: 0.15,
      maxZ: 1.35,
      cellSize: DEFAULT_CELL_SIZE,
      obstacles: [
        // Sidewalk ahwa table (x=1.5, z=1.35)
        { id: 'ahwa_table', minX: 0.9, maxX: 2.1, minZ: 1.0, maxZ: 1.7 },
        // Tram stop bench (x=5.4, z=1.52)
        { id: 'tram_bench', minX: 4.6, maxX: 6.1, minZ: 1.25, maxZ: 1.8 },
      ],
    };
  }

  if (location === 'street' || archetype === 'exterior_street') {
    return {
      location,
      minX: -6.8,
      maxX: 10.6,
      minZ: 0.15,
      maxZ: 1.4,
      cellSize: DEFAULT_CELL_SIZE,
      obstacles: [
        // Newsstand kiosk & street bench
        { id: 'newsstand', minX: -4.2, maxX: -2.9, minZ: 1.15, maxZ: 1.8 },
        { id: 'tram_shelter', minX: -6.2, maxX: -5.0, minZ: 1.15, maxZ: 1.8 },
      ],
    };
  }

  if (location === 'staircase' || archetype === 'staircase_sectional') {
    return {
      location,
      minX: -3.2,
      maxX: 3.1,
      minZ: 0.05,
      maxZ: 1.15,
      cellSize: 0.4,
      obstacles: [
        // Potted landing palm (x=-1.75, z=1.55)
        { id: 'landing_pot', minX: -2.05, maxX: -1.45, minZ: 1.2, maxZ: 1.8 },
      ],
    };
  }

  if (location === 'villa_garden' || archetype === 'exterior_villa') {
    return {
      location,
      minX: -5.8,
      maxX: 5.8,
      minZ: 0.15,
      maxZ: 1.4,
      cellSize: DEFAULT_CELL_SIZE,
      obstacles: [
        { id: 'fountain_edge', minX: -0.9, maxX: 0.9, minZ: 1.15, maxZ: 1.9 },
      ],
    };
  }

  // Venue interiors & private NPC homes
  const obstacles: NavObstacle2D[] = [];
  if (venueKind === 'pension_lobby') {
    obstacles.push(
      { id: 'reception_desk', minX: -0.7, maxX: 1.6, minZ: 1.05, maxZ: 1.85 },
      { id: 'waiting_chair', minX: -2.1, maxX: -1.2, minZ: 1.35, maxZ: 2.15 }
    );
  } else if (venueKind === 'pension_room') {
    obstacles.push(
      { id: 'guest_bed', minX: 1.25, maxX: 3.15, minZ: 0.65, maxZ: 1.85 },
      { id: 'night_stand', minX: 0.35, maxX: 0.95, minZ: 1.35, maxZ: 1.95 }
    );
  } else if (venueKind === 'npc_home') {
    obstacles.push(
      { id: 'tea_table', minX: -0.1, maxX: 0.9, minZ: 0.65, maxZ: 1.3 },
      { id: 'divan', minX: -0.65, maxX: 1.45, minZ: 1.4, maxZ: 2.3 }
    );
  } else if (
    venueKind === 'office_archives' ||
    venueKind === 'office_accounts' ||
    venueKind === 'office_press'
  ) {
    obstacles.push({
      id: 'office_desk',
      minX: 0.0,
      maxX: 2.2,
      minZ: 0.3,
      maxZ: 1.2,
    });
  } else if (venueKind === 'tailor' || venueKind === 'shopfront') {
    obstacles.push({
      id: 'shop_counter',
      minX: 0.05,
      maxX: 2.15,
      minZ: 0.65,
      maxZ: 1.5,
    });
  } else if (venueKind === 'barber') {
    obstacles.push({
      id: 'barber_chair',
      minX: 0.72,
      maxX: 1.58,
      minZ: 0.72,
      maxZ: 1.5,
    });
  }

  return {
    location,
    minX: -2.6,
    maxX: 2.6,
    minZ: -1.15,
    maxZ: 1.35,
    cellSize: 0.4,
    obstacles,
  };
}

export function isPointInsideObstacle(
  point: Point2D,
  obstacles: readonly NavObstacle2D[],
  padding = OBSTACLE_PADDING
): boolean {
  for (const obs of obstacles) {
    if (
      point.x >= obs.minX - padding &&
      point.x <= obs.maxX + padding &&
      point.z >= obs.minZ - padding &&
      point.z <= obs.maxZ + padding
    ) {
      return true;
    }
  }
  return false;
}

export function clampPointToProfile(
  point: Point2D,
  profile: SceneNavProfile
): Point2D {
  return {
    x: Math.max(profile.minX, Math.min(profile.maxX, point.x)),
    z: Math.max(profile.minZ, Math.min(profile.maxZ, point.z)),
  };
}

/**
 * Checks whether a straight line segment between `a` and `b` is unobstructed by obstacles.
 */
export function hasClearLineOfSight2D(
  a: Point2D,
  b: Point2D,
  obstacles: readonly NavObstacle2D[],
  padding = OBSTACLE_PADDING
): boolean {
  if (obstacles.length === 0) return true;
  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  const steps = Math.max(2, Math.ceil(dist / 0.14));
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const probe: Point2D = {
      x: a.x + (b.x - a.x) * t,
      z: a.z + (b.z - a.z) * t,
    };
    if (isPointInsideObstacle(probe, obstacles, padding)) {
      return false;
    }
  }
  return true;
}

function nudgeToNearestWalkable(
  point: Point2D,
  profile: SceneNavProfile
): Point2D {
  const clamped = clampPointToProfile(point, profile);
  if (!isPointInsideObstacle(clamped, profile.obstacles)) {
    return clamped;
  }
  const offsets = [0.35, -0.35, 0.7, -0.7, 1.05, -1.05];
  for (const dz of offsets) {
    for (const dx of [0, 0.35, -0.35, 0.7, -0.7]) {
      const candidate = clampPointToProfile(
        { x: clamped.x + dx, z: clamped.z + dz },
        profile
      );
      if (!isPointInsideObstacle(candidate, profile.obstacles)) {
        return candidate;
      }
    }
  }
  return clamped;
}

/**
 * Computes a clean, obstacle-free 2D waypoint path using A* on a lightweight local grid
 * with line-of-sight smoothing. Always fast (<0.5ms per call) and deterministic.
 */
export function computeNavPath2D(
  profile: SceneNavProfile,
  rawStart: Point2D,
  rawGoal: Point2D
): Point2D[] {
  const start = nudgeToNearestWalkable(rawStart, profile);
  const goal = nudgeToNearestWalkable(rawGoal, profile);

  if (Math.hypot(goal.x - start.x, goal.z - start.z) <= 0.15) {
    return [goal];
  }

  // Fast path: unobstructed straight line needs no grid search
  if (hasClearLineOfSight2D(start, goal, profile.obstacles)) {
    return [goal];
  }

  const cs = profile.cellSize;
  const cols = Math.max(2, Math.ceil((profile.maxX - profile.minX) / cs) + 1);
  const rows = Math.max(2, Math.ceil((profile.maxZ - profile.minZ) / cs) + 1);

  const toGrid = (p: Point2D): { c: number; r: number } => ({
    c: Math.max(0, Math.min(cols - 1, Math.round((p.x - profile.minX) / cs))),
    r: Math.max(0, Math.min(rows - 1, Math.round((p.z - profile.minZ) / cs))),
  });
  const toWorld = (c: number, r: number): Point2D => ({
    x: Number((profile.minX + c * cs).toFixed(2)),
    z: Number((profile.minZ + r * cs).toFixed(2)),
  });
  const key = (c: number, r: number) => r * cols + c;

  const sCell = toGrid(start);
  const gCell = toGrid(goal);
  const startKey = key(sCell.c, sCell.r);
  const goalKey = key(gCell.c, gCell.r);

  const blocked = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const k = key(c, r);
      if (k === startKey || k === goalKey) continue;
      if (isPointInsideObstacle(toWorld(c, r), profile.obstacles)) {
        blocked[k] = 1;
      }
    }
  }

  const open: number[] = [startKey];
  const cameFrom = new Int32Array(cols * rows).fill(-1);
  const gScore = new Float32Array(cols * rows).fill(Infinity);
  const fScore = new Float32Array(cols * rows).fill(Infinity);
  const closed = new Uint8Array(cols * rows);

  gScore[startKey] = 0;
  fScore[startKey] = Math.hypot(gCell.c - sCell.c, gCell.r - sCell.r);

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [1, -1, 1.414],
    [-1, 1, 1.414],
    [-1, -1, 1.414],
  ] as const;

  let reached = false;
  let iterations = 0;
  const maxIterations = cols * rows * 2;

  while (open.length > 0 && iterations < maxIterations) {
    iterations += 1;
    let bestIdx = 0;
    let bestF = fScore[open[0]];
    for (let i = 1; i < open.length; i += 1) {
      if (fScore[open[i]] < bestF) {
        bestF = fScore[open[i]];
        bestIdx = i;
      }
    }
    const current = open.splice(bestIdx, 1)[0];
    if (current === goalKey) {
      reached = true;
      break;
    }
    closed[current] = 1;
    const cc = current % cols;
    const cr = Math.floor(current / cols);

    for (const [dc, dr, cost] of dirs) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const nk = key(nc, nr);
      if (closed[nk] || blocked[nk]) continue;
      // Prevent diagonal corner cutting around solid obstacles
      if (dc !== 0 && dr !== 0) {
        if (blocked[key(cc + dc, cr)] || blocked[key(cc, cr + dr)]) continue;
      }
      const tentative = gScore[current] + cost;
      if (tentative < gScore[nk]) {
        cameFrom[nk] = current;
        gScore[nk] = tentative;
        fScore[nk] = tentative + Math.hypot(gCell.c - nc, gCell.r - nr);
        if (!open.includes(nk)) {
          open.push(nk);
        }
      }
    }
  }

  if (!reached) {
    // Graceful fallback: steer via safe foreground walkway lane around obstacle
    const safeLaneZ = profile.minZ + 0.25;
    return [
      { x: Number(start.x.toFixed(2)), z: Number(safeLaneZ.toFixed(2)) },
      { x: Number(goal.x.toFixed(2)), z: Number(safeLaneZ.toFixed(2)) },
      goal,
    ];
  }

  const rawPoints: Point2D[] = [];
  let cur = goalKey;
  while (cur !== -1 && cur !== startKey) {
    rawPoints.push(toWorld(cur % cols, Math.floor(cur / cols)));
    cur = cameFrom[cur];
  }
  rawPoints.reverse();
  if (rawPoints.length === 0) return [goal];
  rawPoints[rawPoints.length - 1] = goal;

  // Greedy line-of-sight smoothing to produce natural, non-zig-zagging waypoints
  const smoothed: Point2D[] = [];
  let anchor = start;
  let i = 0;
  while (i < rawPoints.length) {
    let farthest = i;
    for (let j = rawPoints.length - 1; j > i; j -= 1) {
      if (hasClearLineOfSight2D(anchor, rawPoints[j], profile.obstacles)) {
        farthest = j;
        break;
      }
    }
    smoothed.push(rawPoints[farthest]);
    anchor = rawPoints[farthest];
    i = farthest + 1;
  }

  if (Math.hypot(start.x - rawStart.x, start.z - rawStart.z) > 0.05) {
    return [start, ...smoothed];
  }
  return smoothed;
}

export interface StepNavAgentParams {
  current: Point2D;
  waypoints: readonly Point2D[];
  speed: number;
  dt: number;
  profile: SceneNavProfile;
  otherAgents?: readonly Point2D[];
}

export interface StepNavAgentResult {
  nextPosition: Point2D;
  remainingWaypoints: Point2D[];
  moved: boolean;
  arrived: boolean;
  facingX: 1 | -1;
}

/**
 * Smoothly steps an agent along precomputed 2D waypoints with local crowd separation
 * and obstacle clamping (decoupled 1x renderDt — never speeds up with 2x/3x sim clock).
 */
export function stepAlongNavPath(params: StepNavAgentParams): StepNavAgentResult {
  const queue = params.waypoints.map((p) => ({ ...p }));
  if (queue.length === 0) {
    return {
      nextPosition: { ...params.current },
      remainingWaypoints: [],
      moved: false,
      arrived: true,
      facingX: 1,
    };
  }

  // Advance past waypoints already reached
  while (
    queue.length > 1 &&
    Math.hypot(queue[0].x - params.current.x, queue[0].z - params.current.z) <= 0.16
  ) {
    queue.shift();
  }

  const target = queue[0];
  const dx = target.x - params.current.x;
  const dz = target.z - params.current.z;
  const dist = Math.hypot(dx, dz);

  if (dist <= 0.1 && queue.length === 1) {
    return {
      nextPosition: { ...params.current },
      remainingWaypoints: [],
      moved: false,
      arrived: true,
      facingX: Math.abs(dx) > 0.02 ? (dx < 0 ? -1 : 1) : 1,
    };
  }

  const step = Math.min(dist, Math.max(0, params.speed * params.dt));
  let vx = dist > 0.001 ? (dx / dist) * step : 0;
  let vz = dist > 0.001 ? (dz / dist) * step : 0;

  // Gentle crowd separation so NPCs do not stack directly on top of each other
  if (params.otherAgents && params.otherAgents.length > 0) {
    const separationRadius = 0.68;
    let sepX = 0;
    let sepZ = 0;
    for (const other of params.otherAgents) {
      const ox = params.current.x - other.x;
      const oz = params.current.z - other.z;
      const od = Math.hypot(ox, oz);
      if (od > 0.02 && od < separationRadius) {
        const push = ((separationRadius - od) / separationRadius) * 0.35 * params.dt;
        sepX += (ox / od) * push;
        sepZ += (oz / od) * push;
      }
    }
    vx += sepX;
    vz += sepZ;
  }

  const candidate = clampPointToProfile(
    { x: params.current.x + vx, z: params.current.z + vz },
    params.profile
  );

  // Prevent separation push from shoving agent inside a solid obstacle
  const safeNext = isPointInsideObstacle(candidate, params.profile.obstacles, 0.08)
    ? clampPointToProfile(
        {
          x: params.current.x + (dist > 0.001 ? (dx / dist) * step : 0),
          z: params.current.z + (dist > 0.001 ? (dz / dist) * step : 0),
        },
        params.profile
      )
    : candidate;

  const remainingDist = Math.hypot(target.x - safeNext.x, target.z - safeNext.z);
  if (remainingDist <= 0.12) {
    queue.shift();
  }

  return {
    nextPosition: safeNext,
    remainingWaypoints: queue,
    moved: Math.hypot(safeNext.x - params.current.x, safeNext.z - params.current.z) > 0.002,
    arrived: queue.length === 0,
    facingX: Math.abs(dx) > 0.03 ? (dx < 0 ? -1 : 1) : 1,
  };
}
