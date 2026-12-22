import { beforeEach, describe, expect, it } from 'vitest';
import { useGameStore } from '../../src/store/gameStore';
import {
  PASSERBY_MESH_PREFIX,
  resolvePasserbyIdFromMesh,
} from '../../src/world/passerbyManager';

describe('Phase 6: Scene & UI Wiring for Composed Cast, SocialTier & LifeMatrix', () => {
  beforeEach(() => {
    const store = useGameStore.getState();
    store.closeDialogue();
    store.setLocation('street');
  });

  it('resolves passerby actor IDs from 3D mesh names cleanly', () => {
    const sampleId = 'bg_street_d1_morning_0';
    expect(resolvePasserbyIdFromMesh(`${PASSERBY_MESH_PREFIX}${sampleId}_sprite`)).toBe(
      sampleId
    );
    expect(resolvePasserbyIdFromMesh(`${PASSERBY_MESH_PREFIX}${sampleId}_shadow`)).toBe(
      sampleId
    );
    expect(resolvePasserbyIdFromMesh(`${PASSERBY_MESH_PREFIX}${sampleId}_pbr_card`)).toBe(
      sampleId
    );
    expect(resolvePasserbyIdFromMesh('amm_hassan_sprite')).toBeNull();
    expect(resolvePasserbyIdFromMesh('sidewalk')).toBeNull();
  });

  it('opens background passerby dialogue and supports direct street wayfinding inquiry', () => {
    const store = useGameStore.getState();
    const passersby = store.getBackgroundPassersby();
    expect(passersby.length).toBeGreaterThan(0);

    const target = passersby[0];
    store.talkToBackgroundPasserby(target.id);

    const dlg = useGameStore.getState().activeDialogue;
    expect(dlg).not.toBeNull();
    expect(dlg?.speakerId).toBe(target.id);
    expect(dlg?.speakerActor?.tier).toBe('background');
    expect(dlg?.speakerActor?.identity.observableDescriptor.ar.length).toBeGreaterThan(0);

    // Asking the passerby about a place should either advance knowledge or honestly say "I don't know"
    const res = useGameStore.getState().askCurrentNpcAboutPlace('office_archives');
    expect(res).not.toBeNull();
    expect(['does_not_know', 'revealed_transit', 'revealed_local', 'already_known']).toContain(
      res?.outcome
    );

    const updatedDlg = useGameStore.getState().activeDialogue;
    expect(updatedDlg?.speakerActor?.id).toBe(target.id);
    expect(updatedDlg?.text.ar).toBe(res?.reply.ar);
  });

  it('attaches derived SocialTier and live LifeMatrix activity to named NPC dialogue', () => {
    const store = useGameStore.getState();
    store.talkToNpc('amm_hassan');

    const dlg = useGameStore.getState().activeDialogue;
    expect(dlg).not.toBeNull();
    expect(dlg?.speakerId).toBe('amm_hassan');
    expect(dlg?.socialTier).toBe('stranger');
    expect(['available', 'busy_brief', 'offscreen']).toContain(dlg?.npcAvailability);
    expect(dlg?.npcActivity?.ar.length).toBeGreaterThan(0);
    expect(dlg?.npcActivity?.en.length).toBeGreaterThan(0);
  });
});
