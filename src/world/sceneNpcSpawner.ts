import { Scene, Vector3 } from '@babylonjs/core';
import { buildActorRigFromNpc } from '../sim/actorRig';
import { getAllNamedActors, type ActorEntity } from '../sim/cast';
import { getActiveContentRegistry } from '../sim/contentRegistry';
import { getNpcPresenceAtTime } from '../sim/schedules';
import type { InteractableId, LocationId, TimeSlot } from '../sim/types';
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
  getNpcRigs: () => Record<string, Character2DRig>;
}

/**
 * Phase 8 (T-32): Data-driven NPC spawner for any 3D scene (`street`, `hara_alley`, `staircase`, etc.).
 * Reads all named actors from ContentRegistry, scales each rig strictly to its
 * `ActorRigSpec.worldHeightMeters` (1.55m–1.85m), and syncs visibility/position per TimeSlot.
 */
export function createSceneNpcSpawner(
  scene: Scene,
  location: LocationId,
  initialSlot: TimeSlot
): SceneNpcSpawner {
  const actors = Object.values(getAllNamedActors());
  const rigs: Record<string, Character2DRig> = {};

  for (const actor of actors) {
    const rigSpec = buildActorRigFromNpc(actor);
    const variant = mapNamedActorToSpriteVariant(actor);
    const rig = createGrounded2DCharacter(scene, actor.id, variant);
    // Apply exact ActorRigSpec architectural world height relative to the 1.72m base plane
    const scaleFactor = rigSpec.worldHeightMeters / 1.72;
    rig.root.scaling = new Vector3(scaleFactor, scaleFactor, 1);
    rig.root.setEnabled(false);
    rigs[actor.id] = rig;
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
      } else {
        rig.root.setEnabled(false);
      }
    }
  }

  sync(initialSlot);

  return {
    sync,
    getNpcRigs: () => rigs,
  };
}
