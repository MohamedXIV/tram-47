import { useEffect } from 'react';
import { X } from 'lucide-react';
import strings from '../../content/i18n/strings.json';
import {
  formatCairoDate,
  formatIssueNumber,
  formatPiasters,
  toArabicDigits,
} from '../sim/clock';
import { RESIDENCE_REGISTRY } from '../sim/residences';
import {
  newspaperContent,
  starterJobsCatalog,
  useGameStore,
} from '../store/gameStore';

export function NewspaperOverlay() {
  const {
    newspaperOpen,
    language,
    visualMode,
    day,
    flags,
    piasters,
    rentAmountPiasters,
    rentOverdue,
    activeJobId,
    currentResidenceId,
    closeNewspaper,
    applyForJob,
    payRent,
    moveToResidence,
  } = useGameStore();

  useEffect(() => {
    if (!newspaperOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeNewspaper();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [newspaperOpen, closeNewspaper]);

  if (!newspaperOpen) return null;

  const t = strings[language];
  const isAr = language === 'ar';

  const matchingLeads = newspaperContent.leadStories
    .filter((story) => {
      if (!story.requiresFlags || story.requiresFlags.length === 0) return true;
      return story.requiresFlags.every((flag) => flags.includes(flag));
    })
    .sort((a, b) => b.priority - a.priority);

  const lead = matchingLeads[0] ?? newspaperContent.leadStories[0];
  const formattedDate = formatCairoDate(day, language);
  const issueNum = formatIssueNumber(day, language);
  const rentLabel = formatPiasters(rentAmountPiasters, language);
  const savingsLabel = formatPiasters(piasters, language);
  const canPayRent = piasters >= rentAmountPiasters;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={newspaperContent.masthead.title[language]}
      onClick={(e) => {
        if (e.target === e.currentTarget) closeNewspaper();
      }}
    >
      <article
        className={`newsprint-sheet ${
          visualMode === 'monochrome' ? 'paper-monochrome' : ''
        }`}
        dir={isAr ? 'rtl' : 'ltr'}
      >
        <div className="newsprint-topbar">
          <div className="newsprint-meta">
            <span>{formattedDate}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {t.newspaper.issueLabel} {issueNum}
            </span>
            <span aria-hidden="true">·</span>
            <span>{newspaperContent.masthead.editionPrice[language]}</span>
          </div>
          <button
            type="button"
            className="paper-close-btn"
            onClick={closeNewspaper}
            aria-label={t.newspaper.readClosed}
          >
            <X size={16} />
            <span>{t.actions.close}</span>
          </button>
        </div>

        <header className="newsprint-masthead">
          <h1 className="masthead-title">
            {newspaperContent.masthead.title[language]}
          </h1>
          <p className="masthead-motto">
            {newspaperContent.masthead.motto[language]}
          </p>
        </header>

        <div className="newsprint-double-rule" aria-hidden="true" />

        {rentOverdue && (
          <section className="paper-rent-notice" aria-live="polite">
            <div className="rent-notice-copy">
              <strong>{t.newspaper.rentDueNoticeTitle}</strong>
              <span className="tabular-nums">
                {t.newspaper.rentDueNoticeBody} {rentLabel} · {savingsLabel}
              </span>
            </div>
            <button
              type="button"
              className="paper-btn-primary"
              onClick={payRent}
              disabled={!canPayRent}
            >
              {t.actions.payRent}
            </button>
          </section>
        )}

        <div className="newsprint-editorial-grid">
          <section className="lead-column">
            <p className="story-kicker">{lead.kicker[language]}</p>
            <h2 className="lead-headline">{lead.headline[language]}</h2>
            <p className="lead-body">{lead.body[language]}</p>
          </section>

          <aside className="briefs-column">
            <h3 className="column-heading">{t.newspaper.briefsHeading}</h3>
            {newspaperContent.briefs.map((brief) => (
              <div key={brief.id} className="brief-item">
                <h4 className="brief-title">{brief.headline[language]}</h4>
                <p className="brief-text">{brief.text[language]}</p>
              </div>
            ))}
          </aside>
        </div>

        <div className="newsprint-rule" aria-hidden="true" />

        <section className="classifieds-section">
          <div className="classifieds-header">
            <h3 className="classifieds-title">
              {t.newspaper.classifiedsHeading}
            </h3>
            <p className="classifieds-sub">{t.newspaper.classifiedsSub}</p>
          </div>

          <div className="classifieds-grid">
            {starterJobsCatalog.map((job) => {
              const isCurrent = activeJobId === job.id;
              const wageText = formatPiasters(job.dailyWagePiasters, language);
              const commuteText = isAr
                ? toArabicDigits(job.commuteMinutes)
                : String(job.commuteMinutes);
              const energyText = isAr
                ? toArabicDigits(job.energyCost)
                : String(job.energyCost);

              return (
                <div
                  key={job.id}
                  className={`classified-card ${
                    isCurrent ? 'classified-active' : ''
                  }`}
                >
                  <div className="classified-card-top">
                    <span className="classified-employer">
                      {job.employer[language]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="classified-district">
                      {job.officeDistrict[language]}
                    </span>
                  </div>

                  <h4 className="classified-job-title">
                    {job.title[language]}
                  </h4>
                  <p className="classified-summary">{job.summary[language]}</p>

                  <p className="classified-meta tabular-nums">
                    <span>
                      {wageText} {t.newspaper.wageUnit}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {commuteText} {t.newspaper.commuteUnit}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      -{energyText} {t.newspaper.energyUnit}
                    </span>
                  </p>

                  <p className="classified-req">{job.requirements[language]}</p>

                  <div className="classified-action-row">
                    {isCurrent ? (
                      <span className="hired-stamp">
                        {t.newspaper.hiredStamp}
                      </span>
                    ) : (
                      <button
                        type="button"
                        className={
                          activeJobId
                            ? 'paper-btn-secondary'
                            : 'paper-btn-primary'
                        }
                        onClick={() => applyForJob(job.id)}
                      >
                        {activeJobId
                          ? t.actions.switchJob
                          : t.actions.applyJob}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <div className="newsprint-rule" aria-hidden="true" />

        <section className="classifieds-section">
          <div className="classifieds-header">
            <h3 className="classifieds-title">
              {t.newspaper.realEstateHeading}
            </h3>
            <p className="classifieds-sub">{t.newspaper.realEstateSub}</p>
          </div>

          <div className="classifieds-grid">
            {RESIDENCE_REGISTRY.map((res) => {
              const isCurrent = currentResidenceId === res.id;
              const canAfford = piasters >= res.moveInDepositPiasters;
              return (
                <div
                  key={res.id}
                  className={`classified-card ${
                    isCurrent ? 'classified-active' : ''
                  }`}
                >
                  <div className="classified-card-top">
                    <span className="classified-district">
                      {res.district[language]}
                    </span>
                  </div>
                  <h4 className="classified-job-title">{res.name[language]}</h4>
                  <p className="classified-summary">
                    {res.description[language]}
                  </p>
                  <p className="classified-meta tabular-nums">
                    <span>
                      {t.newspaper.weeklyRentLabel}{' '}
                      {formatPiasters(res.weeklyRentPiasters, language)}
                    </span>
                    {res.moveInDepositPiasters > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {t.newspaper.depositLabel}{' '}
                          {formatPiasters(res.moveInDepositPiasters, language)}
                        </span>
                      </>
                    )}
                  </p>
                  <div className="classified-action-row">
                    {isCurrent ? (
                      <span className="hired-stamp">
                        {t.newspaper.currentResidenceStamp}
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="paper-btn-primary"
                        disabled={!canAfford}
                        onClick={() => moveToResidence(res.id)}
                      >
                        {t.actions.moveResidence}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <div className="newsprint-rule" aria-hidden="true" />

        <section className="ads-strip">
          {newspaperContent.ads.map((ad) => (
            <div key={ad.id} className="ad-column">
              <span className="ad-kicker">{ad.category[language]}</span>
              <h4 className="ad-title">{ad.title[language]}</h4>
              <p className="ad-detail">{ad.detail[language]}</p>
            </div>
          ))}
        </section>
      </article>
    </div>
  );
}
