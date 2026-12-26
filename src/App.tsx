import './styles/mainMenuAndSalon.css';
import './styles/uiPolish.css';
import { useCallback, useEffect, useState } from 'react';
import { useGameStore } from './store/gameStore';
import { BarberAndTailorModal } from './ui/BarberAndTailorModal';
import { CanvasViewport } from './ui/CanvasViewport';
import { CharacterCreationModal } from './ui/CharacterCreationModal';
import { CreationStudioModal } from './ui/CreationStudioModal';
import { DialogueOverlay } from './ui/DialogueOverlay';
import { FurnitureShopModal } from './ui/FurnitureShopModal';
import { Hud } from './ui/Hud';
import { MainMenuOverlay } from './ui/MainMenuOverlay';
import { NewspaperOverlay } from './ui/NewspaperOverlay';
import { OfficeDeskOverlay } from './ui/OfficeDeskOverlay';
import { RankSheetModal } from './ui/RankSheetModal';
import { SaveSlotsModal } from './ui/SaveSlotsModal';
import { SettingsModal } from './ui/SettingsModal';
import { ShopfrontModal } from './ui/ShopfrontModal';
import { StatusNoticeBar } from './ui/StatusNoticeBar';
import { TransitMapModal } from './ui/TransitMapModal';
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

  // Show the 1947 Cairo Main Menu on initial application launch over the live 3D scene.
  useEffect(() => {
    useGameStore.getState().openMainMenu();
  }, []);

  return (
    <main className="app-shell" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <CanvasViewport onControllerReady={handleReady} />
      <Hud controller={controller} />
      <StatusNoticeBar />
      <MainMenuOverlay />
      <CreationStudioModal />
      <DialogueOverlay />
      <TransitMapModal />
      <NewspaperOverlay />
      <OfficeDeskOverlay />
      <FurnitureShopModal />
      <ShopfrontModal />
      <BarberAndTailorModal />
      <SaveSlotsModal />
      <SettingsModal />
      <CharacterCreationModal />
      <RankSheetModal />
    </main>
  );
}
