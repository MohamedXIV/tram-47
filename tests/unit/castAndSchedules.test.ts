import { describe, expect, it } from 'vitest';
import { AUTHORED_INK_SCENES } from '../../src/narrative/storyDirector';
import { evaluateInteractionGate } from '../../src/sim/interactions';
import { getNpcPresenceAtTime, getNpcsInLocation } from '../../src/sim/schedules';
import { buildSaveSnapshot, parseSaveSnapshot } from '../../src/store/saveDb';
import { useGameStore } from '../../src/store/gameStore';
import { resolveSceneNpcInteractableFromMesh } from '../../src/world/sceneNpcSpawner';

describe('Tram 47 Staircase Hub & Living Cast Schedules (T-13 & T-32)', () => {
  it('purges legacy hardcoded Ink scenes and resolves scene NPC meshes dynamically from registry', () => {
    expect(AUTHORED_INK_SCENES).toHaveLength(0);
    expect(resolveSceneNpcInteractableFromMesh('layla_mansour_sprite')).toBe(
      'layla_mansour'
    );
    expect(resolveSceneNpcInteractableFromMesh('farid_shawky_shadow')).toBe(
      'farid_shawky'
    );
    expect(resolveSceneNpcInteractableFromMesh('sidewalk')).toBeNull();
  });

  it('enforces daily NPC schedules across street and staircase and rejects absent NPCs', () => {
    expect(getNpcPresenceAtTime('layla_mansour', 'morning')?.location).toBe('street');
    expect(getNpcPresenceAtTime('hanem_safiya', 'morning', 1, 450)?.location).toBe(
      'home_hanem_safiya'
    );
    expect(getNpcPresenceAtTime('hanem_safiya', 'morning', 1, 500)?.location).toBe(
      'staircase'
    );

    const eveningStair = getNpcsInLocation('staircase', 'evening').map((n) => n.npcId);
    expect(eveningStair).toContain('hanem_safiya');
    expect(eveningStair).toContain('layla_mansour');

    const laylaAtNight = evaluateInteractionGate({
      interactableId: 'layla_mansour',
      playerLocation: 'street',
      playerPosition: { x: -4.8, z: 0.4 },
      timeSlot: 'night',
      locked: false,
    });
    expect(laylaAtNight.allowed).toBe(false);
    if (!laylaAtNight.allowed) {
      expect(['wrong_location', 'not_present']).toContain(laylaAtNight.reason);
    }

    const laylaMorning = evaluateInteractionGate({
      interactableId: 'layla_mansour',
      playerLocation: 'street',
      playerPosition: { x: -4.7, z: 0.4 },
      timeSlot: 'morning',
      locked: false,
    });
    expect(laylaMorning.allowed).toBe(true);
  });

  it('drives live NPC conversations exclusively through the Composable Dialogue Engine', () => {
    useGameStore.getState().startNewGame(false);
    useGameStore.setState({ minuteOfDay: 500 });
    useGameStore.getState().setLocation('staircase');
    const safiyaPos = getNpcPresenceAtTime('hanem_safiya', 'morning', 1, 500)!.position;
    useGameStore.getState().syncPlayerPosition(safiyaPos);
    useGameStore.getState().talkToNpc('hanem_safiya');
    const dlg = useGameStore.getState().activeDialogue;
    expect(dlg?.layer).toBe('composed');
    expect(dlg?.speakerId).toBe('hanem_safiya');
    expect(dlg?.text.ar.length).toBeGreaterThan(5);
  });

  it('persists staircase location cleanly in save snapshots', () => {
    const snap = buildSaveSnapshot({
      day: 2,
      timeSlot: 'evening',
      energy: 82,
      piasters: 290,
      rentAmountPiasters: 120,
      nextRentDay: 7,
      rentOverdue: false,
      activeJobId: 'archives_clerk',
      jobHiredDay: 1,
      workedDay: 2,
      shiftsCompleted: 1,
      flags: ['employed', 'met_layla_mansour', 'met_hanem_safiya'],
      seenLineIds: [],
      dialogueSeed: 50,
      propertyPortfolio: {
        primaryResidenceId: 'hara_rooftop_room',
        holdings: [
          {
            propertyId: 'hara_rooftop_room',
            tenure: 'leased',
            acquiredDay: 1,
            weeklyRentOutPiasters: 30,
            subletTenant: null,
            commercialOps: null,
          },
        ],
        lastWeeklySettlementDay: 1,
      },
      lastReadPaperDay: 2,
      location: 'staircase',
      furniture: [{ id: 'radio_table', x: -2.2, z: 1.6 }],
      language: 'ar',
      visualMode: 'monochrome',
    });

    const parsed = parseSaveSnapshot(snap);
    expect(parsed).not.toBeNull();
    expect(parsed?.state.location).toBe('staircase');
  });
});
