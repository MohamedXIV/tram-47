import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, RotateCcw, Stamp, X } from 'lucide-react';
import strings from '../../content/i18n/strings.json';
import { formatPiasters, toArabicDigits } from '../sim/clock';
import {
  computeShiftSummary,
  evaluateDossierDecision,
  selectShiftDossiers,
  selectShiftInterruption,
} from '../sim/office';
import type { DossierDecision, OfficeBanterChoice } from '../sim/types';
import {
  officeContent,
  starterJobsCatalog,
  useGameStore,
} from '../store/gameStore';

type OfficeStage = 'dossier' | 'banter' | 'summary';

function OfficePortraitSvg({ speakerId }: { speakerId: string }) {
  const isBoss = speakerId === 'boss_shawky';
  return (
    <svg viewBox="0 0 120 140" className="portrait-svg" aria-hidden="true">
      <rect width="120" height="140" fill="#211b17" rx="6" />
      <ellipse cx="60" cy="128" rx="44" ry="26" fill={isBoss ? '#2c303a' : '#4a3f34'} />
      <polygon points="50,102 70,102 60,126" fill="#f3ede2" />
      {isBoss ? (
        <rect x="57" y="106" width="6" height="22" fill="#8b1e24" />
      ) : (
        <rect x="57" y="106" width="6" height="20" fill="#3a5948" />
      )}
      <circle cx="60" cy="64" r="24" fill="#d5a67e" />
      {isBoss ? (
        <>
          <polygon points="36,46 84,46 78,18 42,18" fill="#8b1e24" />
          <line x1="78" y1="22" x2="86" y2="44" stroke="#181512" strokeWidth="3" />
          <circle cx="51" cy="60" r="6" fill="none" stroke="#1f1a16" strokeWidth="2" />
          <circle cx="69" cy="60" r="6" fill="none" stroke="#1f1a16" strokeWidth="2" />
          <line x1="57" y1="60" x2="63" y2="60" stroke="#1f1a16" strokeWidth="2" />
          <circle cx="51" cy="60" r="2.2" fill="#1b1613" />
          <circle cx="69" cy="60" r="2.2" fill="#1b1613" />
          <path d="M46 72 Q60 66 74 72 Q60 76 46 72" fill="#2e2420" />
        </>
      ) : (
        <>
          <path d="M36 56 Q60 32 84 56 L82 46 Q60 28 38 46 Z" fill="#2a221d" />
          <circle cx="51" cy="61" r="2.6" fill="#1b1613" />
          <circle cx="69" cy="61" r="2.6" fill="#1b1613" />
          <path d="M48 72 Q60 79 72 72" fill="none" stroke="#2e2420" strokeWidth="3" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

export function OfficeDeskOverlay() {
  const {
    officeOpen,
    language,
    visualMode,
    day,
    activeJobId,
    closeOffice,
    completeOfficeShift,
  } = useGameStore();

  const [stage, setStage] = useState<OfficeStage>('dossier');
  const [dossierIdx, setDossierIdx] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [currentDecision, setCurrentDecision] = useState<DossierDecision | null>(null);
  const [lastWasCorrect, setLastWasCorrect] = useState<boolean | null>(null);
  const [banterDone, setBanterDone] = useState(false);
  const [selectedBanter, setSelectedBanter] = useState<OfficeBanterChoice | null>(null);

  const job = useMemo(
    () => starterJobsCatalog.find((j) => j.id === activeJobId) ?? null,
    [activeJobId]
  );

  const dossiers = useMemo(
    () =>
      job ? selectShiftDossiers(officeContent.dossiers, job.id, day) : [],
    [job, day]
  );

  const interruption = useMemo(
    () => selectShiftInterruption(officeContent.interruptions, day),
    [day]
  );

  useEffect(() => {
    if (!officeOpen) return;
    setStage('dossier');
    setDossierIdx(0);
    setCorrectCount(0);
    setCurrentDecision(null);
    setLastWasCorrect(null);
    setBanterDone(false);
    setSelectedBanter(null);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeOffice();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [officeOpen, closeOffice]);

  if (!officeOpen || !job || dossiers.length === 0) return null;

  const t = strings[language];
  const isAr = language === 'ar';
  const currentDossier = dossiers[dossierIdx];
  const fmtNum = (n: number) => (isAr ? toArabicDigits(n) : String(n));

  function handleDecision(decision: DossierDecision) {
    if (currentDecision || !currentDossier) return;
    const isCorrect = evaluateDossierDecision(currentDossier, decision);
    setCurrentDecision(decision);
    setLastWasCorrect(isCorrect);
    if (isCorrect) {
      setCorrectCount((c) => c + 1);
    }
  }

  function handleNext() {
    const nextIdx = dossierIdx + 1;
    // Trigger classic mid-shift comedy interruption halfway through the stack
    if (nextIdx === 2 && interruption && !banterDone) {
      setStage('banter');
      return;
    }
    if (nextIdx >= dossiers.length) {
      setStage('summary');
      return;
    }
    setDossierIdx(nextIdx);
    setCurrentDecision(null);
    setLastWasCorrect(null);
  }

  function handleBanterChoice(choice: OfficeBanterChoice) {
    setSelectedBanter(choice);
  }

  function handleContinueAfterBanter() {
    setBanterDone(true);
    setDossierIdx((i) => i + 1);
    setCurrentDecision(null);
    setLastWasCorrect(null);
    setStage('dossier');
  }

  const summary = computeShiftSummary({
    job,
    correctCount,
    totalDossiers: dossiers.length,
    banterChoice: selectedBanter,
  });

  const speakerInfo = interruption
    ? officeContent.speakers[interruption.speakerId]
    : undefined;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t.office.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) closeOffice();
      }}
    >
      <section
        className={`office-desk-shell ${
          visualMode === 'monochrome' ? 'paper-monochrome' : ''
        }`}
        dir={isAr ? 'rtl' : 'ltr'}
      >
        <header className="office-topbar">
          <div>
            <h2 className="office-title">{job.employer[language]}</h2>
            <p className="office-meta tabular-nums">
              <span>{job.title[language]}</span>
              <span aria-hidden="true"> · </span>
              <span>{job.officeDistrict[language]}</span>
              <span aria-hidden="true"> · </span>
              <span>
                {t.office.dossierProgress} {fmtNum(Math.min(dossierIdx + 1, dossiers.length))} /{' '}
                {fmtNum(dossiers.length)}
              </span>
            </p>
          </div>
          <button
            type="button"
            className="btn-chip"
            onClick={closeOffice}
            aria-label={t.actions.close}
          >
            <X size={16} />
            <span>{t.actions.close}</span>
          </button>
        </header>

        {stage === 'dossier' && currentDossier && (
          <div className="desk-workspace">
            <article className="dossier-sheet">
              <div className="dossier-header-line">
                <span className="tabular-nums">
                  {t.office.refLabel}: {currentDossier.refCode}
                </span>
                <span>
                  {t.office.fromLabel}: {currentDossier.sender[language]}
                </span>
              </div>

              <h3 className="dossier-title">{currentDossier.title[language]}</h3>
              <p className="dossier-body">{currentDossier.body[language]}</p>

              {currentDecision && (
                <div
                  className={`dossier-stamp ${
                    currentDecision === 'approve'
                      ? 'stamp-approve'
                      : 'stamp-reject'
                  }`}
                >
                  <Stamp size={16} />
                  <span>{currentDossier.stampLabel[language]}</span>
                </div>
              )}

              {currentDecision && (
                <div
                  className={`dossier-feedback ${
                    lastWasCorrect ? 'feedback-good' : 'feedback-warn'
                  }`}
                  aria-live="polite"
                >
                  <strong>
                    {lastWasCorrect
                      ? t.office.correctFeedback
                      : t.office.wrongFeedback}
                  </strong>{' '}
                  <span>{currentDossier.reason[language]}</span>
                </div>
              )}
            </article>

            <div className="desk-actions">
              {!currentDecision ? (
                <>
                  <button
                    type="button"
                    className="stamp-btn btn-approve"
                    onClick={() => handleDecision('approve')}
                  >
                    <Check size={16} />
                    <span>{t.office.stampApprove}</span>
                  </button>
                  <button
                    type="button"
                    className="stamp-btn btn-reject"
                    onClick={() => handleDecision('reject')}
                  >
                    <RotateCcw size={16} />
                    <span>{t.office.stampReject}</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="paper-btn-primary"
                  onClick={handleNext}
                >
                  <span>{t.office.nextDossier}</span>
                  {isAr ? <ArrowLeft size={16} /> : <ArrowRight size={16} />}
                </button>
              )}
            </div>
          </div>
        )}

        {stage === 'banter' && interruption && (
          <div className="office-banter-card">
            <div className="portrait-frame">
              <OfficePortraitSvg speakerId={interruption.speakerId} />
              <span className="expression-pill">
                {speakerInfo?.title[language] ?? ''}
              </span>
            </div>

            <div className="dialogue-body">
              <div className="dialogue-speaker">
                {speakerInfo?.name[language] ?? interruption.speakerId}
              </div>
              <p className="dialogue-text">
                {selectedBanter
                  ? selectedBanter.reply[language]
                  : interruption.line[language]}
              </p>

              <div className="banter-choices">
                {!selectedBanter ? (
                  interruption.choices.map((choice) => (
                    <button
                      key={choice.id}
                      type="button"
                      className="btn-chip"
                      onClick={() => handleBanterChoice(choice)}
                    >
                      {choice.label[language]}
                    </button>
                  ))
                ) : (
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={handleContinueAfterBanter}
                  >
                    <span>{t.actions.closeDialogue}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {stage === 'summary' && (
          <div className="office-summary-sheet">
            <h3 className="summary-heading">{t.office.summaryTitle}</h3>
            <dl className="summary-ledger tabular-nums">
              <div>
                <dt>{t.office.correctSummary}</dt>
                <dd>
                  {fmtNum(summary.correctCount)} / {fmtNum(summary.totalDossiers)}
                </dd>
              </div>
              <div>
                <dt>{t.office.baseWage}</dt>
                <dd>{formatPiasters(summary.baseWagePiasters, language)}</dd>
              </div>
              <div>
                <dt>{t.office.accuracyBonus}</dt>
                <dd>+{formatPiasters(summary.accuracyBonusPiasters, language)}</dd>
              </div>
              <div>
                <dt>{t.office.banterBonus}</dt>
                <dd>+{formatPiasters(summary.banterBonusPiasters, language)}</dd>
              </div>
              <div className="summary-total">
                <dt>{t.office.totalEarned}</dt>
                <dd>{formatPiasters(summary.totalEarnedPiasters, language)}</dd>
              </div>
            </dl>
            <div className="summary-actions">
              <button
                type="button"
                className="paper-btn-primary"
                onClick={() => completeOfficeShift(summary)}
              >
                {t.office.collectAndReturn}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
