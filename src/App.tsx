import { useCallback, useEffect, useState } from 'react';
import { useGameStore } from './store/gameStore';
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
