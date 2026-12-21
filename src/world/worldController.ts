import { Engine } from '@babylonjs/core';
import type { LocationId, TimeSlot, VisualMode } from '../sim/types';
import { useGameStore } from '../store/gameStore';
import { createApartmentScene } from './scenes/apartmentScene';
import { createStreetScene, type ManagedScene } from './scenes/streetScene';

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
    this.mountLocation(initial.location, initial.visualMode, initial.timeSlot);

    this.engine.runRenderLoop(() => {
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
      if (state.timeSlot !== prev.timeSlot) {
        this.activeScene?.setTimeSlot(state.timeSlot);
      }
    });
  }

  private isOverlayOpen(): boolean {
    const s = useGameStore.getState();
    return Boolean(
      s.newspaperOpen ||
        s.officeOpen ||
        s.shopOpen ||
        s.savesOpen ||
        s.activeDialogue
    );
  }

  private mountLocation(
    location: LocationId,
    visualMode: VisualMode,
    timeSlot: TimeSlot
  ) {
    if (this.currentLocation === location && this.activeScene) return;
    this.activeScene?.dispose();
    this.currentLocation = location;

    const mono = visualMode === 'monochrome';
    if (location === 'street') {
      this.activeScene = createStreetScene(this.engine, mono, timeSlot, {
        onEnterApartment: () => useGameStore.getState().setLocation('apartment'),
        onTalkAmmHassan: () => useGameStore.getState().talkToAmmHassan(),
        isOverlayOpen: () => this.isOverlayOpen(),
      });
    } else {
      this.activeScene = createApartmentScene(this.engine, mono, timeSlot, {
        onExitToStreet: () => useGameStore.getState().setLocation('street'),
        isOverlayOpen: () => this.isOverlayOpen(),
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
      });
    }
  }

  public setMobileDirection(dir: number) {
    this.activeScene?.setInputDirection(dir);
  }

  public triggerInteract() {
    this.activeScene?.triggerInteract();
  }

  public dispose() {
    this.unsubscribe();
    window.removeEventListener('resize', this.onResize);
    this.activeScene?.dispose();
    this.engine.dispose();
  }
}
