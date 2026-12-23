import { useEffect } from 'react';
import strings from '../../content/i18n/strings.json';
import {
  getInquirablePlacesForPlayer,
  knowsFact,
  resolveSpeakerDisplayName,
} from '../sim/knowledge';
import { CRUSH_STAGE_META, SOCIAL_TIER_META } from '../sim/social';
import { useGameStore } from '../store/gameStore';
import { CharacterPortrait } from './CharacterPortrait';

export function DialogueOverlay() {
  const {
    language,
    knowledgeLedger,
    activeDialogue,
    closeDialogue,
    continueDialogue,
    selectDialogueChoice,
    askCurrentNpcAboutPlace,
    askCurrentNpcForRumor,
    introduceSelfToCurrentNpc,
  } = useGameStore();

  const choices = activeDialogue?.choices ?? [];
  const hasChoices = choices.length > 0;

  useEffect(() => {
    if (!activeDialogue || hasChoices) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDialogue();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDialogue, hasChoices, closeDialogue]);

  if (!activeDialogue) return null;

  const t = strings[language];
  const d = t.dialogue;
  const isPasserby = Boolean(
    activeDialogue.speakerActor && activeDialogue.speakerActor.tier === 'background'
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

  const socialTierMeta = activeDialogue.socialTier
    ? SOCIAL_TIER_META[activeDialogue.socialTier]
    : null;
  const crushMeta =
    activeDialogue.crushStage && activeDialogue.crushStage !== 'none'
      ? CRUSH_STAGE_META[activeDialogue.crushStage]
      : null;
  const activityText = activeDialogue.npcActivity?.[language] ?? null;
  const isBusyBrief = activeDialogue.npcAvailability === 'busy_brief';

  const canStepInk =
    activeDialogue.layer === 'ink' && Boolean(activeDialogue.canContinue);
  const canChatMore =
    !isPasserby &&
    (!activeDialogue.layer ||
      activeDialogue.layer === 'pool' ||
      activeDialogue.layer === 'composed');
  const inquirablePlaces = getInquirablePlacesForPlayer(knowledgeLedger);
  const canIntroduceSelf =
    !isPasserby &&
    !knowsFact(knowledgeLedger, activeDialogue.speakerId, 'player', 'name');

  return (
    <div className="dialogue-backdrop" role="dialog" aria-live="polite">
      <div className="dialogue-card">
        <div className="portrait-frame" aria-hidden="true">
          <CharacterPortrait
            speakerId={activeDialogue.speakerId}
            expression={activeDialogue.expression}
            archetype={activeDialogue.speakerActor?.appearance.archetype}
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
            {!isPasserby && socialTierMeta && (
              <span
                className="dialogue-badge"
                title={socialTierMeta.toneGuidance[language]}
              >
                {socialTierMeta.label[language]}
              </span>
            )}
            {!isPasserby && crushMeta && (
              <span
                className="dialogue-badge dialogue-badge-crush"
                title={crushMeta.toneHint[language]}
              >
                {crushMeta.label[language]}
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

          <p className="dialogue-text">{activeDialogue.text[language]}</p>

          {hasChoices ? (
            <div className="banter-choices">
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
            <>
              {inquirablePlaces.length > 0 && !canStepInk && (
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
                    {canIntroduceSelf && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => introduceSelfToCurrentNpc()}
                      >
                        {d.introduceSelf}
                      </button>
                    )}
                    {!isPasserby && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => askCurrentNpcForRumor()}
                      >
                        {d.askRumorBtn}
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
            </>
          )}
        </div>
      </div>
    </div>
  );
}
