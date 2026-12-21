import strings from '../../content/i18n/strings.json';
import { useGameStore } from '../store/gameStore';
import type { WorldController } from '../world/worldController';

interface HudProps {
  controller: WorldController | null;
}

export function Hud({ controller }: HudProps) {
  const {
    language,
    visualMode,
    location,
    timeSlot,
    furnishMode,
    selectedFurnitureId,
    furniture,
    toggleLanguage,
    toggleVisualMode,
    setLocation,
    talkToAmmHassan,
    toggleFurnishMode,
    selectFurniture,
  } = useGameStore();

  const t = strings[language];

  return (
    <div className="hud-layer">
      <header className="hud-top">
        <div className="hud-brand">
          <span className="brand-title">{t.gameTitle}</span>
          <span className="brand-meta">
            {t.subtitle} • {t.timeSlots[timeSlot]} • {t.locations[location]}
          </span>
        </div>

        <div className="hud-controls">
          {location === 'street' ? (
            <>
              <button type="button" className="btn-chip" onClick={talkToAmmHassan}>
                {t.actions.talkToNpc}
              </button>
              <button
                type="button"
                className="btn-chip"
                onClick={() => setLocation('apartment')}
              >
                {t.actions.enterApartment}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={`btn-chip ${furnishMode ? 'btn-active' : ''}`}
                onClick={toggleFurnishMode}
              >
                {furnishMode ? t.actions.exitFurnish : t.actions.furnishMode}
              </button>
              <button
                type="button"
                className="btn-chip"
                onClick={() => setLocation('street')}
              >
                {t.actions.exitToStreet}
              </button>
            </>
          )}

          <button type="button" className="btn-chip" onClick={toggleVisualMode}>
            {visualMode === 'monochrome'
              ? t.visualMode.monochrome
              : t.visualMode.color}
          </button>
          <button type="button" className="btn-chip" onClick={toggleLanguage}>
            {t.actions.switchLang}
          </button>
        </div>
      </header>

      {location === 'apartment' && furnishMode && (
        <div className="furnish-bar">
          {furniture.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`btn-chip ${
                selectedFurnitureId === item.id ? 'btn-active' : ''
              }`}
              onClick={() => selectFurniture(item.id)}
            >
              {t.furniture[item.id]}
            </button>
          ))}
        </div>
      )}

      <footer className="hud-bottom">
        <div className="mobile-pad">
          <button
            type="button"
            className="btn-pad"
            onPointerDown={() => controller?.setMobileDirection(-1)}
            onPointerUp={() => controller?.setMobileDirection(0)}
            onPointerLeave={() => controller?.setMobileDirection(0)}
            aria-label="Move Left"
          >
            ◀
          </button>
          <button
            type="button"
            className="btn-pad"
            onPointerDown={() => controller?.setMobileDirection(1)}
            onPointerUp={() => controller?.setMobileDirection(0)}
            onPointerLeave={() => controller?.setMobileDirection(0)}
            aria-label="Move Right"
          >
            ▶
          </button>
        </div>

        <p className="hud-hint">
          {location === 'street'
            ? t.hints.street
            : furnishMode
              ? t.hints.furnish
              : t.hints.apartment}
        </p>
      </footer>
    </div>
  );
}
