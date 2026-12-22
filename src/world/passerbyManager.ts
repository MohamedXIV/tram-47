import { Scene, Vector3 } from '@babylonjs/core';
import {
  type ActorEntity,
  generateBackgroundNpcsForLocation,
} from '../sim/cast';
import type { LocationId, Point2D, TimeSlot } from '../sim/types';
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

interface SpawnedPasserby {
  actor: ActorEntity;
  rig: Character2DRig;
  homeX: number;
  patrolMinX: number;
  patrolMaxX: number;
  direction: 1 | -1;
  speed: number;
  pauseTimer: number;
  walkPhase: number;
}

export interface PasserbyManager {
  sync: (day: number, timeSlot: TimeSlot) => void;
  update: (dt: number, paused: boolean) => void;
  getActors: () => ActorEntity[];
  getActorPosition: (actorId: string) => Point2D | null;
  findNearest: (playerPos: Point2D) => ActorEntity | null;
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
 * Spawns deterministic passersby for (day, timeSlot, location), animates gentle
 * sidewalk strolling, and exposes click & proximity hooks for street wayfinding.
 */
export function createPasserbyManager(
  scene: Scene,
  location: LocationId,
  bounds: PasserbyPatrolBounds,
  initialDay: number,
  initialTimeSlot: TimeSlot
): PasserbyManager {
  let activeDay = -1;
  let activeSlot: TimeSlot | null = null;
  let spawned: SpawnedPasserby[] = [];

  function clearSpawned() {
    for (const item of spawned) {
      item.rig.billboard.dispose();
      item.rig.shadow.dispose();
      item.rig.root.dispose();
    }
    spawned = [];
  }

  function sync(day: number, timeSlot: TimeSlot) {
    if (day === activeDay && timeSlot === activeSlot) return;
    activeDay = day;
    activeSlot = timeSlot;
    clearSpawned();

    const actors = generateBackgroundNpcsForLocation(day, timeSlot, location);
    if (actors.length === 0) return;

    const span = Math.max(2.0, bounds.maxX - bounds.minX);
    const step = span / (actors.length + 1);

    spawned = actors.map((actor, index) => {
      const seed = actor.components.recyclable?.seed ?? index + 1;
      const homeX = bounds.minX + step * (index + 1);
      const halfPatrol = Math.min(2.6, Math.max(1.1, step * 0.45));
      const patrolMinX = Math.max(bounds.minX, homeX - halfPatrol);
      const patrolMaxX = Math.min(bounds.maxX, homeX + halfPatrol);

      const rig = createGrounded2DCharacter(
        scene,
        `${PASSERBY_MESH_PREFIX}${actor.id}`,
        mapArchetypeToSpriteVariant(actor.appearance.archetype)
      );

      // Subtle depth & scale offset so passersby feel organically layered along the sidewalk
      const zOffset = (index % 2 === 0 ? 0.14 : -0.1) + ((seed % 5) - 2) * 0.03;
      rig.root.position = new Vector3(homeX, 0, bounds.z + zOffset);
      rig.root.scaling = new Vector3(0.94, 0.94, 0.94);

      const direction: 1 | -1 = seed % 2 === 0 ? 1 : -1;
      rig.billboard.scaling.x = direction;

      return {
        actor,
        rig,
        homeX,
        patrolMinX,
        patrolMaxX,
        direction,
        speed: 0.55 + (seed % 4) * 0.12,
        pauseTimer: (seed % 3) * 0.7,
        walkPhase: (seed % 7) * 0.5,
      };
    });
  }

  function update(dt: number, paused: boolean) {
    if (paused) return;
    for (const item of spawned) {
      if (item.pauseTimer > 0) {
        item.pauseTimer -= dt;
        item.rig.billboard.position.y = 0.86;
        continue;
      }

      const nextX = item.rig.root.position.x + item.direction * item.speed * dt;
      if (nextX >= item.patrolMaxX) {
        item.rig.root.position.x = item.patrolMaxX;
        item.direction = -1;
        item.pauseTimer = 1.4;
      } else if (nextX <= item.patrolMinX) {
        item.rig.root.position.x = item.patrolMinX;
        item.direction = 1;
        item.pauseTimer = 1.4;
      } else {
        item.rig.root.position.x = nextX;
      }

      item.rig.billboard.scaling.x = item.direction;
      item.walkPhase += dt * 7.5;
      item.rig.billboard.position.y = 0.86 + Math.abs(Math.sin(item.walkPhase)) * 0.035;
    }
  }

  function getActors(): ActorEntity[] {
    return spawned.map((item) => item.actor);
  }

  function getActorPosition(actorId: string): Point2D | null {
    const found = spawned.find((item) => item.actor.id === actorId);
    if (!found) return null;
    return {
      x: found.rig.root.position.x,
      z: found.rig.root.position.z,
    };
  }

  function isWithinRange(playerPos: Point2D, actorId: string): boolean {
    const pos = getActorPosition(actorId);
    if (!pos) return false;
    return Math.hypot(playerPos.x - pos.x, playerPos.z - pos.z) <= PASSERBY_INTERACTION_RADIUS;
  }

  function findNearest(playerPos: Point2D): ActorEntity | null {
    let best: SpawnedPasserby | null = null;
    let bestDist = PASSERBY_INTERACTION_RADIUS;

    for (const item of spawned) {
      const dist = Math.hypot(
        playerPos.x - item.rig.root.position.x,
        playerPos.z - item.rig.root.position.z
      );
      if (dist <= bestDist) {
        bestDist = dist;
        best = item;
      }
    }

    return best ? best.actor : null;
  }

  sync(initialDay, initialTimeSlot);

  return {
    sync,
    update,
    getActors,
    getActorPosition,
    findNearest,
    isWithinRange,
    dispose: clearSpawned,
  };
}
