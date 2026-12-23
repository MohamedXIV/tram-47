import strings from '../../content/i18n/strings.json';
import {
  getInquirablePlacesForPlayer,
  knowsFact,
  resolveSpeakerDisplayName,
} from '../sim/knowledge';
import { SOCIAL_TIER_META } from '../sim/social';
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
    introduceSelfToCurrentNpc,
  } = useGameStore();

  if (!activeDialogue) return null;

  const t = strings[language];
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
  const activityText = activeDialogue.npcActivity?.[language] ?? null;
  const isBusyBrief = activeDialogue.npcAvailability === 'busy_brief';

  const choices = activeDialogue.choices ?? [];
  const hasChoices = choices.length > 0;
  const canStepInk =
    activeDialogue.layer === 'ink' && Boolean(activeDialogue.canContinue);
  const isPool =
    !isPasserby && (!activeDialogue.layer || activeDialogue.layer === 'pool');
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
              <span
                className="expression-pill"
                style={{ marginInlineStart: '0.5rem', fontSize: '0.72rem' }}
              >
                {language === 'ar' ? 'عابر سبيل' : 'Passerby'}
              </span>
            )}
            {!isPasserby && socialTierMeta && (
              <span
                className="expression-pill"
                title={socialTierMeta.toneGuidance[language]}
                style={{ marginInlineStart: '0.5rem', fontSize: '0.72rem' }}
              >
                {socialTierMeta.label[language]}
              </span>
            )}
            {activeDialogue.realizedByByok && (
              <span
                className="expression-pill"
                style={{ marginInlineStart: '0.5rem', fontSize: '0.7rem' }}
              >
                BYOK 1947
              </span>
            )}
          </div>

          {activityText && (
            <div
              className="brand-meta"
              style={{
                fontSize: '0.78rem',
                opacity: 0.85,
                marginBottom: '0.4rem',
              }}
            >
              {isBusyBrief
                ? language === 'ar'
                  ? `مشغول حالياً · ${activityText}`
                  : `Currently busy · ${activityText}`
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
                <div
                  className="banter-choices"
                  style={{ marginBottom: '0.5rem' }}
                >
                  <span
                    className="expression-pill"
                    style={{ alignSelf: 'center', fontSize: '0.72rem' }}
                  >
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
                        {language === 'ar'
                          ? 'عرّف بنفسك'
                          : 'Introduce Yourself'}
                      </button>
                    )}
                    {isPool && (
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
