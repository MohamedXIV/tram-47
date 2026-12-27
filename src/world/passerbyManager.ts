import { Scene, Vector3 } from '@babylonjs/core';
import {
  type ActorEntity,
  generateBackgroundNpcsForLocation,
} from '../sim/cast';
import type { BilingualText, LocationId, Point2D, TimeSlot } from '../sim/types';
import {
  type Character2DRig,
  type CharacterSpriteVariant,
  createGrounded2DCharacter,
} from './spriteFactory';

export const PASSERBY_MESH_PREFIX = 'passerby::';
const PASSERBY_INTERACTION_RADIUS = 2.05;

export interface PasserbyPatrolBounds {
  minX: number;
  maxX: number;
  z: number;
}

export interface ScenePortal {
  id: string;
  x: number;
  z?: number;
  kind: 'edge' | 'door' | 'transit';
}

export type PasserbyJourneyPhase =
  | 'walking_to_stopover'
  | 'at_stopover'
  | 'walking_to_exit'
  | 'entering_portal'
  | 'exited';

export interface PasserbyJourney {
  x: number;
  direction: 1 | -1;
  speed: number;
  entryPortalId: string;
  exitPortalId: string;
  exitPortalKind: ScenePortal['kind'];
  stopoverX: number | null;
  stopoverDuration: number;
  exitX: number;
  phase: PasserbyJourneyPhase;
  pauseTimer: number;
  respawnDelay: number;
  tripCount: number;
  purpose: BilingualText;
}

const PASSERBY_PURPOSES_BY_KIND: Record<
  ScenePortal['kind'],
  readonly BilingualText[]
> = {
  edge: [
    { ar: 'يقضي مشواراً في وسط البلد', en: 'Running an errand downtown' },
    { ar: 'عائد من السوق يحمل أغراضه', en: 'Returning from the market with parcels' },
    { ar: 'متجه إلى عمله في الحي المجاور', en: 'Walking toward work in the next quarter' },
  ],
  door: [
    { ar: 'يدخل لقضاء مصلحة في المحل', en: 'Stepping inside to tend to an errand' },
    { ar: 'عائد إلى داره بعد مشوار اليوم', en: 'Heading back inside after a day out' },
    { ar: 'يتفقد طلباً عند التاجر بالداخل', en: 'Checking on an order inside the shop' },
  ],
  transit: [
    { ar: 'في طريقه ليلحق بمحطة الترام', en: 'Heading to catch the tram' },
    { ar: 'متجه إلى المحطة للانتقال إلى حي آخر', en: 'Walking to the transit stop for another quarter' },
  ],
};

function buildDefaultEdgePortals(bounds: PasserbyPatrolBounds): ScenePortal[] {
  return [
    { id: 'edge_west', x: Number((bounds.minX - 0.55).toFixed(2)), kind: 'edge' },
    { id: 'edge_east', x: Number((bounds.maxX + 0.55).toFixed(2)), kind: 'edge' },
  ];
}

function clampToSceneRange(value: number, bounds: PasserbyPatrolBounds): number {
  return Math.max(bounds.minX - 0.65, Math.min(bounds.maxX + 0.65, value));
}

/**
 * Creates a one-way, portal-driven purposeful street journey for a passerby.
 * Passersby NEVER bounce back and forth (zero ping-pong):
 * they emerge from a real scene portal (alley edge, shop/house doorway, or transit stop),
 * walk in ONE consistent direction toward a DIFFERENT real destination portal,
 * optionally pause briefly at a threshold/window, enter/exit that destination, and leave the scene.
 */
export function createPasserbyJourney(params: {
  bounds: PasserbyPatrolBounds;
  seed: number;
  tripIndex: number;
  staggeredStart?: boolean;
  portals?: readonly ScenePortal[];
}): PasserbyJourney {
  const { bounds, seed, tripIndex, staggeredStart } = params;
  const activePortals =
    params.portals && params.portals.length >= 2
      ? params.portals
      : buildDefaultEdgePortals(bounds);

  const hash = Math.abs(seed * 37 + tripIndex * 19 + 7);
  const entryPortal = activePortals[hash % activePortals.length];

  // Choose a distinct destination portal at a meaningful walking distance
  const distantCandidates = activePortals.filter(
    (p) => p.id !== entryPortal.id && Math.abs(p.x - entryPortal.x) >= 1.8
  );
  const exitCandidates =
    distantCandidates.length > 0
      ? distantCandidates
      : activePortals.filter((p) => p.id !== entryPortal.id);
  const exitPortal =
    exitCandidates[(Math.floor(hash / 3) + tripIndex) % exitCandidates.length] ??
    activePortals[0];

  const entryX = clampToSceneRange(entryPortal.x, bounds);
  const exitX = clampToSceneRange(exitPortal.x, bounds);
  const direction: 1 | -1 = exitX >= entryX ? 1 : -1;
  const travelSpan = Math.abs(exitX - entryX);

  // On initial scene load, stagger pedestrians partway along their real journey
  let startX = entryX;
  if (staggeredStart && travelSpan > 1.2) {
    const t = 0.16 + ((hash % 48) / 100);
    startX = entryX + (exitX - entryX) * t;
  }

  // ~35% of longer trips briefly pause once along their forward path (shop window / kiosk)
  const hasStopover = hash % 3 === 0 && travelSpan >= 4.2;
  let stopoverX: number | null = null;
  if (hasStopover) {
    const candidateStop = entryX + (exitX - entryX) * (0.42 + ((hash % 24) / 100));
    const aheadOfStart =
      direction === 1 ? candidateStop > startX + 0.85 : candidateStop < startX - 0.85;
    const beforeExit =
      direction === 1 ? candidateStop < exitX - 0.85 : candidateStop > exitX + 0.85;
    if (aheadOfStart && beforeExit) {
      stopoverX = Number(candidateStop.toFixed(2));
    }
  }

  const purposePool = PASSERBY_PURPOSES_BY_KIND[exitPortal.kind];

  return {
    x: Number(startX.toFixed(2)),
    direction,
    speed: 0.76 + (hash % 4) * 0.1,
    entryPortalId: entryPortal.id,
    exitPortalId: exitPortal.id,
    exitPortalKind: exitPortal.kind,
    stopoverX,
    stopoverDuration: 1.8 + (hash % 3) * 0.6,
    exitX: Number(exitX.toFixed(2)),
    phase: stopoverX !== null ? 'walking_to_stopover' : 'walking_to_exit',
    pauseTimer: 0,
    respawnDelay: 3.2 + (hash % 5) * 0.85,
    tripCount: tripIndex,
    purpose: purposePool[hash % purposePool.length],
  };
}

/**
 * Pure step function for a passerby's one-way portal-to-portal journey (unit-testable, zero Babylon dependency).
 */
export function stepPasserbyJourney(
  journey: PasserbyJourney,
  dt: number,
  bounds: PasserbyPatrolBounds,
  seed: number,
  portals?: readonly ScenePortal[]
): {
  journey: PasserbyJourney;
  moving: boolean;
  visible: boolean;
  respawned: boolean;
} {
  const j: PasserbyJourney = { ...journey };

  if (j.phase === 'exited') {
    j.respawnDelay -= dt;
    if (j.respawnDelay <= 0) {
      const fresh = createPasserbyJourney({
        bounds,
        seed,
        tripIndex: j.tripCount + 1,
        staggeredStart: false,
        portals,
      });
      return { journey: fresh, moving: true, visible: true, respawned: true };
    }
    return { journey: j, moving: false, visible: false, respawned: false };
  }

  if (j.phase === 'entering_portal') {
    j.pauseTimer -= dt;
    if (j.pauseTimer <= 0) {
      j.phase = 'exited';
      return { journey: j, moving: false, visible: false, respawned: false };
    }
    return { journey: j, moving: false, visible: true, respawned: false };
  }

  if (j.phase === 'at_stopover') {
    j.pauseTimer -= dt;
    if (j.pauseTimer <= 0) {
      j.phase = 'walking_to_exit';
    }
    return { journey: j, moving: false, visible: true, respawned: false };
  }

  const nextX = j.x + j.direction * j.speed * dt;

  if (j.phase === 'walking_to_stopover' && j.stopoverX !== null) {
    const reachedStop =
      j.direction === 1 ? nextX >= j.stopoverX : nextX <= j.stopoverX;
    if (reachedStop) {
      j.x = j.stopoverX;
      j.phase = 'at_stopover';
      j.pauseTimer = j.stopoverDuration;
      return { journey: j, moving: false, visible: true, respawned: false };
    }
    j.x = nextX;
    return { journey: j, moving: true, visible: true, respawned: false };
  }

  // walking_to_exit: proceed straight to the chosen real portal and leave the scene
  const reachedExit =
    j.direction === 1 ? nextX >= j.exitX : nextX <= j.exitX;
  if (reachedExit) {
    j.x = j.exitX;
    if (j.exitPortalKind === 'door' || j.exitPortalKind === 'transit') {
      j.phase = 'entering_portal';
      j.pauseTimer = 0.65;
      return { journey: j, moving: false, visible: true, respawned: false };
    }
    j.phase = 'exited';
    return { journey: j, moving: false, visible: false, respawned: false };
  }

  j.x = nextX;
  return { journey: j, moving: true, visible: true, respawned: false };
}

interface SpawnedPasserby {
  actor: ActorEntity;
  rig: Character2DRig;
  seed: number;
  slotIndex: number;
  journey: PasserbyJourney;
  walkPhase: number;
}

export interface PasserbyManager {
  sync: (day: number, timeSlot: TimeSlot) => void;
  update: (
    dt: number,
    paused: boolean,
    conversingPasserbyId?: string | null,
    playerPosition?: Point2D
  ) => void;
  getActors: () => ActorEntity[];
  getActorPosition: (actorId: string) => Point2D | null;
  findNearest: (playerPos: Point2D) => ActorEntity | null;
  findNearestWithDistance: (
    playerPos: Point2D
  ) => { actor: ActorEntity; distance: number } | null;
  isWithinRange: (playerPos: Point2D, actorId: string) => boolean;
  dispose: () => void;
}

export function resolvePasserbyIdFromMesh(meshName: string): string | null {
  if (!meshName.startsWith(PASSERBY_MESH_PREFIX)) return null;
  const rest = meshName.slice(PASSERBY_MESH_PREFIX.length);
  const suffixes = ['_sprite', '_shadow', '_pbr_card', '_root'];
  for (const suffix of suffixes) {
    if (rest.endsWith(suffix)) {
      return rest.slice(0, -suffix.length);
    }
  }
  return rest || null;
}

function mapArchetypeToSpriteVariant(
  archetype: ActorEntity['appearance']['archetype']
): CharacterSpriteVariant {
  switch (archetype) {
    case 'effendi':
      return 'player';
    case 'baladi':
      return 'bawab';
    case 'lady_modern':
      return 'nadia';
    case 'lady_traditional':
      return 'umm_ibrahim';
    case 'worker':
    default:
      return 'abdo';
  }
}

/**
 * Composable 3D exterior crowd manager for Tier-3 Generated Background NPCs (D-14).
 * Every pedestrian walks purposefully in ONE direction from a real entry portal to a
 * different real exit portal (alley/avenue edge, shop/home door, or tram/bus stop)
 * and leaves the scene cleanly—upon respawn, a fresh distinct Cairo pedestrian is created.
 */
export function createPasserbyManager(
  scene: Scene,
  location: LocationId,
  bounds: PasserbyPatrolBounds,
  initialDay: number,
  initialTimeSlot: TimeSlot,
  portals?: readonly ScenePortal[]
): PasserbyManager {
  let activeDay = -1;
  let activeSlot: TimeSlot | null = null;
  let spawned: SpawnedPasserby[] = [];
  let spawnCounter = 1;

  function disposeRig(rig: Character2DRig) {
    rig.billboard.dispose();
    rig.shadow.dispose();
    rig.root.dispose();
  }

  function clearSpawned() {
    for (const item of spawned) {
      disposeRig(item.rig);
    }
    spawned = [];
  }

  function createFreshRigForActor(
    actor: ActorEntity,
    journey: PasserbyJourney,
    slotIndex: number,
    seed: number
  ): Character2DRig {
    const rig = createGrounded2DCharacter(
      scene,
      `${PASSERBY_MESH_PREFIX}${actor.id}`,
      mapArchetypeToSpriteVariant(actor.appearance.archetype)
    );
    const zOffset = (slotIndex % 2 === 0 ? 0.14 : -0.1) + ((seed % 5) - 2) * 0.03;
    rig.root.position = new Vector3(journey.x, 0, bounds.z + zOffset);
    rig.root.scaling = new Vector3(0.94, 0.94, 0.94);
    rig.billboard.scaling.x = journey.direction;
    return rig;
  }

  function mintFreshActor(day: number, timeSlot: TimeSlot, slotIndex: number): ActorEntity | null {
    const freshSeedDay = day + spawnCounter * 17;
    const candidates = generateBackgroundNpcsForLocation(
      freshSeedDay,
      timeSlot,
      location
    );
    if (candidates.length === 0) return null;
    const picked = candidates[(slotIndex + spawnCounter) % candidates.length];
    spawnCounter += 1;
    return picked;
  }

  function sync(day: number, timeSlot: TimeSlot) {
    if (day === activeDay && timeSlot === activeSlot) return;
    activeDay = day;
    activeSlot = timeSlot;
    clearSpawned();

    const actors = generateBackgroundNpcsForLocation(day, timeSlot, location);
    if (actors.length === 0) return;

    spawned = actors.map((actor, index) => {
      const seed = (actor.components.recyclable?.seed ?? index + 1) + index * 13;
      const journey = createPasserbyJourney({
        bounds,
        seed,
        tripIndex: 0,
        staggeredStart: true,
        portals,
      });

      const rig = createFreshRigForActor(actor, journey, index, seed);

      return {
        actor,
        rig,
        seed,
        slotIndex: index,
        journey,
        walkPhase: (seed % 7) * 0.5,
      };
    });
  }

  function update(
    dt: number,
    paused: boolean,
    conversingPasserbyId?: string | null,
    playerPosition?: Point2D
  ) {
    if (paused) return;
    for (const item of spawned) {
      if (conversingPasserbyId && item.actor.id === conversingPasserbyId) {
        item.rig.billboard.position.y = 0.86;
        if (playerPosition) {
          const dx = playerPosition.x - item.rig.root.position.x;
          if (Math.abs(dx) > 0.04) {
            item.rig.billboard.scaling.x = dx < 0 ? -1 : 1;
          }
        }
        continue;
      }

      const stepped = stepPasserbyJourney(
        item.journey,
        dt,
        bounds,
        item.seed,
        portals
      );
      item.journey = stepped.journey;

      if (stepped.respawned && activeSlot) {
        const freshActor = mintFreshActor(activeDay, activeSlot, item.slotIndex);
        if (freshActor) {
          disposeRig(item.rig);
          item.actor = freshActor;
          item.seed =
            (freshActor.components.recyclable?.seed ?? item.seed + 11) +
            spawnCounter * 7;
          item.rig = createFreshRigForActor(
            freshActor,
            item.journey,
            item.slotIndex,
            item.seed
          );
        }
      }

      if (!stepped.visible) {
        item.rig.root.setEnabled(false);
        continue;
      }

      if (!item.rig.root.isEnabled()) {
        item.rig.root.setEnabled(true);
      }

      item.rig.root.position.x = item.journey.x;
      item.rig.billboard.scaling.x = item.journey.direction;

      if (stepped.moving) {
        item.walkPhase += dt * 7.5;
        item.rig.billboard.position.y =
          0.86 + Math.abs(Math.sin(item.walkPhase)) * 0.035;
      } else {
        item.rig.billboard.position.y = 0.86;
      }
    }
  }

  function getActors(): ActorEntity[] {
    return spawned
      .filter((item) => item.rig.root.isEnabled())
      .map((item) => item.actor);
  }

  function getActorPosition(actorId: string): Point2D | null {
    const found = spawned.find(
      (item) => item.actor.id === actorId && item.rig.root.isEnabled()
    );
    if (!found) return null;
    return {
      x: found.rig.root.position.x,
      z: found.rig.root.position.z,
    };
  }

  function isWithinRange(playerPos: Point2D, actorId: string): boolean {
    const pos = getActorPosition(actorId);
    if (!pos) return false;
    return (
      Math.hypot(playerPos.x - pos.x, playerPos.z - pos.z) <=
      PASSERBY_INTERACTION_RADIUS
    );
  }

  function findNearestWithDistance(
    playerPos: Point2D
  ): { actor: ActorEntity; distance: number } | null {
    let best: SpawnedPasserby | null = null;
    let bestDist = PASSERBY_INTERACTION_RADIUS;

    for (const item of spawned) {
      if (!item.rig.root.isEnabled()) continue;
      const dist = Math.hypot(
        playerPos.x - item.rig.root.position.x,
        playerPos.z - item.rig.root.position.z
      );
      if (dist <= bestDist) {
        bestDist = dist;
        best = item;
      }
    }

    return best ? { actor: best.actor, distance: bestDist } : null;
  }

  function findNearest(playerPos: Point2D): ActorEntity | null {
    return findNearestWithDistance(playerPos)?.actor ?? null;
  }

  sync(initialDay, initialTimeSlot);

  return {
    sync,
    update,
    getActors,
    getActorPosition,
    findNearest,
    findNearestWithDistance,
    isWithinRange,
    dispose: clearSpawned,
  };
}
