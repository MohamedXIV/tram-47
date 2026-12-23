import {
  Armchair,
  Award,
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
  Store,
  SunMoon,
  Home,
  Scissors,
  Volume2,
  VolumeX,
} from 'lucide-react';
import strings from '../../content/i18n/strings.json';
import {
  formatPiasters,
  formatShortDate,
  toArabicDigits,
} from '../sim/clock';
import { isWorldInputLocked } from '../sim/interactions';
import { resolveNpcInteractLabel } from '../sim/knowledge';
import type { InteractableId, NpcId } from '../sim/types';
import { starterJobsCatalog, useGameStore } from '../store/gameStore';
import { PlayerPortrait } from './PlayerPortrait';
import type { WorldController } from '../world/worldController';

interface HudProps {
  controller: WorldController | null;
}

export function Hud({ controller }: HudProps) {
  const {
    language,
    visualMode,
    soundMuted,
    location,
    nearbyInteractableId,
    nearbyPasserby,
    day,
    timeSlot,
    energy,
    piasters,
    rentOverdue,
    activeJobId,
    workedDay,
    lastReadPaperDay,
    knowledgeLedger,
    activeDialogue,
    newspaperOpen,
    officeOpen,
    shopOpen,
    shopfrontOpen,
    savesOpen,
    settingsOpen,
    mainMenuOpen,
    barberSalonOpen,
    characterCreationOpen,
    rankSheetOpen,
    furnishMode,
    selectedFurnitureId,
    furniture,
    toggleLanguage,
    toggleVisualMode,
    toggleSoundMuted,
    openSaves,
    openSettings,
    openMainMenu,
    openBarberSalon,
    openRankSheet,
    getPlayerRuleSnapshot,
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
    shopfrontOpen,
    savesOpen,
    settingsOpen,
    mainMenuOpen,
    barberSalonOpen,
    characterCreationOpen,
    rankSheetOpen,
  });
  const ruleSnapshot = getPlayerRuleSnapshot();
  const effectiveTitle = ruleSnapshot.effectiveTitle;

  const activeJob = activeJobId
    ? starterJobsCatalog.find((j) => j.id === activeJobId)
    : undefined;

  const dayText = isAr ? toArabicDigits(day) : String(day);
  const energyText = isAr ? toArabicDigits(energy) : String(energy);

  const renderInteractablePrompt = (id: InteractableId) => {
    let label =
      t.interactables[id as keyof typeof t.interactables] ?? String(id);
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
      case 'hara_tram_gate':
      case 'street_to_hara_gate':
      case 'villa_street_gate':
        icon = <Footprints size={16} />;
        break;
      case 'hara_room_door':
      case 'building_door':
      case 'staircase_apt_door':
      case 'villa_salon_door':
        icon = <Building2 size={16} />;
        break;
      case 'moallem_abdo':
      case 'umm_ibrahim':
      case 'amm_hassan':
      case 'madame_amina':
      case 'nadia':
        label = resolveNpcInteractLabel(id as NpcId, language, knowledgeLedger);
        icon = <MessageCircle size={16} />;
        break;
      case 'hara_news_board':
      case 'hara_newspaper_crate':
      case 'newspaper_stand':
      case 'apt_newspaper_table':
      case 'villa_newspaper_desk':
        icon = <Newspaper size={16} />;
        highlight = hasUnreadPaper;
        break;
      case 'zamalek_shop':
        icon = <ShoppingBag size={16} />;
        break;
      case 'neighborhood_shopfront':
        icon = <Store size={16} />;
        break;
      case 'staircase_street_door':
      case 'apt_exit_door':
      case 'hara_exit_door':
      case 'villa_exit_door':
        icon = <Footprints size={16} />;
        break;
      case 'hara_bed':
      case 'apt_bed':
      case 'villa_bed':
        label = isNight
          ? t.interactables.apt_bed_sleep
          : t.interactables.apt_bed_rest;
        icon = isNight ? <Moon size={16} /> : <BedDouble size={16} />;
        highlight = isNight;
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

  const canFurnish = location === 'apartment';

  if (mainMenuOpen) return null;

  return (
    <div className="hud-layer">
      <header className="hud-top">
        <div className="hud-brand" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className="hud-portrait-btn"
            onClick={openRankSheet}
            title={language === 'ar' ? 'ملف الشخصية والمظهر' : 'Character Dossier & Wardrobe'}
          >
            <PlayerPortrait visuals={ruleSnapshot.resolvedVisuals} size="sm" />
          </button>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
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
            <span aria-hidden="true"> · </span>
            <span className="hud-title-badge">{effectiveTitle.label[language]}</span>
            {rentOverdue && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="meta-rent-due">{t.hud.rentDueBanner}</span>
              </>
            )}
          </div>
          </div>
        </div>

        <nav className="hud-controls" aria-label="Game controls">
          {canFurnish && !worldLocked && (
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

          <button type="button" className="btn-chip" onClick={openRankSheet}>
            <Award size={14} />
            <span>{isAr ? 'ملف الشخصية' : 'Dossier'}</span>
          </button>

          <button type="button" className="btn-chip" onClick={openBarberSalon}>
            <Scissors size={14} />
            <span>{isAr ? 'الحلاق والخياط' : 'Barber & Tailor'}</span>
          </button>

          <button type="button" className="btn-chip" onClick={openMainMenu}>
            <Home size={14} />
            <span>{isAr ? 'القائمة' : 'Menu'}</span>
          </button>

          <button type="button" className="btn-chip" onClick={openSaves}>
            <Save size={14} />
            <span>{t.actions.openSaves}</span>
          </button>

          <button type="button" className="btn-chip" onClick={openSettings}>
            <Settings size={14} />
            <span>{t.actions.openSettings}</span>
          </button>

          <button
            type="button"
            className="btn-chip"
            onClick={toggleSoundMuted}
            aria-label={soundMuted ? t.actions.unmuteSound : t.actions.muteSound}
          >
            {soundMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            <span>
              {soundMuted ? t.actions.unmuteSound : t.actions.muteSound}
            </span>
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

      {canFurnish && furnishMode && !worldLocked && (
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

        {!worldLocked && !furnishMode && (nearbyInteractableId || nearbyPasserby) && (
          <div className="interact-prompt-wrap">
            {nearbyInteractableId ? (
              renderInteractablePrompt(nearbyInteractableId)
            ) : nearbyPasserby ? (
              <button
                type="button"
                className="interact-prompt"
                onClick={() => controller?.triggerInteract()}
              >
                <span className="interact-keycap" aria-hidden="true">
                  E
                </span>
                <MessageCircle size={16} />
                <span>
                  {isAr
                    ? `اسأل ${nearbyPasserby.identity.observableDescriptor.ar}`
                    : `Ask ${nearbyPasserby.identity.observableDescriptor.en}`}
                </span>
              </button>
            ) : null}
          </div>
        )}
      </footer>
    </div>
  );
}
