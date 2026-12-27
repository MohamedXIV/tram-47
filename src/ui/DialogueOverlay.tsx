import { useEffect } from 'react';
import strings from '../../content/i18n/strings.json';
import { evaluateDialogueActionPermissions } from '../sim/dialogueGating';
import {
  getInquirablePlacesForPlayer,
  knowsFact,
  resolveSpeakerDisplayName,
} from '../sim/knowledge';
import { getRelationship } from '../sim/ledgers';
import {
  doesNpcKnowPlayerJob,
  doesNpcKnowPlayerResidence,
} from '../sim/npcMemory';
import { deriveSocialTier } from '../sim/social';
import { useGameStore } from '../store/gameStore';
import { CharacterPortrait } from './CharacterPortrait';
import { useVnTypewriter } from './useVnTypewriter';

export function DialogueOverlay() {
  const {
    language,
    location,
    activeJobId,
    propertyPortfolio,
    relationships,
    knowledgeLedger,
    npcMemories,
    invitedNpcHomeIds,
    activeDialogue,
    closeDialogue,
    continueDialogue,
    selectDialogueChoice,
    askCurrentNpcAboutPlace,
    askCurrentNpcForRumor,
    introduceSelfToCurrentNpc,
    shareJobWithCurrentNpc,
    shareResidenceWithCurrentNpc,
    askCurrentNpcAboutSchedule,
    requestCurrentNpcHomeInvite,
    invokeDialogueService,
  } = useGameStore();

  const choices = activeDialogue?.choices ?? [];
  const hasChoices = choices.length > 0;
  const fullText = activeDialogue ? activeDialogue.text[language] : '';
  const revealKey = activeDialogue
    ? `${activeDialogue.speakerId}:${activeDialogue.lineId}:${language}:${fullText}`
    : 'none';
  const { visibleText, isComplete, skipToEnd } = useVnTypewriter(
    fullText,
    revealKey
  );

  useEffect(() => {
    if (!activeDialogue) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isTextInput) return;

      if (e.code === 'Space' || e.key === ' ') {
        if (!isComplete) {
          e.preventDefault();
          skipToEnd();
        }
        return;
      }
      if (e.key === 'Escape' && !hasChoices) {
        closeDialogue();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDialogue, hasChoices, isComplete, skipToEnd, closeDialogue]);

  if (!activeDialogue) return null;

  const t = strings[language];
  const d = t.dialogue;
  const isPasserby = Boolean(
    activeDialogue.speakerActor &&
      activeDialogue.speakerActor.tier === 'background'
  );
  const speakerName = isPasserby
    ? activeDialogue.speakerActor!.identity.observableDescriptor[language]
    : resolveSpeakerDisplayName(
        activeDialogue.speakerId,
        language,
        knowledgeLedger
      );
  const expressionLabel =
    t.expressions[activeDialogue.expression as keyof typeof t.expressions] ??
    activeDialogue.expression;

  const activityText = activeDialogue.npcActivity?.[language] ?? null;
  const isBusyBrief = activeDialogue.npcAvailability === 'busy_brief';
  const bodyLanguageCue =
    activeDialogue.motionDirective?.bodyLanguageCue?.[language] ?? null;
  const availableServices = activeDialogue.availableServices ?? [];

  const canStepInk =
    activeDialogue.layer === 'ink' && Boolean(activeDialogue.canContinue);

  // Context-inferred wayfinding: strictly excludes currentLocation & visited places
  const inquirablePlaces = getInquirablePlacesForPlayer(knowledgeLedger, {
    currentLocation: location,
    activeJobId,
  });

  const socialTier =
    activeDialogue.socialTier ??
    deriveSocialTier(
      getRelationship(relationships, activeDialogue.speakerId, 'player')
    );

  const knowsPlayerName = knowsFact(
    knowledgeLedger,
    activeDialogue.speakerId,
    'player',
    'name'
  );
  const knowsPlayerJob = doesNpcKnowPlayerJob(
    knowledgeLedger,
    npcMemories,
    activeDialogue.speakerId
  );
  const knowsPlayerResidence = doesNpcKnowPlayerResidence(
    knowledgeLedger,
    npcMemories,
    activeDialogue.speakerId
  );
  const alreadyInvitedToHome =
    Boolean(activeDialogue.alreadyInvitedToHome) ||
    Boolean(
      activeDialogue.npcHomeLocationId &&
        invitedNpcHomeIds.includes(activeDialogue.npcHomeLocationId)
    );

  const perms = evaluateDialogueActionPermissions({
    socialTier,
    isPasserby,
    knowsPlayerName,
    knowsPlayerJob,
    knowsPlayerResidence,
    hasActiveJob: Boolean(activeJobId),
    hasPrimaryResidence: Boolean(propertyPortfolio.primaryResidenceId),
    inquirablePlacesCount: inquirablePlaces.length,
    hasAvailableServices: availableServices.length > 0,
    npcHomeLocationId: activeDialogue.npcHomeLocationId,
    alreadyInvitedToHome,
  });

  const canChatMore =
    perms.canChatMore &&
    (!activeDialogue.layer ||
      activeDialogue.layer === 'pool' ||
      activeDialogue.layer === 'composed');

  const controlsStateClass = isComplete
    ? 'dialogue-controls-ready'
    : 'dialogue-controls-settling';

  return (
    <div className="dialogue-backdrop" role="dialog" aria-live="polite">
      <div className="dialogue-card">
        <div className="portrait-frame" aria-hidden="true">
          <CharacterPortrait
            speakerId={activeDialogue.speakerId}
            expression={activeDialogue.expression}
            archetype={activeDialogue.speakerActor?.appearance.archetype}
            motionDirective={activeDialogue.motionDirective}
          />
          <span className="expression-pill">{expressionLabel}</span>
        </div>

        <div className="dialogue-body">
          <div className="dialogue-speaker">
            <span>{speakerName}</span>
            {isPasserby && (
              <span className="dialogue-badge dialogue-badge-muted">
                {d.passerbyBadge}
              </span>
            )}
            {activeDialogue.rumorId && (
              <span className="dialogue-badge dialogue-badge-rumor">
                {d.rumorBadge}
              </span>
            )}
            {activeDialogue.realizedByByok && (
              <span className="dialogue-badge dialogue-badge-muted">
                BYOK 1947
              </span>
            )}
          </div>

          {activityText && (
            <div className="dialogue-activity">
              {isBusyBrief
                ? `${d.busyPrefix} · ${activityText}`
                : activityText}
            </div>
          )}

          {bodyLanguageCue && (
            <p className="dialogue-body-cue">{bodyLanguageCue}</p>
          )}

          <div
            key={revealKey}
            className={`dialogue-text-stage ${
              isComplete ? 'dialogue-text-complete' : 'dialogue-text-streaming'
            }`}
            onClick={() => {
              if (!isComplete) skipToEnd();
            }}
            title={
              !isComplete
                ? language === 'ar'
                  ? 'اضغط أو Space لإظهار النص كاملاً'
                  : 'Click or press Space to reveal full line'
                : undefined
            }
          >
            <p className="dialogue-text dialogue-text-ghost" aria-hidden="true">
              {fullText}
              <span className="vn-done-caret"> ▾</span>
            </p>
            <p className="dialogue-text dialogue-text-live">
              {visibleText}
              {!isComplete ? (
                <span className="vn-ink-cursor" aria-hidden="true" />
              ) : (
                <span className="vn-done-caret" aria-hidden="true">
                  {' '}
                  ▾
                </span>
              )}
            </p>
          </div>

          {hasChoices ? (
            <div className={`banter-choices ${controlsStateClass}`}>
              {choices.map((choice) => (
                <button
                  key={choice.id}
                  type="button"
                  className="btn-secondary"
                  onClick={() => selectDialogueChoice(choice.index)}
                >
                  {choice.label[language]}
                </button>
              ))}
            </div>
          ) : (
            <div className={controlsStateClass}>
              {perms.canUseServices && !canStepInk && (
                <div className="dialogue-services-bar">
                  <span className="dialogue-services-label">
                    {d.servicesHeading}
                  </span>
                  {availableServices.map((svc) => (
                    <button
                      key={svc.id}
                      type="button"
                      className="btn-secondary dialogue-service-btn"
                      disabled={!svc.available}
                      title={svc.unavailableReason?.[language]}
                      onClick={() => invokeDialogueService(svc)}
                    >
                      <span>{svc.label[language]}</span>
                      {!svc.available && svc.unavailableReason && (
                        <span className="dialogue-service-reason">
                          ({svc.unavailableReason[language]})
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {perms.canAskDirections && !canStepInk && (
                <div className="dialogue-inquiry-bar">
                  <span className="dialogue-inquiry-label">
                    {t.actions.askDirectionsLabel}
                  </span>
                  {inquirablePlaces.map((place) => (
                    <button
                      key={place.id}
                      type="button"
                      className="btn-chip"
                      onClick={() => askCurrentNpcAboutPlace(place.id)}
                    >
                      {place.name[language]}
                    </button>
                  ))}
                </div>
              )}

              <div className="dialogue-actions">
                {canStepInk ? (
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={continueDialogue}
                  >
                    {t.actions.anotherLine}
                  </button>
                ) : (
                  <>
                    {perms.canIntroduceSelf && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => introduceSelfToCurrentNpc()}
                      >
                        {d.introduceSelf}
                      </button>
                    )}
                    {perms.canShareJob && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => shareJobWithCurrentNpc()}
                      >
                        {d.shareJobBtn}
                      </button>
                    )}
                    {perms.canShareResidence && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => shareResidenceWithCurrentNpc()}
                      >
                        {d.shareResidenceBtn}
                      </button>
                    )}
                    {perms.canAskSchedule && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => askCurrentNpcAboutSchedule()}
                      >
                        {d.askScheduleBtn}
                      </button>
                    )}
                    {perms.canAskRumor && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => askCurrentNpcForRumor()}
                      >
                        {d.askRumorBtn}
                      </button>
                    )}
                    {perms.canRequestHomeInvite && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => requestCurrentNpcHomeInvite()}
                      >
                        {d.requestHomeInviteBtn}
                      </button>
                    )}
                    {canChatMore && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={continueDialogue}
                      >
                        {t.actions.anotherLine}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={closeDialogue}
                    >
                      {t.actions.closeDialogue}
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
