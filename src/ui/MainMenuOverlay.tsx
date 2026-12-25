import { useEffect, useState } from 'react';
import {
  FolderOpen,
  Globe,
  Hammer,
  Palette,
  Play,
  PlusCircle,
  Settings,
  TramFront,
} from 'lucide-react';
import strings from '../../content/i18n/strings.json';
import { formatCairoDate, formatPiasters } from '../sim/clock';
import { useGameStore } from '../store/gameStore';
import { listSaveSlots, type SaveSlotSummary } from '../store/saveDb';

export function MainMenuOverlay() {
  const {
    mainMenuOpen,
    savesOpen,
    settingsOpen,
    language,
    visualMode,
    hasCompletedOnboarding,
    playerName,
    day,
    piasters,
    creationStudioPack,
    closeMainMenu,
    startNewGame,
    restoreSimulationState,
    openSaves,
    openSettings,
    openCreationStudio,
    toggleLanguage,
    toggleVisualMode,
  } = useGameStore();

  const [latestSave, setLatestSave] = useState<SaveSlotSummary | null>(null);
  const [loadingSaves, setLoadingSaves] = useState(false);

  useEffect(() => {
    if (!mainMenuOpen) return;
    let cancelled = false;
    setLoadingSaves(true);
    void listSaveSlots()
      .then((slots) => {
        if (cancelled) return;
        const valid = slots
          .filter((s) => s.status === 'valid' && s.state && s.savedAt)
          .sort((a, b) =>
            (b.savedAt ?? '').localeCompare(a.savedAt ?? '')
          );
        setLatestSave(valid[0] ?? null);
      })
      .catch(() => {
        if (!cancelled) setLatestSave(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingSaves(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mainMenuOpen]);

  useEffect(() => {
    if (!mainMenuOpen || !hasCompletedOnboarding || savesOpen || settingsOpen) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMainMenu();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mainMenuOpen, hasCompletedOnboarding, savesOpen, settingsOpen, closeMainMenu]);

  if (!mainMenuOpen) return null;

  const isAr = language === 'ar';
  const m = strings[language].mainMenu;
  const canResumeSession = hasCompletedOnboarding;
  const canContinueSave = !canResumeSession && Boolean(latestSave?.state);
  const studioCount =
    creationStudioPack.namedActors.length +
    creationStudioPack.locations.length +
    creationStudioPack.interactables.length +
    creationStudioPack.openings.length +
    creationStudioPack.ambientRumors.length;

  const handleContinue = () => {
    if (canResumeSession) {
      closeMainMenu();
      return;
    }
    if (latestSave?.state) {
      restoreSimulationState(latestSave.state);
    }
  };

  return (
    <div
      className="main-menu-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={m.ariaLabel}
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <div className="main-menu-card">
        <div className="main-menu-emblem" aria-hidden="true">
          <TramFront size={28} />
        </div>

        <p className="main-menu-kicker">{m.kicker}</p>
        <h1 className="main-menu-title">{m.title}</h1>
        <p className="main-menu-subtitle">{m.subtitle}</p>
        <div className="main-menu-divider" aria-hidden="true" />

        <div className="main-menu-actions">
          {(canResumeSession || canContinueSave) && (
            <button
              type="button"
              className="main-menu-btn main-menu-btn-primary"
              onClick={handleContinue}
            >
              <Play size={18} />
              <div className="main-menu-btn-copy">
                <strong>
                  {canResumeSession ? m.resumeJourney : m.continueSave}
                </strong>
                <span className="tabular-nums">
                  {canResumeSession
                    ? `${playerName || m.defaultTraveler} · ${formatCairoDate(day, language)} · ${formatPiasters(piasters, language)}`
                    : latestSave?.state
                      ? `${latestSave.state.playerName || m.defaultSavedGame} · ${formatCairoDate(latestSave.state.day, language)} · ${formatPiasters(latestSave.state.piasters, language)}`
                      : ''}
                </span>
              </div>
            </button>
          )}

          <button
            type="button"
            className={`main-menu-btn ${
              !canResumeSession && !canContinueSave
                ? 'main-menu-btn-primary'
                : 'main-menu-btn-secondary'
            }`}
            onClick={() => startNewGame(true)}
          >
            <PlusCircle size={18} />
            <div className="main-menu-btn-copy">
              <strong>{m.newGame}</strong>
              <span>{m.newGameSub}</span>
            </div>
          </button>

          <button
            type="button"
            className="main-menu-btn main-menu-btn-secondary"
            onClick={openSaves}
          >
            <FolderOpen size={18} />
            <div className="main-menu-btn-copy">
              <strong>{m.loadSaves}</strong>
              <span>
                {loadingSaves
                  ? m.checkingSaves
                  : latestSave
                    ? m.savesReady
                    : m.noSavesYet}
              </span>
            </div>
          </button>

          <button
            type="button"
            className="main-menu-btn main-menu-btn-secondary"
            onClick={openCreationStudio}
          >
            <Hammer size={18} />
            <div className="main-menu-btn-copy">
              <strong>
                {isAr ? 'استوديو البناء (Creation Studio)' : 'Creation Studio'}
              </strong>
              <span>
                {studioCount > 0
                  ? isAr
                    ? `${studioCount} عنصر مفعّل حالياً · شخصيات، محلات، حوارات، إشاعات`
                    : `${studioCount} active custom entries · NPCs, venues, dialogue & rumors`
                  : isAr
                    ? 'اصنع شخصيات ومحلات وحوارات وإشاعات جديدة في القاهرة ١٩٤٧'
                    : 'Build custom 1947 Cairo NPCs, walk-in venues, portals & rumors'}
              </span>
            </div>
          </button>

          <button
            type="button"
            className="main-menu-btn main-menu-btn-secondary"
            onClick={openSettings}
          >
            <Settings size={18} />
            <div className="main-menu-btn-copy">
              <strong>{m.settingsMods}</strong>
              <span>{m.settingsModsSub}</span>
            </div>
          </button>
        </div>

        <div className="main-menu-footer">
          <button
            type="button"
            className="btn-chip"
            onClick={toggleLanguage}
          >
            <Globe size={14} />
            <span>{m.switchLangLabel}</span>
          </button>

          <button
            type="button"
            className="btn-chip"
            onClick={toggleVisualMode}
          >
            <Palette size={14} />
            <span>
              {visualMode === 'monochrome' ? m.modeMonochrome : m.modeColor}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
