import { describe, expect, it } from 'vitest';
import {
  ACTOR_WORLD_SCALE_BOUNDS,
  ActorRigSpecSchema,
  applySlotChangeToActorRig,
  buildActorRigFromNpc,
  buildActorRigFromPlayer,
  clampActorWorldHeight,
} from '../../src/sim/actorRig';
import { getAllNamedActors } from '../../src/sim/cast';
import type { ResolvedPlayerVisuals } from '../../src/sim/rules';

describe('T-32 Unified ActorRigSpec (Player + NPCs)', () => {
  it('enforces strict architectural world scale strictly below 2.05m Cairo doorways', () => {
    expect(clampActorWorldHeight(2.6)).toBe(ACTOR_WORLD_SCALE_BOUNDS.maxHeightMeters);
    expect(clampActorWorldHeight(1.1)).toBe(ACTOR_WORLD_SCALE_BOUNDS.minHeightMeters);
    expect(ACTOR_WORLD_SCALE_BOUNDS.maxHeightMeters).toBeLessThan(
      ACTOR_WORLD_SCALE_BOUNDS.doorwayClearanceMeters
    );
  });

  it('builds a valid unified ActorRigSpec for the Player with Rev2D portrait binding and tassel spring', () => {
    const visuals: ResolvedPlayerVisuals = {
      equippedBySlot: {
        body: 'soliman_tailored_suit',
        head: 'film_star_pomade',
        hat: 'tarboosh_classic',
        accessory: 'silver_cane',
      },
      bodyStyle: 'soliman_tailored',
      headStyle: 'film_star',
      hatStyle: 'tarboosh_classic',
      hasSilverCane: true,
      hasMonocle: true,
      visualKey: 'soliman_tailored|film_star|tarboosh_classic|cane|monocle',
    };

    const rig = buildActorRigFromPlayer(visuals);
    expect(ActorRigSpecSchema.safeParse(rig).success).toBe(true);
    expect(rig.subjectKind).toBe('player');
    expect(rig.visualDirection).toBe('cairo_1947_beautified');
    expect(rig.headProportionRatio).toBe(6.0);
    expect(rig.worldHeightMeters).toBeLessThan(
      ACTOR_WORLD_SCALE_BOUNDS.doorwayClearanceMeters
    );
    expect(rig.slots.handPropId).toBe('silver_cane');
    expect(rig.slots.eyewearId).toBe('brass_monocle');
    expect(rig.portraitRig.backend).toBe('rev2d');
    expect(rig.springAnchors.some((a) => a.part === 'tarboosh_tassel')).toBe(true);
  });

  it('maps every named NPC into the exact same ActorRigSpec contract and supports live slot/tint swaps', () => {
    const actors = Object.values(getAllNamedActors());
    expect(actors.length).toBeGreaterThan(0);

    for (const actor of actors) {
      const rig = buildActorRigFromNpc(actor);
      expect(rig.subjectKind).toBe('npc');
      expect(rig.worldHeightMeters).toBeGreaterThanOrEqual(
        ACTOR_WORLD_SCALE_BOUNDS.minHeightMeters
      );
      expect(rig.worldHeightMeters).toBeLessThanOrEqual(
        ACTOR_WORLD_SCALE_BOUNDS.maxHeightMeters
      );
      expect(rig.portraitRig.rev2dRigPath).toBe(`portraits/${actor.id}.r2d.json`);
    }

    const sampleRig = buildActorRigFromNpc(actors[0]);
    const updated = applySlotChangeToActorRig(
      sampleRig,
      'hatId',
      'tarboosh_royal',
      '#1e2b3c'
    );
    expect(updated.slots.hatId).toBe('tarboosh_royal');
    expect(updated.tints.primaryHex).toBe('#1e2b3c');
    expect(updated.springAnchors.some((a) => a.part === 'tarboosh_tassel')).toBe(true);
  });
});
