import { beforeEach, describe, expect, it } from 'vitest';
import {
  isNpcWithinProximity,
  shouldAutoCloseActiveDialogue,
} from '../../src/sim/interactions';
import { stepNpcApproachPosition } from '../../src/sim/proactiveInitiation';
import { getNpcPresenceAtTime } from '../../src/sim/schedules';
import { useGameStore } from '../../src/store/gameStore';

describe('T-34: Strict Spatial Proximity, Auto-Close on Exit & Proactive Walk-Up Initiation', () => {
  beforeEach(() => {
    useGameStore.getState().startNewGame(false);
  });

  it('blocks in-person talkToNpc outside interactionRadius or wrong location, but allows in-range and phone channel', () => {
    useGameStore.getState().setLocation('street');
    const faridPresence = getNpcPresenceAtTime('farid_shawky', 'morning')!;

    // Far away on the same street -> blocked
    useGameStore.getState().syncPlayerPosition({
      x: faridPresence.position.x + 8.0,
      z: faridPresence.position.z,
    });
    expect(
      isNpcWithinProximity({
        npcId: 'farid_shawky',
        playerLocation: 'street',
        playerPosition: useGameStore.getState().playerPosition,
        timeSlot: 'morning',
      }).inRange
    ).toBe(false);
    expect(useGameStore.getState().talkToNpc('farid_shawky')).toBe(false);
    expect(useGameStore.getState().activeDialogue).toBeNull();

    // Wrong location -> blocked in person
    useGameStore.getState().setLocation('hara_alley');
    expect(useGameStore.getState().talkToNpc('farid_shawky')).toBe(false);
    expect(useGameStore.getState().activeDialogue).toBeNull();

    // Phone channel bypasses spatial distance
    expect(
      useGameStore.getState().talkToNpc('farid_shawky', { channel: 'phone' })
    ).toBe(true);
    expect(useGameStore.getState().activeDialogue?.channel).toBe('phone');
    useGameStore.getState().closeDialogue();

    // Back on street inside interactionRadius -> succeeds in person
    useGameStore.getState().setLocation('street');
    useGameStore.getState().syncPlayerPosition(faridPresence.position);
    expect(useGameStore.getState().talkToNpc('farid_shawky')).toBe(true);
    expect(useGameStore.getState().activeDialogue?.speakerId).toBe(
      'farid_shawky'
    );
    expect(useGameStore.getState().activeDialogue?.channel).toBe('in_person');
  });

  it('auto-closes active in-person dialogue when player steps outside proximity, while keeping phone calls open', () => {
    useGameStore.getState().setLocation('street');
    const faridPresence = getNpcPresenceAtTime('farid_shawky', 'morning')!;
    useGameStore.getState().syncPlayerPosition(faridPresence.position);
    expect(useGameStore.getState().talkToNpc('farid_shawky')).toBe(true);
    expect(useGameStore.getState().activeDialogue).not.toBeNull();

    // Small movement still inside exit hysteresis keeps dialogue open
    useGameStore.getState().syncPlayerPosition({
      x: faridPresence.position.x + 0.6,
      z: faridPresence.position.z,
    });
    expect(useGameStore.getState().activeDialogue).not.toBeNull();

    // Stepping well outside proximity auto-closes in-person dialogue
    const farAway = {
      x: faridPresence.position.x + 6.5,
      z: faridPresence.position.z,
    };
    expect(
      shouldAutoCloseActiveDialogue({
        activeDialogue: useGameStore.getState().activeDialogue,
        playerLocation: 'street',
        playerPosition: farAway,
        timeSlot: 'morning',
      })
    ).toBe(true);
    useGameStore.getState().syncPlayerPosition(farAway);
    expect(useGameStore.getState().activeDialogue).toBeNull();

    // Phone dialogue stays open regardless of player movement
    expect(
      useGameStore.getState().talkToNpc('farid_shawky', { channel: 'phone' })
    ).toBe(true);
    useGameStore.getState().syncPlayerPosition({ x: 10.5, z: 0.4 });
    expect(useGameStore.getState().activeDialogue?.channel).toBe('phone');
  });

  it('starts proactive initiation in approaching state when distant, walks NPC smoothly into range, then unlocks response', () => {
    // Place player far to the right on street so a known NPC walks over to initiate
    useGameStore.setState({
      location: 'street',
      timeSlot: 'morning',
      playerPosition: { x: 9.5, z: 0.4 },
      pendingProactivePrompt: null,
      activeDialogue: null,
      relationships: [
        {
          fromId: 'layla_mansour',
          toId: 'player',
          familiarity: 20,
          affection: 5,
          trust: 10,
          respect: 8,
          tags: [],
        },
      ],
      npcMemories: [
        {
          npcId: 'layla_mansour',
          interactionCount: 2,
          firstMetDay: 1,
          firstMetLocation: 'street',
          lastSpokenDay: 1,
          lastSpokenMinute: 430,
          lastLocation: 'street',
          events: [{ kind: 'first_meeting', day: 1, location: 'street' }],
        },
      ],
    });

    const prompt = useGameStore.getState().checkProactiveInitiation();
    expect(prompt).not.toBeNull();
    if (!prompt) return;

    expect(prompt.approachState).toBe('approaching');

    // Answering before the NPC physically arrives is blocked
    expect(useGameStore.getState().respondToProactivePrompt()).toBe(false);
    expect(useGameStore.getState().activeDialogue).toBeNull();

    // Deterministically step NPC position toward the player
    let npcPos = { ...prompt.npcPosition };
    let arrived = false;
    for (let i = 0; i < 120; i += 1) {
      const step = stepNpcApproachPosition({
        currentPosition: npcPos,
        targetPosition: useGameStore.getState().playerPosition,
        interactionRadius: prompt.interactionRadius,
        dt: 0.1,
      });
      npcPos = step.nextPosition;
      if (step.arrived) {
        arrived = true;
        break;
      }
    }
    expect(arrived).toBe(true);

    // Complete arrival in store -> transitions to 'arrived' and unlocks answering
    expect(
      useGameStore.getState().completeProactiveApproach(prompt.npcId, npcPos)
    ).toBe(true);
    expect(useGameStore.getState().pendingProactivePrompt?.approachState).toBe(
      'arrived'
    );

    expect(useGameStore.getState().respondToProactivePrompt()).toBe(true);
    expect(useGameStore.getState().activeDialogue?.speakerId).toBe(
      prompt.npcId
    );
    expect(useGameStore.getState().activeDialogue?.npcPositionOverride).toEqual(
      npcPos
    );
  });
});
