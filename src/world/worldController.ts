import { Engine } from '@babylonjs/core';
import { cairoSoundscape } from '../audio/soundscape';
import { getLocationDef } from '../sim/contentRegistry';
import {
  isWorldInputLocked,
  isWorldSimulationPaused,
  type NearbyInteractionTarget,
} from '../sim/interactions';
import type {
  LocationId,
  SceneArchetype,
  TimeSlot,
  VisualMode,
} from '../sim/types';
import { useGameStore } from '../store/gameStore';
import { createApartmentScene } from './scenes/apartmentScene';
import { createHaraAlleyScene } from './scenes/haraAlleyScene';
import { createHaraRoomScene } from './scenes/haraRoomScene';
import { createStaircaseScene } from './scenes/staircaseScene';
import { createStreetScene, type ManagedScene } from './scenes/streetScene';
import { createVenueInteriorScene } from './scenes/venueInteriorScene';
import { setGlobalPlayerVisuals } from './spriteFactory';
import { createVillaGardenScene } from './scenes/villaGardenScene';
import { createVillaSalonScene } from './scenes/villaSalonScene';

export class WorldController {
  private engine: Engine;
  private activeScene: ManagedScene | null = null;
  private currentLocation: LocationId | null = null;
  private unsubscribe: () => void;
  private onResize: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.engine = new Engine(canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,
    });

    const initial = useGameStore.getState();
    setGlobalPlayerVisuals(initial.getPlayerRuleSnapshot().resolvedVisuals);
    this.mountLocation(initial.location, initial.visualMode, initial.timeSlot);

    this.engine.runRenderLoop(() => {
      // Decoupled simulation clock tick: passes real renderDtSeconds so 1x/2x/3x speed
      // scales ONLY simulation minutes, never Babylon.js movement or character animations!
      const renderDtSeconds = Math.min(this.engine.getDeltaTime() / 1000, 0.1);
      useGameStore.getState().tickRealTimeClock(renderDtSeconds);
      this.activeScene?.scene.render();
    });

    this.onResize = () => this.engine.resize();
    window.addEventListener('resize', this.onResize);

    this.unsubscribe = useGameStore.subscribe((state, prev) => {
      if (state.location !== prev.location) {
        this.mountLocation(state.location, state.visualMode, state.timeSlot);
        return;
      }
      if (state.visualMode !== prev.visualMode) {
        this.activeScene?.setVisualMode(state.visualMode === 'monochrome');
      }
      if (state.day !== prev.day) {
        this.activeScene?.setDay?.(state.day);
      }
      if (
        Math.floor(state.minuteOfDay) !== Math.floor(prev.minuteOfDay) ||
        state.day !== prev.day ||
        state.timeSlot !== prev.timeSlot
      ) {
        this.activeScene?.setClock?.(
          state.day,
          state.minuteOfDay,
          state.timeSlot
        );
      }
      if (state.timeSlot !== prev.timeSlot) {
        this.activeScene?.setTimeSlot(state.timeSlot);
        cairoSoundscape.updateAmbience(state.location, state.timeSlot);
      }
      if (state.creationStudioPack !== prev.creationStudioPack) {
        this.activeScene?.setClock?.(
          state.day,
          state.minuteOfDay,
          state.timeSlot
        );
        this.activeScene?.setTimeSlot(state.timeSlot);
      }
      if (
        state.playerRuleProfile !== prev.playerRuleProfile ||
        state.activeRulePack !== prev.activeRulePack ||
        state.piasters !== prev.piasters ||
        state.propertyPortfolio !== prev.propertyPortfolio
      ) {
        setGlobalPlayerVisuals(state.getPlayerRuleSnapshot().resolvedVisuals);
      }
      if (isWorldInputLocked(state) && !isWorldInputLocked(prev)) {
        this.activeScene?.setInputDirection(0);
      }
    });
  }

  private isOverlayOpen(): boolean {
    return isWorldInputLocked(useGameStore.getState());
  }

  private mountLocation(
    location: LocationId,
    visualMode: VisualMode,
    timeSlot: TimeSlot
  ) {
    if (this.currentLocation === location && this.activeScene) return;
    this.activeScene?.dispose();
    this.currentLocation = location;
    cairoSoundscape.updateAmbience(location, timeSlot);

    const mono = visualMode === 'monochrome';
    const storeSnap = useGameStore.getState();
    const initialPos = storeSnap.playerPosition;
    const sharedCallbacks = {
      initialDay: storeSnap.day,
      initialMinuteOfDay: storeSnap.minuteOfDay,
      getNpcRuntimeStates: () => useGameStore.getState().npcRuntimeStates,
      onInteract: (
        id: Parameters<ReturnType<typeof useGameStore.getState>['interactWith']>[0],
        pos: Parameters<ReturnType<typeof useGameStore.getState>['interactWith']>[1]
      ) => useGameStore.getState().interactWith(id, pos),
      onNearbyChange: (
        id: Parameters<
          ReturnType<typeof useGameStore.getState>['setNearbyInteractable']
        >[0],
        pos: Parameters<
          ReturnType<typeof useGameStore.getState>['setNearbyInteractable']
        >[1]
      ) => useGameStore.getState().setNearbyInteractable(id, pos),
      onNearbyTargetsChange: (
        targets: NearbyInteractionTarget[],
        pos: Parameters<
          ReturnType<typeof useGameStore.getState>['setNearbyTargets']
        >[1]
      ) => useGameStore.getState().setNearbyTargets(targets, pos),
      onInteractPasserby: (actorId: string) =>
        useGameStore.getState().talkToBackgroundPasserby(actorId),
      onNearbyPasserbyChange: (
        actor: Parameters<
          ReturnType<typeof useGameStore.getState>['setNearbyPasserby']
        >[0],
        pos: Parameters<
          ReturnType<typeof useGameStore.getState>['setNearbyPasserby']
        >[1]
      ) => useGameStore.getState().setNearbyPasserby(actor, pos),
      getPendingProactivePrompt: () =>
        useGameStore.getState().pendingProactivePrompt,
      onProactiveArrived: (
        npcId: Parameters<
          ReturnType<typeof useGameStore.getState>['completeProactiveApproach']
        >[0],
        pos: Parameters<
          ReturnType<typeof useGameStore.getState>['completeProactiveApproach']
        >[1]
      ) => useGameStore.getState().completeProactiveApproach(npcId, pos),
      isOverlayOpen: () => this.isOverlayOpen(),
      isSimulationPaused: () => isWorldSimulationPaused(useGameStore.getState()),
      getConversingSpeakerId: () =>
        useGameStore.getState().activeDialogue?.speakerId ?? null,
    };

    const locDef = getLocationDef(location);
    const archetype: SceneArchetype = locDef?.venueProfile
      ? 'venue_interior'
      : (locDef?.sceneArchetype ?? 'residence_apartment');

    const builders: Record<SceneArchetype, () => ManagedScene> = {
      venue_interior: () =>
        createVenueInteriorScene(
          this.engine,
          location,
          mono,
          timeSlot,
          initialPos,
          sharedCallbacks
        ),
      exterior_hara: () =>
        createHaraAlleyScene(
          this.engine,
          mono,
          timeSlot,
          initialPos,
          sharedCallbacks
        ),
      residence_hara: () =>
        createHaraRoomScene(
          this.engine,
          mono,
          timeSlot,
          initialPos,
          sharedCallbacks
        ),
      exterior_street: () =>
        createStreetScene(
          this.engine,
          mono,
          timeSlot,
          initialPos,
          sharedCallbacks
        ),
      exterior_downtown: () =>
        createStreetScene(
          this.engine,
          mono,
          timeSlot,
          initialPos,
          sharedCallbacks
        ),
      staircase_sectional: () =>
        createStaircaseScene(
          this.engine,
          mono,
          timeSlot,
          initialPos,
          sharedCallbacks
        ),
      exterior_villa: () =>
        createVillaGardenScene(
          this.engine,
          mono,
          timeSlot,
          initialPos,
          sharedCallbacks
        ),
      residence_villa: () =>
        createVillaSalonScene(
          this.engine,
          mono,
          timeSlot,
          initialPos,
          sharedCallbacks
        ),
      residence_apartment: () =>
        createApartmentScene(
          this.engine,
          mono,
          timeSlot,
          initialPos,
          {
            ...sharedCallbacks,
            getFurnishState: () => {
              const s = useGameStore.getState();
              return {
                furnishMode: s.furnishMode,
                selectedFurnitureId: s.selectedFurnitureId,
                furniture: s.furniture,
              };
            },
            onSelectFurniture: (id) => useGameStore.getState().selectFurniture(id),
            onMoveFurniture: (id, x, z) =>
              useGameStore.getState().moveFurniture(id, x, z),
          }
        ),
    };

    this.activeScene = (builders[archetype] ?? builders.residence_apartment)();
  }

  public setMobileDirection(dir: number) {
    if (this.isOverlayOpen()) {
      this.activeScene?.setInputDirection(0);
      return;
    }
    this.activeScene?.setInputDirection(dir);
  }

  public triggerInteract(slotIndex = 0) {
    if (this.isOverlayOpen()) return;
    this.activeScene?.triggerInteract(slotIndex);
  }

  public dispose() {
    this.unsubscribe();
    window.removeEventListener('resize', this.onResize);
    this.activeScene?.dispose();
    this.engine.dispose();
  }
}
