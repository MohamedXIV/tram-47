import { Scene, Vector3 } from '@babylonjs/core';
import { buildActorRigFromNpc } from '../sim/actorRig';
import { getAllNamedActors, type ActorEntity } from '../sim/cast';
import { getActiveContentRegistry } from '../sim/contentRegistry';
import {
  stepNpcApproachPosition,
  type ProactivePrompt,
} from '../sim/proactiveInitiation';
import { getNpcPresenceAtTime } from '../sim/schedules';
import type {
  InteractableId,
  LocationId,
  NpcId,
  NpcLiveRuntimeState,
  Point2D,
  TimeSlot,
} from '../sim/types';
import {
  type Character2DRig,
  type CharacterSpriteVariant,
  createGrounded2DCharacter,
} from './spriteFactory';

/**
 * Maps any data-driven `ActorEntity` archetype into a grounded 2D sprite variant
 * without hardcoding specific legacy character IDs.
 */
export function mapNamedActorToSpriteVariant(
  actor: ActorEntity
): CharacterSpriteVariant {
  switch (actor.appearance.archetype) {
    case 'lady_modern':
      return actor.appearance.paletteHint.includes('burgundy') ? 'amina' : 'nadia';
    case 'lady_traditional':
      return 'umm_ibrahim';
    case 'baladi':
      return 'bawab';
    case 'effendi':
      return actor.appearance.paletteHint.includes('espresso') ? 'abdo' : 'player';
    case 'worker':
    default:
      return 'abdo';
  }
}

/**
 * Dynamically resolves any registered named NPC mesh prefix in a 3D scene
 * without hardcoding character IDs.
 */
export function resolveSceneNpcInteractableFromMesh(
  meshName: string
): InteractableId | null {
  const registry = getActiveContentRegistry();
  for (const npcId of Object.keys(registry.namedActorsById)) {
    if (meshName === npcId || meshName.startsWith(`${npcId}_`)) {
      return npcId;
    }
  }
  return null;
}

export interface SceneNpcSpawner {
  sync: (slot: TimeSlot, day?: number, minuteOfDay?: number) => void;
  updateAutonomousMovement: (
    renderDt: number,
    npcRuntimeStates: Record<NpcId, NpcLiveRuntimeState>,
    blocked: boolean,
    activeApproachNpcId?: NpcId | null
  ) => void;
  updateApproach: (
    dt: number,
    playerPosition: Point2D,
    pendingPrompt: ProactivePrompt | null,
    onArrived?: (npcId: NpcId, arrivedPosition: Point2D) => void
  ) => void;
  getLiveNpcPosition: (npcId: string) => Point2D | null;
  getNpcRigs: () => Record<string, Character2DRig>;
}

/**
 * Data-driven NPC spawner for any 3D scene (exteriors, staircases, shops, salons, and offices).
 * Reads all named actors from ContentRegistry, syncs presence by (day, minuteOfDay),
 * and moves NPCs organically along their autonomous patrol waypoints at decoupled 1x render speed
 * (so speeding up the simulation clock 2x/3x NEVER causes Benny-Hill fast-walking).
 */
export function createSceneNpcSpawner(
  scene: Scene,
  location: LocationId,
  initialSlot: TimeSlot,
  initialDay?: number,
  initialMinuteOfDay?: number
): SceneNpcSpawner {
  const actors = Object.values(getAllNamedActors());
  const rigs: Record<string, Character2DRig> = {};
  const walkPhases: Record<string, number> = {};
  const wasPresent: Record<string, boolean> = {};

  for (const actor of actors) {
    const rigSpec = buildActorRigFromNpc(actor);
    const variant = mapNamedActorToSpriteVariant(actor);
    const rig = createGrounded2DCharacter(scene, actor.id, variant, rigSpec.tints);
    const scaleFactor = rigSpec.worldHeightMeters / 1.72;
    rig.root.scaling = new Vector3(scaleFactor, scaleFactor, 1);
    rig.root.setEnabled(false);
    rigs[actor.id] = rig;
    walkPhases[actor.id] = 0;
    wasPresent[actor.id] = false;
  }

  function sync(slot: TimeSlot, day?: number, minuteOfDay?: number) {
    for (const [npcId, rig] of Object.entries(rigs)) {
      const placement = getNpcPresenceAtTime(npcId, slot, day, minuteOfDay);
      if (placement && placement.location === location) {
        if (!wasPresent[npcId]) {
          rig.root.position = new Vector3(
            placement.position.x,
            0,
            placement.position.z
          );
          rig.billboard.position.y = 0.86;
          wasPresent[npcId] = true;
        }
        rig.root.setEnabled(true);
      } else {
        rig.root.setEnabled(false);
        wasPresent[npcId] = false;
      }
    }
  }

  function updateAutonomousMovement(
    renderDt: number,
    npcRuntimeStates: Record<NpcId, NpcLiveRuntimeState>,
    blocked: boolean,
    activeApproachNpcId?: NpcId | null
  ) {
    if (blocked) return;
    const walkSpeedMetersPerSec = 1.05; // Calm, cinematic 1947 walking pace, strictly 1x renderDt

    for (const [npcId, rig] of Object.entries(rigs)) {
      if (!rig.root.isEnabled()) continue;
      if (activeApproachNpcId && npcId === activeApproachNpcId) continue;

      const runtime = npcRuntimeStates[npcId];
      if (!runtime || runtime.location !== location) {
        rig.billboard.position.y = 0.86;
        continue;
      }

      const dx = runtime.targetPosition.x - rig.root.position.x;
      const dz = runtime.targetPosition.z - rig.root.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 0.1) {
        const pace =
          runtime.intentPhase === 'departing_to_exit'
            ? walkSpeedMetersPerSec * 1.15
            : walkSpeedMetersPerSec;
        const step = Math.min(dist, pace * renderDt);
        rig.root.position.x += (dx / dist) * step;
        rig.root.position.z += (dz / dist) * step;
        if (Math.abs(dx) > 0.03) {
          rig.billboard.scaling.x = dx < 0 ? -1 : 1;
        }
        walkPhases[npcId] = (walkPhases[npcId] ?? 0) + renderDt * 7.5;
        rig.billboard.position.y =
          0.86 + Math.abs(Math.sin(walkPhases[npcId])) * 0.035;
      } else {
        // Calmly settled at activity station — zero jitter or pacing in place
        rig.billboard.position.y = 0.86;
      }
    }
  }

  function updateApproach(
    dt: number,
    playerPosition: Point2D,
    pendingPrompt: ProactivePrompt | null,
    onArrived?: (npcId: NpcId, arrivedPosition: Point2D) => void
  ) {
    if (
      !pendingPrompt ||
      pendingPrompt.location !== location ||
      pendingPrompt.approachState !== 'approaching'
    ) {
      return;
    }

    const rig = rigs[pendingPrompt.npcId];
    if (!rig || !rig.root.isEnabled()) return;

    const step = stepNpcApproachPosition({
      currentPosition: {
        x: rig.root.position.x,
        z: rig.root.position.z,
      },
      targetPosition: playerPosition,
      interactionRadius: pendingPrompt.interactionRadius,
      dt,
    });

    rig.root.position.x = step.nextPosition.x;
    rig.root.position.z = step.nextPosition.z;
    rig.billboard.scaling.x = step.facingX < 0 ? -1 : 1;

    if (step.moved && !step.arrived) {
      walkPhases[pendingPrompt.npcId] =
        (walkPhases[pendingPrompt.npcId] ?? 0) + dt * 10;
      rig.billboard.position.y =
        0.86 + Math.abs(Math.sin(walkPhases[pendingPrompt.npcId])) * 0.05;
    } else {
      rig.billboard.position.y = 0.86;
    }

    if (step.arrived) {
      onArrived?.(pendingPrompt.npcId, step.nextPosition);
    }
  }

  function getLiveNpcPosition(npcId: string): Point2D | null {
    const rig = rigs[npcId];
    if (!rig || !rig.root.isEnabled()) return null;
    return {
      x: rig.root.position.x,
      z: rig.root.position.z,
    };
  }

  sync(initialSlot, initialDay, initialMinuteOfDay);

  return {
    sync,
    updateAutonomousMovement,
    updateApproach,
    getLiveNpcPosition,
    getNpcRigs: () => rigs,
  };
}
