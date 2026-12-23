import { useEffect, useState } from 'react';
import {
  FolderOpen,
  Globe,
  Palette,
  Play,
  PlusCircle,
  Settings,
  TramFront,
} from 'lucide-react';
import { formatCairoDate, formatPiasters } from '../sim/clock';
import { useGameStore } from '../store/gameStore';
import { listSaveSlots, type SaveSlotSummary } from '../store/saveDb';

export function MainMenuOverlay() {
  const {
    mainMenuOpen,
    language,
    visualMode,
    hasCompletedOnboarding,
    playerName,
    day,
    piasters,
    closeMainMenu,
    startNewGame,
    restoreSimulationState,
    openSaves,
    openSettings,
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

  if (!mainMenuOpen) return null;

  const isAr = language === 'ar';
  const canResumeSession = hasCompletedOnboarding;
  const canContinueSave = !canResumeSession && Boolean(latestSave?.state);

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
      aria-label={isAr ? 'القائمة الرئيسية — ترام ٤٧' : 'Main Menu — Tram 47'}
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <div className="main-menu-card">
        <div className="main-menu-emblem" aria-hidden="true">
          <TramFront size={26} />
        </div>

        <p className="main-menu-kicker">
          {isAr ? 'القاهرة · أكتوبر ١٩٤٧' : 'CAIRO · OCTOBER 1947'}
        </p>
        <h1 className="main-menu-title">
          {isAr ? 'ترام ٤٧' : 'TRAM 47'}
        </h1>
        <p className="main-menu-subtitle">
          {isAr
            ? 'محاكاة حياة قاهرية كلاسيكية بين الحارة، الدواوين، والصالونات'
            : 'A 1947 Royal-Era Cairo life simulation of alleys, ministries, and salons'}
        </p>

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
                  {canResumeSession
                    ? isAr
                      ? 'استئناف الرحلة الحالية'
                      : 'Resume Current Journey'
                    : isAr
                      ? 'متابعة آخر حفظ'
                      : 'Continue Latest Save'}
                </strong>
                <span className="tabular-nums">
                  {canResumeSession
                    ? `${playerName || (isAr ? 'المسافر' : 'Traveler')} · ${formatCairoDate(day, language)} · ${formatPiasters(piasters, language)}`
                    : latestSave?.state
                      ? `${latestSave.state.playerName || (isAr ? 'حفظ سابق' : 'Saved Game')} · ${formatCairoDate(latestSave.state.day, language)} · ${formatPiasters(latestSave.state.piasters, language)}`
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
              <strong>{isAr ? 'لعبة جديدة' : 'New Game'}</strong>
              <span>
                {isAr
                  ? 'تأسيس شخصية جديدة والبدء من حارة السيدة زينب'
                  : 'Create a new character and begin in El-Sayeda Zeinab'}
              </span>
            </div>
          </button>

          <button
            type="button"
            className="main-menu-btn main-menu-btn-secondary"
            onClick={openSaves}
          >
            <FolderOpen size={18} />
            <div className="main-menu-btn-copy">
              <strong>{isAr ? 'تحميل / إدارة الحفظ' : 'Load / Manage Saves'}</strong>
              <span>
                {loadingSaves
                  ? isAr
                    ? 'جارٍ فحص خانات الحفظ...'
                    : 'Checking save slots...'
                  : latestSave
                    ? isAr
                      ? 'توجد رحلات محفوظة جاهزة للاستئناف'
                      : 'Saved journeys ready to resume'
                    : isAr
                      ? 'لا توجد ملفات حفظ بعد'
                      : 'No saved games yet'}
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
              <strong>{isAr ? 'الإعدادات والمودات' : 'Settings & Mods'}</strong>
              <span>
                {isAr
                  ? 'حزم القواعد (RulePacks)، الصوت، ومحسن الحوار'
                  : 'RulePack mods, audio, and dialogue settings'}
              </span>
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
            <span>{isAr ? 'English' : 'العربية'}</span>
          </button>

          <button
            type="button"
            className="btn-chip"
            onClick={toggleVisualMode}
          >
            <Palette size={14} />
            <span>
              {visualMode === 'monochrome'
                ? isAr
                  ? 'أبيض وأسود سينمائي'
                  : 'Classic Monochrome'
                : isAr
                  ? 'ألوان ١٩٤٧'
                  : '1947 Color'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
