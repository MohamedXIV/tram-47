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
  sync: (slot: TimeSlot) => void;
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
 * Phase 8 (T-32 & T-34): Data-driven NPC spawner for any 3D scene (`street`, `hara_alley`, `staircase`, etc.).
 * Reads all named actors from ContentRegistry, scales each rig strictly to its
 * `ActorRigSpec.worldHeightMeters` (1.55m–1.85m), syncs visibility/position per TimeSlot,
 * and animates proactive NPCs physically walking over into proximity before dialogue begins.
 */
export function createSceneNpcSpawner(
  scene: Scene,
  location: LocationId,
  initialSlot: TimeSlot
): SceneNpcSpawner {
  const actors = Object.values(getAllNamedActors());
  const rigs: Record<string, Character2DRig> = {};
  const walkPhases: Record<string, number> = {};

  for (const actor of actors) {
    const rigSpec = buildActorRigFromNpc(actor);
    const variant = mapNamedActorToSpriteVariant(actor);
    const rig = createGrounded2DCharacter(scene, actor.id, variant);
    // Apply exact ActorRigSpec architectural world height relative to the 1.72m base plane
    const scaleFactor = rigSpec.worldHeightMeters / 1.72;
    rig.root.scaling = new Vector3(scaleFactor, scaleFactor, 1);
    rig.root.setEnabled(false);
    rigs[actor.id] = rig;
    walkPhases[actor.id] = 0;
  }

  function sync(slot: TimeSlot) {
    for (const [npcId, rig] of Object.entries(rigs)) {
      const placement = getNpcPresenceAtTime(npcId, slot);
      if (placement && placement.location === location) {
        rig.root.setEnabled(true);
        rig.root.position = new Vector3(
          placement.position.x,
          0,
          placement.position.z
        );
        rig.billboard.position.y = 0.86;
      } else {
        rig.root.setEnabled(false);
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

  sync(initialSlot);

  return {
    sync,
    updateApproach,
    getLiveNpcPosition,
    getNpcRigs: () => rigs,
  };
}
