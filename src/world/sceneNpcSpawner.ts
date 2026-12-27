import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import { buildActorRigFromNpc } from '../sim/actorRig';
import { getAllNamedActors, type ActorEntity } from '../sim/cast';
import { getActiveContentRegistry } from '../sim/contentRegistry';
import {
  computeNavPath2D,
  getSceneNavigationProfile,
  stepAlongNavPath,
} from '../sim/navigation2d';
import { type ProactivePrompt } from '../sim/proactiveInitiation';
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
    simPaused: boolean,
    activeApproachNpcId?: NpcId | null,
    conversingNpcId?: string | null,
    playerPosition?: Point2D
  ) => void;
  updateApproach: (
    dt: number,
    playerPosition: Point2D,
    pendingPrompt: ProactivePrompt | null,
    onArrived?: (npcId: NpcId, arrivedPosition: Point2D) => void
  ) => void;
  getLiveNpcPosition: (npcId: string) => Point2D | null;
  getAllLiveNpcPositions: () => Record<string, Point2D>;
  getNpcRigs: () => Record<string, Character2DRig>;
}

/**
 * Creates a tasteful, diegetic 1947 vintage brass/cream emblem above an NPC
 * (used strictly when two NPCs are socializing together or when an NPC beckons the player).
 */
function createDiegeticSpeechEmblem(
  scene: Scene,
  npcId: string
): {
  mesh: Mesh;
  setMode: (mode: 'none' | 'socializing' | 'approaching') => void;
} {
  const tex = new DynamicTexture(
    `${npcId}_emblem_tex`,
    { width: 96, height: 64 },
    scene,
    true
  );
  tex.hasAlpha = true;

  const mat = new StandardMaterial(`${npcId}_emblem_mat`, scene);
  mat.diffuseTexture = tex;
  mat.emissiveColor = new Color3(0.95, 0.9, 0.78);
  mat.backFaceCulling = false;
  mat.disableLighting = true;
  mat.useAlphaFromDiffuseTexture = true;

  const mesh = MeshBuilder.CreatePlane(
    `${npcId}_diegetic_emblem`,
    { width: 0.42, height: 0.28 },
    scene
  );
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.position = new Vector3(0, 1.98, 0.04);
  mesh.setEnabled(false);

  let currentMode: 'none' | 'socializing' | 'approaching' = 'none';

  const draw = (mode: 'socializing' | 'approaching') => {
    const ctx = tex.getContext();
    ctx.clearRect(0, 0, 96, 64);

    const drawRoundedBox = (
      x: number,
      y: number,
      w: number,
      h: number,
      r: number
    ) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    };

    // Vintage cream oval speech medallion with brass border
    ctx.fillStyle =
      mode === 'approaching' ? 'rgba(246, 232, 198, 0.95)' : 'rgba(240, 234, 220, 0.88)';
    ctx.strokeStyle =
      mode === 'approaching' ? '#a67428' : '#6c6252';
    ctx.lineWidth = 3;

    drawRoundedBox(10, 8, 76, 42, 14);
    ctx.fill();
    ctx.stroke();

    // Small vintage tail
    ctx.beginPath();
    ctx.moveTo(42, 50);
    ctx.lineTo(48, 60);
    ctx.lineTo(54, 50);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner glyph: three quiet ink dots for socializing, warm exclamation/wave bar for beckoning
    ctx.fillStyle = mode === 'approaching' ? '#6d4111' : '#3d372f';
    if (mode === 'socializing') {
      ctx.beginPath();
      ctx.arc(32, 29, 4.2, 0, Math.PI * 2);
      ctx.arc(48, 29, 4.2, 0, Math.PI * 2);
      ctx.arc(64, 29, 4.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      drawRoundedBox(44, 17, 8, 16, 3);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(48, 39, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
    tex.update();
  };

  return {
    mesh,
    setMode(mode) {
      if (mode === currentMode) return;
      currentMode = mode;
      if (mode === 'none') {
        mesh.setEnabled(false);
      } else {
        draw(mode);
        mesh.setEnabled(true);
      }
    },
  };
}

/**
 * Data-driven NPC spawner for any 3D scene (exteriors, staircases, shops, salons, and offices).
 * Uses real 2D A* waypoint pathfinding + obstacle avoidance + local crowd separation steering
 * at decoupled 1x render speed (so 2x/3x clock speed NEVER causes Benny-Hill fast-walking).
 */
export function createSceneNpcSpawner(
  scene: Scene,
  location: LocationId,
  initialSlot: TimeSlot,
  initialDay?: number,
  initialMinuteOfDay?: number
): SceneNpcSpawner {
  const navProfile = getSceneNavigationProfile(location);
  const actors = Object.values(getAllNamedActors());
  const rigs: Record<string, Character2DRig> = {};
  const emblems: Record<
    string,
    { mesh: Mesh; setMode: (mode: 'none' | 'socializing' | 'approaching') => void }
  > = {};
  const walkPhases: Record<string, number> = {};
  const wasPresent: Record<string, boolean> = {};
  const activeApproachPaths: Record<string, Point2D[]> = {};
  const lastApproachGoal: Record<string, Point2D> = {};
  let emblemPulseTime = 0;

  for (const actor of actors) {
    const rigSpec = buildActorRigFromNpc(actor);
    const variant = mapNamedActorToSpriteVariant(actor);
    const rig = createGrounded2DCharacter(scene, actor.id, variant, rigSpec.tints);
    const scaleFactor = rigSpec.worldHeightMeters / 1.72;
    rig.root.scaling = new Vector3(scaleFactor, scaleFactor, 1);
    rig.root.setEnabled(false);

    const emblem = createDiegeticSpeechEmblem(scene, actor.id);
    emblem.mesh.parent = rig.root;
    emblems[actor.id] = emblem;

    rigs[actor.id] = rig;
    walkPhases[actor.id] = 0;
    wasPresent[actor.id] = false;
  }

  function collectOtherPositions(excludeNpcId: string): Point2D[] {
    const pts: Point2D[] = [];
    for (const [otherId, otherRig] of Object.entries(rigs)) {
      if (otherId === excludeNpcId || !otherRig.root.isEnabled()) continue;
      pts.push({ x: otherRig.root.position.x, z: otherRig.root.position.z });
    }
    return pts;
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
        emblems[npcId]?.setMode('none');
        wasPresent[npcId] = false;
      }
    }
  }

  function updateAutonomousMovement(
    renderDt: number,
    npcRuntimeStates: Record<NpcId, NpcLiveRuntimeState>,
    simPaused: boolean,
    activeApproachNpcId?: NpcId | null,
    conversingNpcId?: string | null,
    playerPosition?: Point2D
  ) {
    emblemPulseTime += renderDt;
    if (simPaused) return;
    const walkSpeedMetersPerSec = 1.05; // Calm, cinematic 1947 walking pace, strictly 1x renderDt

    for (const [npcId, rig] of Object.entries(rigs)) {
      if (!rig.root.isEnabled()) continue;

      const emblem = emblems[npcId];

      // Freeze ONLY the specific NPC currently conversing with the player;
      // every other Cairo resident continues walking, socializing, and departing!
      if (conversingNpcId && npcId === conversingNpcId) {
        rig.billboard.position.y = 0.86;
        if (playerPosition) {
          const dx = playerPosition.x - rig.root.position.x;
          if (Math.abs(dx) > 0.04) {
            rig.billboard.scaling.x = dx < 0 ? -1 : 1;
          }
        }
        emblem?.setMode('none');
        continue;
      }

      if (activeApproachNpcId && npcId === activeApproachNpcId) {
        emblem?.setMode('approaching');
        if (emblem) {
          emblem.mesh.position.y = 1.98 + Math.sin(emblemPulseTime * 5.0) * 0.04;
        }
        continue;
      }

      const runtime = npcRuntimeStates[npcId];
      if (!runtime || runtime.location !== location) {
        rig.billboard.position.y = 0.86;
        emblem?.setMode('none');
        continue;
      }

      const currentPos: Point2D = {
        x: rig.root.position.x,
        z: rig.root.position.z,
      };
      const waypoints =
        runtime.pathWaypoints && runtime.pathWaypoints.length > 0
          ? runtime.pathWaypoints
          : computeNavPath2D(navProfile, currentPos, runtime.targetPosition);

      const pace =
        runtime.intentPhase === 'departing_to_exit'
          ? walkSpeedMetersPerSec * 1.18
          : walkSpeedMetersPerSec;

      const stepped = stepAlongNavPath({
        profile: navProfile,
        current: currentPos,
        waypoints,
        speed: pace,
        dt: renderDt,
        otherAgents: collectOtherPositions(npcId),
      });

      rig.root.position.x = stepped.nextPosition.x;
      rig.root.position.z = stepped.nextPosition.z;

      if (stepped.moved) {
        rig.billboard.scaling.x = stepped.facingX;
        walkPhases[npcId] = (walkPhases[npcId] ?? 0) + renderDt * 7.5;
        rig.billboard.position.y =
          0.86 + Math.abs(Math.sin(walkPhases[npcId])) * 0.035;
      } else {
        rig.billboard.position.y = 0.86;
        if (runtime.facingX) {
          rig.billboard.scaling.x = runtime.facingX;
        }
      }

      if (runtime.intentPhase === 'socializing' && !stepped.moved) {
        emblem?.setMode('socializing');
        if (emblem) {
          emblem.mesh.position.y = 1.96 + Math.sin(emblemPulseTime * 3.2) * 0.025;
        }
      } else {
        emblem?.setMode('none');
      }
    }
  }

  function updateApproach(
    dt: number,
    playerPosition: Point2D,
    pendingPrompt: ProactivePrompt | null,
    onArrived?: (npcId: NpcId, arrivedPosition: Point2D) => void
  ) {
    if (!pendingPrompt || pendingPrompt.location !== location) {
      return;
    }

    const rig = rigs[pendingPrompt.npcId];
    if (!rig || !rig.root.isEnabled()) return;

    const emblem = emblems[pendingPrompt.npcId];
    emblem?.setMode('approaching');
    if (emblem) {
      emblem.mesh.position.y = 1.98 + Math.sin(emblemPulseTime * 5.0) * 0.04;
    }

    if (pendingPrompt.approachState !== 'approaching') {
      const dx = playerPosition.x - rig.root.position.x;
      if (Math.abs(dx) > 0.04) {
        rig.billboard.scaling.x = dx < 0 ? -1 : 1;
      }
      rig.billboard.position.y = 0.86;
      return;
    }

    const currentPos: Point2D = {
      x: rig.root.position.x,
      z: rig.root.position.z,
    };
    const prevGoal = lastApproachGoal[pendingPrompt.npcId];
    const playerMovedFar =
      !prevGoal ||
      Math.hypot(playerPosition.x - prevGoal.x, playerPosition.z - prevGoal.z) >
        0.55;

    if (!activeApproachPaths[pendingPrompt.npcId] || playerMovedFar) {
      activeApproachPaths[pendingPrompt.npcId] = computeNavPath2D(
        navProfile,
        currentPos,
        playerPosition
      );
      lastApproachGoal[pendingPrompt.npcId] = { ...playerPosition };
    }

    const stopRadius = Math.max(0.55, pendingPrompt.interactionRadius * 0.72);
    const distToPlayer = Math.hypot(
      playerPosition.x - currentPos.x,
      playerPosition.z - currentPos.z
    );

    if (distToPlayer <= stopRadius) {
      rig.billboard.position.y = 0.86;
      const dx = playerPosition.x - currentPos.x;
      if (Math.abs(dx) > 0.04) {
        rig.billboard.scaling.x = dx < 0 ? -1 : 1;
      }
      delete activeApproachPaths[pendingPrompt.npcId];
      onArrived?.(pendingPrompt.npcId, currentPos);
      return;
    }

    const stepped = stepAlongNavPath({
      profile: navProfile,
      current: currentPos,
      waypoints: activeApproachPaths[pendingPrompt.npcId],
      speed: 1.55,
      dt,
      otherAgents: collectOtherPositions(pendingPrompt.npcId),
    });

    activeApproachPaths[pendingPrompt.npcId] = stepped.remainingWaypoints;
    rig.root.position.x = stepped.nextPosition.x;
    rig.root.position.z = stepped.nextPosition.z;
    rig.billboard.scaling.x = stepped.facingX;

    const nextDist = Math.hypot(
      playerPosition.x - stepped.nextPosition.x,
      playerPosition.z - stepped.nextPosition.z
    );
    const arrived =
      stepped.arrived || nextDist <= pendingPrompt.interactionRadius;

    if (stepped.moved && !arrived) {
      walkPhases[pendingPrompt.npcId] =
        (walkPhases[pendingPrompt.npcId] ?? 0) + dt * 9.5;
      rig.billboard.position.y =
        0.86 + Math.abs(Math.sin(walkPhases[pendingPrompt.npcId])) * 0.045;
    } else {
      rig.billboard.position.y = 0.86;
    }

    if (arrived) {
      delete activeApproachPaths[pendingPrompt.npcId];
      onArrived?.(pendingPrompt.npcId, stepped.nextPosition);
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

  function getAllLiveNpcPositions(): Record<string, Point2D> {
    const out: Record<string, Point2D> = {};
    for (const [npcId, rig] of Object.entries(rigs)) {
      if (!rig.root.isEnabled()) continue;
      out[npcId] = {
        x: rig.root.position.x,
        z: rig.root.position.z,
      };
    }
    return out;
  }

  sync(initialSlot, initialDay, initialMinuteOfDay);

  return {
    sync,
    updateAutonomousMovement,
    updateApproach,
    getLiveNpcPosition,
    getAllLiveNpcPositions,
    getNpcRigs: () => rigs,
  };
}
