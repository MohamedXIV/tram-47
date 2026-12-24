import { describe, expect, it } from 'vitest';
import {
  evaluateInteractionGate,
  findNearestInteractable,
  getInteractableById,
  isWorldInputLocked,
} from '../../src/sim/interactions';
import type { FurnitureItem } from '../../src/sim/types';

describe('Tram 47 Spatial Affordance, Proximity & Session Lock Invariants', () => {
  const sampleFurniture: FurnitureItem[] = [
    { id: 'radio_table', x: 0.8, z: -0.4 },
    { id: 'armchair', x: 1.4, z: 0.8 },
    { id: 'rug', x: 0, z: 0.2 },
  ];

  it('locks world movement and interactions whenever dialogue or any modal session is active', () => {
    expect(
      isWorldInputLocked({
        activeDialogue: null,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        savesOpen: false,
      })
    ).toBe(false);

    expect(
      isWorldInputLocked({
        activeDialogue: {
          lineId: 'line_1',
          speakerId: 'farid_shawky',
          expression: 'smile_warm',
          text: { ar: 'أهلاً', en: 'Welcome' },
        },
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        savesOpen: false,
      })
    ).toBe(true);

    expect(
      isWorldInputLocked({
        activeDialogue: null,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: true,
        savesOpen: false,
      })
    ).toBe(true);
  });

  it('enforces place-gated actions so street venues cannot be used from the apartment and vice versa', () => {
    const shopFromApt = evaluateInteractionGate({
      interactableId: 'zamalek_shop',
      playerLocation: 'apartment',
      playerPosition: { x: 7.2, z: 0.9 },
      locked: false,
    });
    expect(shopFromApt.allowed).toBe(false);
    if (!shopFromApt.allowed) {
      expect(shopFromApt.reason).toBe('wrong_location');
    }

    const bedFromStreet = evaluateInteractionGate({
      interactableId: 'apt_bed',
      playerLocation: 'street',
      playerPosition: { x: 1.6, z: 1.2 },
      locked: false,
    });
    expect(bedFromStreet.allowed).toBe(false);
    if (!bedFromStreet.allowed) {
      expect(bedFromStreet.reason).toBe('wrong_location');
    }
  });

  it('enforces proximity gating for in-person NPC dialogue and rejects unsupported phone channels', () => {
    const tooFar = evaluateInteractionGate({
      interactableId: 'farid_shawky',
      playerLocation: 'street',
      playerPosition: { x: -5.0, z: 0.4 },
      locked: false,
    });
    expect(tooFar.allowed).toBe(false);
    if (!tooFar.allowed) {
      expect(tooFar.reason).toBe('out_of_range');
    }

    const inRange = evaluateInteractionGate({
      interactableId: 'farid_shawky',
      playerLocation: 'street',
      playerPosition: { x: -1.2, z: 0.4 },
      locked: false,
    });
    expect(inRange.allowed).toBe(true);

    const byPhone = evaluateInteractionGate({
      interactableId: 'farid_shawky',
      playerLocation: 'apartment',
      playerPosition: { x: 0, z: 0 },
      channel: 'phone',
      locked: false,
    });
    expect(byPhone.allowed).toBe(false);
    if (!byPhone.allowed) {
      expect(byPhone.reason).toBe('channel_unsupported');
    }
  });

  it('blocks new world interactions while a conversation or overlay session is active', () => {
    const blockedDoor = evaluateInteractionGate({
      interactableId: 'building_door',
      playerLocation: 'street',
      playerPosition: { x: -1.5, z: 0.4 },
      locked: true,
    });
    expect(blockedDoor.allowed).toBe(false);
    if (!blockedDoor.allowed) {
      expect(blockedDoor.reason).toBe('session_locked');
    }
  });

  it('derives apartment newspaper table position dynamically from the moved radio_table', () => {
    const derived = getInteractableById('apt_newspaper_table', sampleFurniture);
    expect(derived?.position).toEqual({ x: 0.8, z: -0.4 });

    const nearest = findNearestInteractable(
      'apartment',
      { x: 0.6, z: -0.5 },
      sampleFurniture
    );
    expect(nearest?.id).toBe('apt_newspaper_table');
  });
});
