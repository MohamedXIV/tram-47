import { useCallback, useEffect, useState } from 'react';
import { useGameStore } from './store/gameStore';
import { CanvasViewport } from './ui/CanvasViewport';
import { DialogueOverlay } from './ui/DialogueOverlay';
import { Hud } from './ui/Hud';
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
      <DialogueOverlay />
    </main>
  );
}
