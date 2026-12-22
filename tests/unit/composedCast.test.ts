import { describe, expect, it } from 'vitest';
import {
  generateBackgroundNpcsForLocation,
  getActorsByTier,
  getNamedActor,
  promoteBackgroundActor,
} from '../../src/sim/cast';
import {
  askActorAboutPlace,
  createInitialKnowledgeLedger,
  getPlaceStage,
} from '../../src/sim/knowledge';

describe('T-19: 3-Tier Composed Cast (D-14)', () => {
  it('composes Core and Secondary cast via components rather than rigid inheritance', () => {
    const core = getActorsByTier('core');
    const secondary = getActorsByTier('secondary');

    expect(core.map((a) => a.id)).toEqual(
      expect.arrayContaining(['nadia', 'madame_amina', 'amm_hassan'])
    );
    expect(secondary.map((a) => a.id)).toEqual(
      expect.arrayContaining([
        'moallem_abdo',
        'umm_ibrahim',
        'usta_mahmoud',
        'sayed_effendi',
      ])
    );

    // Amm Hassan is both a Core character (lifeMatrix) AND a districtAnchor (bawwab)
    const hassan = getNamedActor('amm_hassan');
    expect(hassan?.components.lifeMatrix?.enabled).toBe(true);
    expect(hassan?.components.districtAnchor?.role).toBe('bawwab');
  });

  it('generates deterministic background passersby on exterior streets and none indoors or at night', () => {
    const first = generateBackgroundNpcsForLocation(1, 'morning', 'street', 2);
    const repeat = generateBackgroundNpcsForLocation(1, 'morning', 'street', 2);

    expect(first).toHaveLength(2);
    expect(first.map((a) => a.id)).toEqual(repeat.map((a) => a.id));
    expect(first[0].tier).toBe('background');
    expect(first[0].components.recyclable).toBeDefined();
    expect(first[0].knowledgeProfile.familiarDistricts.length).toBeGreaterThanOrEqual(1);

    expect(generateBackgroundNpcsForLocation(1, 'morning', 'apartment', 2)).toEqual([]);
    expect(generateBackgroundNpcsForLocation(1, 'night', 'street', 2)).toEqual([]);
  });

  it('promotes a generated background NPC to secondary/core purely by attaching components', () => {
    const [passerby] = generateBackgroundNpcsForLocation(2, 'commute', 'street', 1);
    const promoted = promoteBackgroundActor(passerby, 'core', {
      districtAnchor: { location: 'street', role: 'broker' },
      customKnownLabel: { ar: 'الأستاذ رامي', en: 'Ustaz Ramy' },
    });

    expect(promoted.tier).toBe('core');
    expect(promoted.components.recyclable).toBeUndefined();
    expect(promoted.components.lifeMatrix?.enabled).toBe(true);
    expect(promoted.components.districtAnchor?.role).toBe('broker');
    expect(promoted.identity.knownFullLabel.en).toBe('Ustaz Ramy');
  });

  it('supports diegetic wayfinding via Secondary anchors and honest refusal from unfamiliar actors', () => {
    const ledger = createInitialKnowledgeLedger('hara_alley', 'hara_room');
    const conductor = getNamedActor('usta_mahmoud')!;

    const transitResult = askActorAboutPlace({
      ledger,
      profile: conductor.knowledgeProfile,
      placeId: 'office_archives',
      day: 1,
    });
    expect(transitResult.outcome).toBe('learned_transit');
    expect(getPlaceStage(transitResult.nextLedger, 'player', 'office_archives')).toBe(
      'knows_transit'
    );

    const unfamiliarResult = askActorAboutPlace({
      ledger,
      profile: { knownTransitPlaces: [], knownLocalPlaces: [] },
      placeId: 'office_archives',
      day: 1,
    });
    expect(unfamiliarResult.outcome).toBe('does_not_know');
    expect(getPlaceStage(unfamiliarResult.nextLedger, 'player', 'office_archives')).toBe(
      'unknown'
    );
  });
});
