import {
  Armchair,
  BedDouble,
  Briefcase,
  Building2,
  Clock,
  Footprints,
  Languages,
  MessageCircle,
  Moon,
  Newspaper,
  Save,
  Settings,
  ShoppingBag,
  SunMoon,
} from 'lucide-react';
import strings from '../../content/i18n/strings.json';
import {
  formatPiasters,
  formatShortDate,
  toArabicDigits,
} from '../sim/clock';
import { isWorldInputLocked } from '../sim/interactions';
import type { InteractableId } from '../sim/types';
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
    nearbyInteractableId,
    day,
    timeSlot,
    energy,
    piasters,
    rentOverdue,
    activeJobId,
    workedDay,
    lastReadPaperDay,
    activeDialogue,
    newspaperOpen,
    officeOpen,
    shopOpen,
    savesOpen,
    settingsOpen,
    furnishMode,
    selectedFurnitureId,
    furniture,
    toggleLanguage,
    toggleVisualMode,
    openSaves,
    openSettings,
    toggleFurnishMode,
    selectFurniture,
  } = useGameStore();

  const t = strings[language];
  const isAr = language === 'ar';
  const isNight = timeSlot === 'night';
  const hasUnreadPaper = lastReadPaperDay < day;
  const canGoToWork = Boolean(activeJobId) && workedDay !== day && !isNight;
  const worldLocked = isWorldInputLocked({
    activeDialogue,
    newspaperOpen,
    officeOpen,
    shopOpen,
    savesOpen,
    settingsOpen,
  });

  const activeJob = activeJobId
    ? starterJobsCatalog.find((j) => j.id === activeJobId)
    : undefined;

  const dayText = isAr ? toArabicDigits(day) : String(day);
  const energyText = isAr ? toArabicDigits(energy) : String(energy);

  const renderInteractablePrompt = (id: InteractableId) => {
    let label = '';
    let icon = <MessageCircle size={16} />;
    let highlight = false;

    switch (id) {
      case 'tram_stop':
        label = canGoToWork
          ? t.interactables.tram_stop_work
          : t.interactables.tram_stop;
        icon = <Briefcase size={16} />;
        highlight = canGoToWork;
        break;
      case 'building_door':
        label = t.interactables.building_door;
        icon = <Building2 size={16} />;
        break;
      case 'amm_hassan':
        label = t.interactables.amm_hassan;
        icon = <MessageCircle size={16} />;
        break;
      case 'madame_amina':
        label = t.interactables.madame_amina;
        icon = <MessageCircle size={16} />;
        break;
      case 'nadia':
        label = t.interactables.nadia;
        icon = <MessageCircle size={16} />;
        break;
      case 'newspaper_stand':
        label = t.interactables.newspaper_stand;
        icon = <Newspaper size={16} />;
        highlight = hasUnreadPaper;
        break;
      case 'zamalek_shop':
        label = t.interactables.zamalek_shop;
        icon = <ShoppingBag size={16} />;
        break;
      case 'staircase_street_door':
        label = t.interactables.staircase_street_door;
        icon = <Footprints size={16} />;
        break;
      case 'staircase_apt_door':
        label = t.interactables.staircase_apt_door;
        icon = <Building2 size={16} />;
        break;
      case 'apt_exit_door':
        label = t.interactables.apt_exit_door;
        icon = <Footprints size={16} />;
        break;
      case 'apt_bed':
        label = isNight ? t.interactables.apt_bed_sleep : t.interactables.apt_bed_rest;
        icon = isNight ? <Moon size={16} /> : <BedDouble size={16} />;
        highlight = isNight;
        break;
      case 'apt_newspaper_table':
        label = t.interactables.apt_newspaper_table;
        icon = <Newspaper size={16} />;
        highlight = hasUnreadPaper;
        break;
      default:
        icon = <Clock size={16} />;
        break;
    }

    return (
      <button
        type="button"
        className={`interact-prompt ${highlight ? 'interact-prompt-highlight' : ''}`}
        onClick={() => controller?.triggerInteract()}
      >
        <span className="interact-keycap" aria-hidden="true">
          E
        </span>
        {icon}
        <span>{label}</span>
      </button>
    );
  };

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
            <span>{t.locations[location]}</span>
            <span aria-hidden="true"> · </span>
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
          {location === 'apartment' && !worldLocked && (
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
          )}

          <button type="button" className="btn-chip" onClick={openSaves}>
            <Save size={14} />
            <span>{t.actions.openSaves}</span>
          </button>

          <button type="button" className="btn-chip" onClick={openSettings}>
            <Settings size={14} />
            <span>{t.actions.openSettings}</span>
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

      {location === 'apartment' && furnishMode && !worldLocked && (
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
        {!worldLocked ? (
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
        ) : (
          <div />
        )}

        {!worldLocked && !furnishMode && nearbyInteractableId && (
          <div className="interact-prompt-wrap">
            {renderInteractablePrompt(nearbyInteractableId)}
          </div>
        )}

        {!worldLocked && (
          <p className="hud-hint">
            {location === 'street'
              ? t.hints.street
              : location === 'staircase'
                ? t.hints.staircase
                : furnishMode
                  ? t.hints.furnish
                  : t.hints.apartment}
          </p>
        )}
      </footer>
    </div>
  );
}
