import strings from '../../content/i18n/strings.json';
import { useGameStore } from '../store/gameStore';

export function DialogueOverlay() {
  const {
    language,
    activeDialogue,
    closeDialogue,
    continueDialogue,
    selectDialogueChoice,
  } = useGameStore();

  if (!activeDialogue) return null;

  const t = strings[language];
  const speakerName =
    t.speakers[activeDialogue.speakerId as keyof typeof t.speakers] ??
    activeDialogue.speakerId;
  const expressionLabel =
    t.expressions[activeDialogue.expression as keyof typeof t.expressions] ??
    activeDialogue.expression;

  const choices = activeDialogue.choices ?? [];
  const hasChoices = choices.length > 0;
  const canStepInk =
    activeDialogue.layer === 'ink' && Boolean(activeDialogue.canContinue);
  const isPool = !activeDialogue.layer || activeDialogue.layer === 'pool';

  return (
    <div className="dialogue-backdrop" role="dialog" aria-live="polite">
      <div className="dialogue-card">
        <div className="portrait-frame" aria-hidden="true">
          <svg viewBox="0 0 120 140" className="portrait-svg">
            <rect width="120" height="140" fill="#231f1b" rx="6" />
            <ellipse cx="60" cy="128" rx="42" ry="26" fill="#3f352e" />
            <circle cx="60" cy="64" r="24" fill="#c9976f" />
            <ellipse cx="60" cy="39" rx="28" ry="15" fill="#efe8da" />
            <rect x="48" y="29" width="24" height="8" fill="#8b1e24" rx="2" />
            <circle cx="51" cy="60" r="2.6" fill="#1e1916" />
            <circle cx="69" cy="60" r="2.6" fill="#1e1916" />
            <rect x="46" y="71" width="28" height="5" rx="2.5" fill="#e5e0d8" />
          </svg>
          <span className="expression-pill">{expressionLabel}</span>
        </div>

        <div className="dialogue-body">
          <div className="dialogue-speaker">{speakerName}</div>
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
          )}
        </div>
      </div>
    </div>
  );
}
