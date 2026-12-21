import {
  Armchair,
  Briefcase,
  Building2,
  Clock,
  Footprints,
  Languages,
  MessageCircle,
  Moon,
  Newspaper,
  Save,
  ShoppingBag,
  SunMoon,
} from 'lucide-react';
import strings from '../../content/i18n/strings.json';
import {
  formatPiasters,
  formatShortDate,
  toArabicDigits,
} from '../sim/clock';
import { starterJobsCatalog, useGameStore } from '../store/gameStore';
import type { WorldController } from '../world/worldController';

interface HudProps {
  controller: WorldController | null;
}

export function Hud({ controller }: HudProps) {
  const {
    language,
    visualMode,
    location,
    day,
    timeSlot,
    energy,
    piasters,
    rentOverdue,
    activeJobId,
    workedDay,
    lastReadPaperDay,
    furnishMode,
    selectedFurnitureId,
    furniture,
    toggleLanguage,
    toggleVisualMode,
    setLocation,
    advanceTime,
    openNewspaper,
    openOffice,
    openShop,
    openSaves,
    talkToAmmHassan,
    toggleFurnishMode,
    selectFurniture,
  } = useGameStore();

  const t = strings[language];
  const isAr = language === 'ar';
  const isNight = timeSlot === 'night';
  const hasUnreadPaper = lastReadPaperDay < day;
  const canGoToWork = Boolean(activeJobId) && workedDay !== day && !isNight;

  const activeJob = activeJobId
    ? starterJobsCatalog.find((j) => j.id === activeJobId)
    : undefined;

  const dayText = isAr ? toArabicDigits(day) : String(day);
  const energyText = isAr ? toArabicDigits(energy) : String(energy);

  return (
    <div className="hud-layer">
      <header className="hud-top">
        <div className="hud-brand">
          <div className="brand-row">
            <span className="brand-title">{t.gameTitle}</span>
            <span className="brand-sep" aria-hidden="true">
              ·
            </span>
            <span className="brand-meta tabular-nums">
              {t.hud.dayLabel} {dayText} ({formatShortDate(day, language)})
            </span>
          </div>
          <div className="brand-meta tabular-nums">
            <span>{t.timeSlots[timeSlot]}</span>
            <span aria-hidden="true"> · </span>
            <span>{formatPiasters(piasters, language)}</span>
            <span aria-hidden="true"> · </span>
            <span>
              {t.hud.energyLabel} {energyText}%
            </span>
            <span aria-hidden="true"> · </span>
            <span>
              {activeJob ? activeJob.title[language] : t.hud.unemployedLabel}
            </span>
            {rentOverdue && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="meta-rent-due">{t.hud.rentDueBanner}</span>
              </>
            )}
          </div>
        </div>

        <nav className="hud-controls" aria-label="Game controls">
          <button
            type="button"
            className={`btn-chip ${hasUnreadPaper ? 'btn-unread' : ''}`}
            onClick={openNewspaper}
          >
            <Newspaper size={14} />
            <span>{t.actions.openNewspaper}</span>
          </button>

          {canGoToWork && (
            <button
              type="button"
              className="btn-chip btn-unread"
              onClick={openOffice}
            >
              <Briefcase size={14} />
              <span>{t.actions.goToWork}</span>
            </button>
          )}

          <button type="button" className="btn-chip" onClick={advanceTime}>
            {isNight ? <Moon size={14} /> : <Clock size={14} />}
            <span>
              {isNight ? t.actions.sleepNextDay : t.actions.advanceTime}
            </span>
          </button>

          {location === 'street' ? (
            <>
              <button
                type="button"
                className="btn-chip"
                onClick={talkToAmmHassan}
              >
                <MessageCircle size={14} />
                <span>{t.actions.talkToNpc}</span>
              </button>
              <button
                type="button"
                className="btn-chip"
                onClick={() => setLocation('apartment')}
              >
                <Building2 size={14} />
                <span>{t.actions.enterApartment}</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={`btn-chip ${furnishMode ? 'btn-active' : ''}`}
                onClick={toggleFurnishMode}
              >
                <Armchair size={14} />
                <span>
                  {furnishMode ? t.actions.exitFurnish : t.actions.furnishMode}
                </span>
              </button>
              <button type="button" className="btn-chip" onClick={openShop}>
                <ShoppingBag size={14} />
                <span>{t.actions.openShop}</span>
              </button>
              <button
                type="button"
                className="btn-chip"
                onClick={() => setLocation('street')}
              >
                <Footprints size={14} />
                <span>{t.actions.exitToStreet}</span>
              </button>
            </>
          )}

          <button type="button" className="btn-chip" onClick={openSaves}>
            <Save size={14} />
            <span>{t.actions.openSaves}</span>
          </button>

          <button type="button" className="btn-chip" onClick={toggleVisualMode}>
            <SunMoon size={14} />
            <span>
              {visualMode === 'monochrome'
                ? t.visualMode.monochrome
                : t.visualMode.color}
            </span>
          </button>

          <button type="button" className="btn-chip" onClick={toggleLanguage}>
            <Languages size={14} />
            <span>{t.actions.switchLang}</span>
          </button>
        </nav>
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
            onPointerCancel={() => controller?.setMobileDirection(0)}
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
            onPointerCancel={() => controller?.setMobileDirection(0)}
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
