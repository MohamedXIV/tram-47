import {
  Armchair,
  Award,
  BedDouble,
  Briefcase,
  Building2,
  Bus,
  Clock,
  Footprints,
  Home,
  Languages,
  MessageCircle,
  Moon,
  Newspaper,
  Pause,
  Save,
  Scissors,
  Settings,
  ShoppingBag,
  Store,
  SunMoon,
  TramFront,
  Volume2,
  VolumeX,
} from 'lucide-react';
import strings from '../../content/i18n/strings.json';
import {
  formatClockTime,
  formatPiasters,
  formatShortDate,
  formatWeekday,
  isFridayHoliday,
  TIME_SCALE_OPTIONS,
  toArabicDigits,
} from '../sim/clock';
import { getLocationDef } from '../sim/contentRegistry';
import {
  getInteractableById,
  isWorldInputLocked,
  resolveTruthfulInteractableLabel,
  resolveTruthfulLocationName,
  type NearbyInteractionTarget,
} from '../sim/interactions';
import { resolveNpcInteractLabel } from '../sim/knowledge';
import type { InteractableId, NpcId, TimeScale } from '../sim/types';
import {
  propertyCatalog,
  starterJobsCatalog,
  useGameStore,
} from '../store/gameStore';
import { PlayerPortrait } from './PlayerPortrait';
import type { WorldController } from '../world/worldController';

interface HudProps {
  controller: WorldController | null;
}

function renderInteractableIcon(
  iconKey: string | undefined,
  isNight: boolean
) {
  switch (iconKey) {
    case 'briefcase':
      return <Briefcase size={16} />;
    case 'footprints':
      return <Footprints size={16} />;
    case 'building':
      return <Building2 size={16} />;
    case 'message':
      return <MessageCircle size={16} />;
    case 'newspaper':
      return <Newspaper size={16} />;
    case 'shopping_bag':
      return <ShoppingBag size={16} />;
    case 'store':
      return <Store size={16} />;
    case 'bed':
      return isNight ? <Moon size={16} /> : <BedDouble size={16} />;
    case 'scissors':
      return <Scissors size={16} />;
    case 'tram':
      return <TramFront size={16} />;
    case 'bus':
      return <Bus size={16} />;
    default:
      return <Clock size={16} />;
  }
}

export function Hud({ controller }: HudProps) {
  const {
    language,
    visualMode,
    soundMuted,
    location,
    propertyPortfolio,
    nearbyInteractableId,
    nearbyPasserby,
    nearbyTargets,
    day,
    minuteOfDay,
    timeScale,
    timeSlot,
    energy,
    piasters,
    rentOverdue,
    activeJobId,
    workedDay,
    lastReadPaperDay,
    knowledgeLedger,
    pensionPaidUntilDay,
    invitedNpcHomeIds,
    activeDialogue,
    pendingProactivePrompt,
    newspaperOpen,
    officeOpen,
    shopOpen,
    shopfrontOpen,
    savesOpen,
    settingsOpen,
    mainMenuOpen,
    creationStudioOpen,
    barberSalonOpen,
    characterCreationOpen,
    rankSheetOpen,
    transitMapOpen,
    furnishMode,
    selectedFurnitureId,
    furniture,
    setTimeScale,
    toggleLanguage,
    toggleVisualMode,
    toggleSoundMuted,
    openSaves,
    openSettings,
    openMainMenu,
    openRankSheet,
    getPlayerRuleSnapshot,
    toggleFurnishMode,
    selectFurniture,
    respondToProactivePrompt,
    dismissProactivePrompt,
  } = useGameStore();

  const t = strings[language];
  const isAr = language === 'ar';
  const isNight = timeSlot === 'night';
  const isFriday = isFridayHoliday(day);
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
    creationStudioOpen,
    barberSalonOpen,
    characterCreationOpen,
    rankSheetOpen,
    transitMapOpen,
  });
  const ruleSnapshot = getPlayerRuleSnapshot();
  const effectiveTitle = ruleSnapshot.effectiveTitle;

  const activeJob = activeJobId
    ? starterJobsCatalog.find((j) => j.id === activeJobId)
    : undefined;

  const dayText = isAr ? toArabicDigits(day) : String(day);
  const weekdayText = formatWeekday(day, language);
  const clockText = formatClockTime(minuteOfDay, language);
  const clampedEnergy = Math.max(0, Math.min(100, Math.round(energy)));
  const energyText = isAr ? toArabicDigits(clampedEnergy) : String(clampedEnergy);
  const energyTone =
    clampedEnergy >= 60
      ? 'energy-high'
      : clampedEnergy >= 30
        ? 'energy-mid'
        : 'energy-low';

  const getSpeedLabel = (scale: TimeScale): string => {
    if (scale === 1) return t.hud.speed1x;
    if (scale === 2) return t.hud.speed2x;
    if (scale === 3) return t.hud.speed3x;
    return t.hud.pauseClock;
  };

  const renderInteractablePrompt = (
    id: InteractableId,
    slotIndex: 0 | 1
  ) => {
    const def = getInteractableById(id, furniture, timeSlot, day, minuteOfDay);
    const i18nInteractables = t.interactables as Record<string, string | undefined>;
    let label =
      (def
        ? resolveTruthfulInteractableLabel({
            interactable: def,
            language,
            portfolio: propertyPortfolio,
            propertyCatalog,
            day,
            pensionPaidUntilDay,
            invitedNpcHomeIds,
          })
        : undefined) ??
      i18nInteractables[id] ??
      String(id);
    let highlight = false;
    const action = def?.action;

    if (action?.type === 'talk_npc') {
      label = resolveNpcInteractLabel(action.npcId as NpcId, language, knowledgeLedger);
    } else if (action?.type === 'transit_work') {
      label = canGoToWork
        ? t.interactables.tram_stop_work
        : t.interactables.tram_stop;
      highlight = canGoToWork;
    } else if (action?.type === 'open_transit_map') {
      highlight = canGoToWork;
    } else if (
      (action?.type === 'open_modal' && action.modal === 'newspaper') ||
      (action?.type === 'venue_access' && action.fallbackModal === 'newspaper')
    ) {
      highlight = hasUnreadPaper;
    } else if (action?.type === 'sleep_rest') {
      label = isNight
        ? t.interactables.apt_bed_sleep
        : t.interactables.apt_bed_rest;
      highlight = isNight;
    }

    const icon = renderInteractableIcon(
      def?.iconKey ??
        (action?.type === 'open_transit_map'
          ? 'tram'
          : def?.kind === 'npc'
            ? 'message'
            : undefined),
      isNight
    );

    const keycap = slotIndex === 0 ? 'E' : 'F';
    const isSecondary = slotIndex === 1;

    return (
      <button
        key={`interact_${id}_${slotIndex}`}
        type="button"
        className={`interact-prompt ${
          highlight && !isSecondary ? 'interact-prompt-highlight' : ''
        } ${isSecondary ? 'interact-prompt-secondary' : ''}`}
        onClick={() => controller?.triggerInteract(slotIndex)}
      >
        <span
          className={`interact-keycap ${
            isSecondary ? 'interact-keycap-secondary' : ''
          }`}
          aria-hidden="true"
        >
          {keycap}
        </span>
        {icon}
        <span>{label}</span>
      </button>
    );
  };

  const renderNearbyTargetPrompt = (
    target: NearbyInteractionTarget,
    slotIndex: 0 | 1
  ) => {
    if (target.kind === 'interactable') {
      return renderInteractablePrompt(target.id, slotIndex);
    }
    const keycap = slotIndex === 0 ? 'E' : 'F';
    const isSecondary = slotIndex === 1;
    return (
      <button
        key={`passerby_${target.actor.id}_${slotIndex}`}
        type="button"
        className={`interact-prompt ${
          isSecondary ? 'interact-prompt-secondary' : ''
        }`}
        onClick={() => controller?.triggerInteract(slotIndex)}
      >
        <span
          className={`interact-keycap ${
            isSecondary ? 'interact-keycap-secondary' : ''
          }`}
          aria-hidden="true"
        >
          {keycap}
        </span>
        <MessageCircle size={16} />
        <span>
          {`${t.hud.askPasserbyPrefix} ${target.actor.identity.observableDescriptor[language]}`}
        </span>
      </button>
    );
  };

  const effectiveNearbyTargets: NearbyInteractionTarget[] =
    nearbyTargets.length > 0
      ? nearbyTargets.slice(0, 2)
      : nearbyInteractableId
        ? [
            {
              kind: 'interactable',
              id: nearbyInteractableId,
              distance: 0,
              isNpc: false,
            },
          ]
        : nearbyPasserby
          ? [
              {
                kind: 'passerby',
                actor: nearbyPasserby,
                distance: 0,
                isNpc: true,
              },
            ]
          : [];

  const locDef = getLocationDef(location);
  const canFurnish = Boolean(locDef?.canFurnish);
  const locationLabel = resolveTruthfulLocationName({
    locationId: location,
    language,
    portfolio: propertyPortfolio,
    propertyCatalog,
  });

  // Never spoil hidden romantic feelings in proactive callouts
  const proactiveKicker =
    pendingProactivePrompt?.reason === 'rumor'
      ? t.dialogue.proactiveKickerRumor
      : pendingProactivePrompt?.reason === 'shop_welcome'
        ? isAr
          ? 'ترحيب في المكان'
          : 'Warm Welcome'
        : pendingProactivePrompt?.reason === 'milestone_congrats'
          ? isAr
            ? 'تهنئة ودودة'
            : 'Congratulations'
          : pendingProactivePrompt?.reason === 'memory_followup'
            ? isAr
              ? 'متابعة حديث سابق'
              : 'Following Up'
            : t.dialogue.proactiveKickerCheckin;
  const isProactiveApproaching =
    pendingProactivePrompt?.approachState === 'approaching';

  if (mainMenuOpen) return null;

  return (
    <div className="hud-layer">
      <header className="hud-top">
        <div className="hud-brand">
          <button
            type="button"
            className="hud-portrait-btn"
            onClick={openRankSheet}
            title={t.hud.portraitTooltip}
            aria-label={t.hud.portraitTooltip}
          >
            <PlayerPortrait visuals={ruleSnapshot.resolvedVisuals} size="sm" />
          </button>
          <div className="hud-brand-copy">
            <div className="brand-row">
              <span className="brand-title">{t.gameTitle}</span>
              <span className="brand-sep" aria-hidden="true">
                ·
              </span>
              <span className="brand-meta tabular-nums">
                {weekdayText} · {t.hud.dayLabel} {dayText} ({formatShortDate(day, language)})
              </span>
              <span className="hud-clock-pill tabular-nums">
                <Clock size={12} />
                <span>{clockText}</span>
              </span>
              {isFriday && (
                <span className="hud-holiday-badge">{t.hud.fridayHoliday}</span>
              )}
              <div
                className="hud-clock-speed-group"
                role="group"
                aria-label={t.hud.pauseClock}
              >
                {TIME_SCALE_OPTIONS.map((scale) => (
                  <button
                    key={scale}
                    type="button"
                    className={`hud-speed-btn ${
                      timeScale === scale ? 'hud-speed-btn-active' : ''
                    }`}
                    onClick={() => setTimeScale(scale)}
                    aria-pressed={timeScale === scale}
                    title={getSpeedLabel(scale)}
                  >
                    {scale === 0 ? <Pause size={11} /> : getSpeedLabel(scale)}
                  </button>
                ))}
              </div>
            </div>
            <div className="brand-meta hud-meta-row tabular-nums">
              <span>{locationLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{t.timeSlots[timeSlot]}</span>
              <span aria-hidden="true">·</span>
              <span>{formatPiasters(piasters, language)}</span>
              <span aria-hidden="true">·</span>
              <span className="hud-energy-wrap">
                <span>
                  {t.hud.energyLabel} {energyText}%
                </span>
                <span className="hud-energy-bar" aria-hidden="true">
                  <span
                    className={`hud-energy-fill ${energyTone}`}
                    style={{ width: `${clampedEnergy}%` }}
                  />
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {activeJob ? activeJob.title[language] : t.hud.unemployedLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="hud-title-badge">{effectiveTitle.label[language]}</span>
              {rentOverdue && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="meta-rent-due">{t.hud.rentDueBanner}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <nav className="hud-controls" aria-label="Game controls">
          <div className="hud-control-group">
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
              <span>{t.hud.dossierBtn}</span>
            </button>

            <span className="hud-controls-sep" aria-hidden="true" />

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
              className="btn-chip hud-btn-icon-only"
              onClick={toggleSoundMuted}
              aria-label={soundMuted ? t.actions.unmuteSound : t.actions.muteSound}
              title={soundMuted ? t.actions.unmuteSound : t.actions.muteSound}
            >
              {soundMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>

            <button
              type="button"
              className="btn-chip hud-btn-icon-only"
              onClick={toggleVisualMode}
              aria-label={
                visualMode === 'monochrome'
                  ? t.visualMode.monochrome
                  : t.visualMode.color
              }
              title={
                visualMode === 'monochrome'
                  ? t.visualMode.monochrome
                  : t.visualMode.color
              }
            >
              <SunMoon size={14} />
            </button>

            <button
              type="button"
              className="btn-chip"
              onClick={toggleLanguage}
            >
              <Languages size={14} />
              <span>{t.actions.switchLang}</span>
            </button>

            <button type="button" className="btn-chip" onClick={openMainMenu}>
              <Home size={14} />
              <span>{t.hud.menuBtn}</span>
            </button>
          </div>
        </nav>
      </header>

      {!worldLocked && pendingProactivePrompt && (
        <aside
          className="proactive-callout"
          role="status"
          aria-live="polite"
        >
          <div className="proactive-callout-copy">
            <span className="proactive-callout-kicker">{proactiveKicker}</span>
            <span className="proactive-callout-text">
              {pendingProactivePrompt.callout[language]}
            </span>
          </div>
          <div className="proactive-callout-actions">
            {isProactiveApproaching ? (
              <span className="btn-chip">
                {isAr ? 'يقترب نحوك…' : 'Walking over…'}
              </span>
            ) : (
              <button
                type="button"
                className="btn-primary"
                onClick={() => respondToProactivePrompt()}
              >
                {t.dialogue.proactiveAnswer}
              </button>
            )}
            <button
              type="button"
              className="btn-secondary"
              onClick={() => dismissProactivePrompt()}
            >
              {t.dialogue.proactiveDismiss}
            </button>
          </div>
        </aside>
      )}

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
              {(t.furniture as Record<string, string | undefined>)[item.id] ?? item.id}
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

        {!worldLocked && !furnishMode && effectiveNearbyTargets.length > 0 && (
          <div className="interact-prompt-wrap">
            {effectiveNearbyTargets.map((target, idx) =>
              renderNearbyTargetPrompt(target, idx === 0 ? 0 : 1)
            )}
          </div>
        )}
      </footer>
    </div>
  );
}
