import { useCallback, useEffect, useState } from 'react';
import { useGameStore } from './store/gameStore';
import { listSaveSlots } from './store/saveDb';
import { CanvasViewport } from './ui/CanvasViewport';
import { CharacterCreationModal } from './ui/CharacterCreationModal';
import { RankSheetModal } from './ui/RankSheetModal';
import { DialogueOverlay } from './ui/DialogueOverlay';
import { FurnitureShopModal } from './ui/FurnitureShopModal';
import { Hud } from './ui/Hud';
import { NewspaperOverlay } from './ui/NewspaperOverlay';
import { OfficeDeskOverlay } from './ui/OfficeDeskOverlay';
import { SaveSlotsModal } from './ui/SaveSlotsModal';
import { SettingsModal } from './ui/SettingsModal';
import { ShopfrontModal } from './ui/ShopfrontModal';
import { StatusNoticeBar } from './ui/StatusNoticeBar';
import type { WorldController } from './world/worldController';

export function App() {
  const language = useGameStore((s) => s.language);
  const [controller, setController] = useState<WorldController | null>(null);

  const handleReady = useCallback((ctrl: WorldController | null) => {
    setController(ctrl);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  }, [language]);

  // First-launch onboarding: if there are no existing valid saves and the player
  // has not yet configured their 1947 Cairo character, open Character Creation automatically.
  useEffect(() => {
    let cancelled = false;
    void listSaveSlots()
      .then((slots) => {
        if (cancelled) return;
        const hasValidSave = slots.some((slot) => slot.status === 'valid');
        const state = useGameStore.getState();
        if (
          !hasValidSave &&
          !state.hasCompletedOnboarding &&
          state.day === 1 &&
          state.shiftsCompleted === 0 &&
          !state.characterCreationOpen
        ) {
          state.openCharacterCreation();
        }
      })
      .catch(() => {
        // Ignore IndexedDB unavailability in restricted environments
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="app-shell" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <CanvasViewport onControllerReady={handleReady} />
      <Hud controller={controller} />
      <StatusNoticeBar />
      <DialogueOverlay />
      <NewspaperOverlay />
      <OfficeDeskOverlay />
      <FurnitureShopModal />
      <ShopfrontModal />
      <SaveSlotsModal />
      <SettingsModal />
      <CharacterCreationModal />
      <RankSheetModal />
    </main>
  );
}
