import strings from '../../content/i18n/strings.json';
import {
  getInquirablePlacesForPlayer,
  resolveSpeakerDisplayName,
} from '../sim/knowledge';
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
  } = useGameStore();

  if (!activeDialogue) return null;

  const t = strings[language];
  const speakerName = resolveSpeakerDisplayName(
    activeDialogue.speakerId,
    language,
    knowledgeLedger
  );
  const expressionLabel =
    t.expressions[activeDialogue.expression as keyof typeof t.expressions] ??
    activeDialogue.expression;

  const choices = activeDialogue.choices ?? [];
  const hasChoices = choices.length > 0;
  const canStepInk =
    activeDialogue.layer === 'ink' && Boolean(activeDialogue.canContinue);
  const isPool = !activeDialogue.layer || activeDialogue.layer === 'pool';
  const inquirablePlaces = getInquirablePlacesForPlayer(knowledgeLedger);

  return (
    <div className="dialogue-backdrop" role="dialog" aria-live="polite">
      <div className="dialogue-card">
        <div className="portrait-frame" aria-hidden="true">
          <CharacterPortrait
            speakerId={activeDialogue.speakerId}
            expression={activeDialogue.expression}
          />
          <span className="expression-pill">{expressionLabel}</span>
        </div>

        <div className="dialogue-body">
          <div className="dialogue-speaker">
            <span>{speakerName}</span>
            {activeDialogue.realizedByByok && (
              <span
                className="expression-pill"
                style={{ marginInlineStart: '0.5rem', fontSize: '0.7rem' }}
              >
                BYOK 1947
              </span>
            )}
          </div>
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
