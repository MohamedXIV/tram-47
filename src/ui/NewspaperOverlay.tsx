import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import strings from '../../content/i18n/strings.json';
import {
  formatCairoDate,
  formatIssueNumber,
  formatPiasters,
  toArabicDigits,
} from '../sim/clock';
import {
  filterProperties,
  getHolding,
  type PropertyCapabilityFilter,
  summarizeWeeklyPropertyCashflow,
} from '../sim/propertyMarket';
import { getFamousBarbersWithAds } from '../sim/wardrobeAndBarbers';
import {
  newspaperContent,
  propertyCatalog,
  starterJobsCatalog,
  useGameStore,
  wardrobeAndBarbersCatalog,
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
    propertyPortfolio,
    closeNewspaper,
    applyForJob,
    payRent,
    leaseProperty,
    buyProperty,
    setPrimaryHome,
    rentOutProperty,
    vacatePropertyTenant,
  } = useGameStore();

  const [propertyFilter, setPropertyFilter] =
    useState<PropertyCapabilityFilter>('all');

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

  const cashflow = summarizeWeeklyPropertyCashflow(
    propertyPortfolio,
    propertyCatalog
  );
  const visibleProperties = filterProperties(propertyCatalog, {
    capability: propertyFilter,
  });

  const filterOptions: { id: PropertyCapabilityFilter; label: string }[] = [
    { id: 'all', label: t.newspaper.filterAll },
    { id: 'residential', label: t.newspaper.filterResidential },
    { id: 'commercial', label: t.newspaper.filterCommercial },
    { id: 'mixed', label: t.newspaper.filterMixed },
  ];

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
            <p className="classified-meta tabular-nums" style={{ marginTop: 6 }}>
              <span>
                {t.newspaper.passiveIncomeLabel}{' '}
                <strong>+{formatPiasters(cashflow.grossRentIncome, language)}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {t.newspaper.weeklyRentLabel}{' '}
                <strong>
                  -{formatPiasters(
                    cashflow.grossRentExpense + cashflow.maintenanceCost,
                    language
                  )}
                </strong>
              </span>
            </p>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              {filterOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={
                    propertyFilter === opt.id
                      ? 'paper-btn-primary'
                      : 'paper-btn-secondary'
                  }
                  onClick={() => setPropertyFilter(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="classifieds-grid">
            {visibleProperties.map((unit) => {
              const holding = getHolding(propertyPortfolio, unit.id);
              const isPrimaryHome =
                propertyPortfolio.primaryResidenceId === unit.id;
              const canLease = piasters >= unit.moveInDepositPiasters;
              const canBuy = piasters >= unit.purchasePricePiasters;
              const typeBadge =
                unit.residential && unit.commercial
                  ? t.newspaper.filterMixed
                  : unit.commercial
                    ? t.newspaper.filterCommercial
                    : t.newspaper.filterResidential;

              return (
                <div
                  key={unit.id}
                  className={`classified-card ${
                    isPrimaryHome || holding ? 'classified-active' : ''
                  }`}
                >
                  <div className="classified-card-top">
                    <span className="classified-district">
                      {unit.district[language]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="classified-employer">{typeBadge}</span>
                  </div>
                  <h4 className="classified-job-title">{unit.name[language]}</h4>
                  <p className="classified-req">{unit.streetAddress[language]}</p>
                  <p className="classified-summary">
                    {unit.description[language]}
                  </p>
                  <p className="classified-meta tabular-nums">
                    <span>
                      {t.newspaper.weeklyRentLabel}{' '}
                      {formatPiasters(unit.weeklyRentPiasters, language)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {t.newspaper.purchasePriceLabel}{' '}
                      {formatPiasters(unit.purchasePricePiasters, language)}
                    </span>
                    {unit.sublet?.eligibleForSublet && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {t.newspaper.subletYieldLabel} +
                          {formatPiasters(
                            unit.sublet.expectedWeeklyRentPiasters,
                            language
                          )}
                        </span>
                      </>
                    )}
                  </p>

                  {holding?.subletTenant && (
                    <p className="classified-req">
                      {t.newspaper.rentedOutToLabel}{' '}
                      {holding.subletTenant.tenantName[language]} (+
                      {formatPiasters(
                        holding.subletTenant.weeklyRentInPiasters,
                        language
                      )}
                      )
                    </p>
                  )}

                  <div
                    className="classified-action-row"
                    style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}
                  >
                    {isPrimaryHome && (
                      <span className="hired-stamp">
                        {t.newspaper.currentResidenceStamp}
                      </span>
                    )}

                    {!holding && (
                      <>
                        <button
                          type="button"
                          className="paper-btn-primary"
                          disabled={!canLease}
                          onClick={() =>
                            leaseProperty(unit.id, Boolean(unit.residential))
                          }
                        >
                          {t.actions.leaseProperty}
                        </button>
                        <button
                          type="button"
                          className="paper-btn-secondary"
                          disabled={!canBuy}
                          onClick={() =>
                            buyProperty(unit.id, Boolean(unit.residential))
                          }
                        >
                          {t.actions.buyProperty}
                        </button>
                      </>
                    )}

                    {holding && holding.tenure === 'leased' && (
                      <button
                        type="button"
                        className="paper-btn-secondary"
                        disabled={!canBuy}
                        onClick={() => buyProperty(unit.id, false)}
                      >
                        {t.actions.buyProperty}
                      </button>
                    )}

                    {holding && unit.residential && !isPrimaryHome && (
                      <button
                        type="button"
                        className="paper-btn-primary"
                        onClick={() => setPrimaryHome(unit.id)}
                      >
                        {t.actions.moveResidence}
                      </button>
                    )}

                    {holding &&
                      !isPrimaryHome &&
                      unit.sublet?.eligibleForSublet &&
                      !holding.subletTenant && (
                        <button
                          type="button"
                          className="paper-btn-secondary"
                          onClick={() => rentOutProperty(unit.id)}
                        >
                          {t.actions.rentOutProperty}
                        </button>
                      )}

                    {holding && holding.subletTenant && (
                      <button
                        type="button"
                        className="paper-btn-secondary"
                        onClick={() => vacatePropertyTenant(unit.id)}
                      >
                        {t.actions.endSublet}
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
              {isAr
                ? 'صالونات المشاهير والخياطون — إعلانات مميزة'
                : 'Famous Cairo Salons & Tailors — Featured Notices'}
            </h3>
            <p className="classifieds-sub">
              {isAr
                ? 'قراءة هذه الإعلانات تفتح لك الحجز لدى هؤلاء الحلاقين عند دخولك صالون حلاقة الأفندية في الشارع.'
                : 'Reading these notices unlocks these celebrated barbers when you walk into Effendiya Gentleman’s Salon on the street.'}
            </p>
          </div>
          <div className="classifieds-grid">
            {getFamousBarbersWithAds(wardrobeAndBarbersCatalog).map((barber) => (
              <div key={barber.id} className="classified-card">
                <div className="classified-card-top">
                  <span className="classified-employer">
                    {barber.newspaperAd?.kicker[language]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="classified-district">
                    {barber.district[language]}
                  </span>
                </div>
                <h4 className="classified-job-title">
                  {barber.newspaperAd?.headline[language]}
                </h4>
                <p className="classified-summary">
                  {barber.newspaperAd?.body[language]}
                </p>
                <div className="classified-action-row">
                  <span className="hired-stamp">
                    {isAr
                      ? 'العنوان: صالون حلاقة الأفندية — شارع الأفندية'
                      : 'Address: Effendiya Gentleman’s Salon — Effendiya Street'}
                  </span>
                </div>
              </div>
            ))}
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
