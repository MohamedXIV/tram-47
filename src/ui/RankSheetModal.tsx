import {
  Award,
  Crown,
  HeartHandshake,
  Sparkles,
  TrendingUp,
  UserPlus,
  X,
} from 'lucide-react';
import { formatPiasters, toArabicDigits } from '../sim/clock';
import {
  getCivilGradeById,
  getCredentialById,
  getTraitById,
} from '../sim/rules';
import { useGameStore } from '../store/gameStore';
import { PlayerPortrait } from './PlayerPortrait';

function fmtNum(n: number, isAr: boolean): string {
  const s = String(n);
  return isAr ? toArabicDigits(s) : s;
}

const PHILANTHROPY_AMOUNTS_EGP = [50, 100, 250];

export function RankSheetModal() {
  const {
    language,
    rankSheetOpen,
    playerName,
    playerRuleProfile,
    activeRulePack,
    piasters,
    propertyPortfolio,
    closeRankSheet,
    openCharacterCreation,
    getPlayerRuleSnapshot,
    equipAppearance,
    requestCivilPromotion,
    donateToPhilanthropy,
    petitionRoyalTitle,
  } = useGameStore();

  if (!rankSheetOpen) return null;

  const pack = activeRulePack;
  const isAr = language === 'ar';
  const snapshot = getPlayerRuleSnapshot();
  const currentGrade = getCivilGradeById(pack, playerRuleProfile.civilGradeId);
  const currentCredential = getCredentialById(pack, playerRuleProfile.credentialId);
  const ownedUnitsCount = propertyPortfolio.holdings.filter(
    (h) => h.tenure === 'owned'
  ).length;

  const sortedGrades = [...pack.civilGrades].sort(
    (a, b) => a.rankOrder - b.rankOrder
  );
  const nextGrade = currentGrade
    ? sortedGrades.find((g) => g.rankOrder > currentGrade.rankOrder)
    : undefined;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'ملف الشخصية والدرجة واللقب' : 'Character Dossier & Ranks'}
    >
      <div className="modal-card rules-modal-card">
        <header className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <PlayerPortrait visuals={snapshot.resolvedVisuals} size="md" />
            <div>
            <h2 className="modal-title">
              <Crown size={18} style={{ display: 'inline', marginInlineEnd: 6 }} />
              {playerName.trim()
                ? `${playerName.trim()} — ${snapshot.effectiveTitle.honorific[language]}`
                : isAr
                  ? `ملف الشخصية — ${snapshot.effectiveTitle.honorific.ar}`
                  : `Character Dossier — ${snapshot.effectiveTitle.honorific.en}`}
            </h2>
            <p className="modal-subtitle">
              {currentCredential ? currentCredential.label[language] : ''}{' '}
              {currentGrade ? `· ${currentGrade.label[language]}` : ''}
            </p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={openCharacterCreation}
            >
              <UserPlus size={14} />
              <span>{isAr ? 'تأسيس شخصية' : 'Creator'}</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={closeRankSheet}
              aria-label={isAr ? 'إغلاق' : 'Close'}
            >
              <X size={16} />
            </button>
          </div>
        </header>

        {/* Top Summary Strip */}
        <div className="rules-budget-bar">
          <div className="rules-budget-item">
            <span className="rules-muted">
              {isAr ? 'اللقب الاجتماعي' : 'Social Title'}
            </span>
            <strong>{snapshot.effectiveTitle.label[language]}</strong>
          </div>
          <div className="rules-budget-item tabular-nums">
            <span className="rules-muted">
              {isAr ? 'الدرجة الوظيفية' : 'Civil Grade'}
            </span>
            <strong>
              {currentGrade ? currentGrade.label[language] : playerRuleProfile.civilGradeId}
            </strong>
          </div>
          <div className="rules-budget-item tabular-nums">
            <span className="rules-muted">
              {isAr ? 'الراتب السنوي' : 'Annual Salary'}
            </span>
            <strong>
              {fmtNum(playerRuleProfile.annualSalary, isAr)} {isAr ? 'ج.م/سنة' : 'EGP/yr'}
            </strong>
          </div>
          <div className="rules-budget-item tabular-nums">
            <span className="rules-muted">
              {isAr ? 'الأملاك / أعمال الخير' : 'Owned Units / Charity'}
            </span>
            <strong>
              {fmtNum(ownedUnitsCount, isAr)} · {fmtNum(playerRuleProfile.philanthropyTotal, isAr)}{' '}
              {isAr ? 'ج.م' : 'EGP'}
            </strong>
          </div>
        </div>

        <div className="rules-scroll-body">
          {/* Resolved Attributes + Modifier Breakdown */}
          <section className="rules-section">
            <h3 className="rules-section-title">
              <Award size={15} />
              <span>
                {isAr ? 'السمات الفعّالة وتفصيل المؤثرات' : 'Resolved Attributes & Modifiers'}
              </span>
            </h3>
            <div className="rules-attr-grid">
              {pack.attributes.map((attr) => {
                const breakdown = snapshot.resolvedAttributes[attr.id];
                const finalVal = breakdown?.final ?? 0;
                const baseVal = breakdown?.base ?? 0;
                const diff = finalVal - baseVal;

                return (
                  <div key={attr.id} className="rules-attr-card">
                    <div className="rules-attr-head">
                      <strong>{attr.label[language]}</strong>
                      <span className="rules-attr-val tabular-nums">
                        {fmtNum(finalVal, isAr)}
                        {diff !== 0 && (
                          <small className={diff > 0 ? 'rules-pos' : 'rules-neg'}>
                            {' '}
                            ({diff > 0 ? '+' : ''}
                            {fmtNum(diff, isAr)})
                          </small>
                        )}
                      </span>
                    </div>
                    <div className="rules-breakdown-chips">
                      <span className="rules-mini-chip tabular-nums">
                        {isAr ? 'الأساس' : 'Base'}: {fmtNum(baseVal, isAr)}
                      </span>
                      {breakdown?.contributions.map((c, idx) => (
                        <span key={`${c.sourceId}_${idx}`} className="rules-mini-chip tabular-nums">
                          {c.sourceLabel ? c.sourceLabel[language] : c.sourceId}:{' '}
                          {c.op === 'add'
                            ? `${c.value >= 0 ? '+' : ''}${fmtNum(c.value, isAr)}`
                            : `×${c.value}`}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Active Traits & Unlocked Appearances */}
          <div className="rules-two-col">
            <section className="rules-section">
              <h3 className="rules-section-title">
                <Sparkles size={15} />
                <span>{isAr ? 'الخصال والعيوب' : 'Active Traits'}</span>
              </h3>
              {playerRuleProfile.traits.length > 0 ? (
                <div className="rules-breakdown-chips">
                  {playerRuleProfile.traits.map((traitId) => {
                    const def = getTraitById(pack, traitId);
                    const isFlaw = (def?.pointCost ?? 0) < 0;
                    return (
                      <span
                        key={traitId}
                        className={isFlaw ? 'rules-flaw-chip' : 'rules-unlock-chip'}
                      >
                        {def ? def.label[language] : traitId}
                      </span>
                    );
                  })}
                </div>
              ) : (
                <p className="rules-option-desc">
                  {isAr ? 'لا توجد خصال مسجّلة بعد.' : 'No traits recorded yet.'}
                </p>
              )}
            </section>

            <section className="rules-section">
              <h3 className="rules-section-title">
                <span>
                  {isAr
                    ? 'خزانة المظهر والملابس (اضغط للارتداء)'
                    : 'Wardrobe & Appearance (Click to Equip)'}
                </span>
              </h3>
              {snapshot.unlockedAppearances.length > 0 ? (
                <div className="rules-breakdown-chips">
                  {snapshot.unlockedAppearances.map((item) => {
                    const isEquipped =
                      snapshot.resolvedVisuals.equippedBySlot[item.slot] === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`rules-unlock-chip rules-unlock-btn ${isEquipped ? 'is-equipped' : ''}`}
                        onClick={() =>
                          equipAppearance(
                            item.slot,
                            item.slot === 'accessory' && isEquipped ? null : item.id
                          )
                        }
                      >
                        <span>
                          {isEquipped ? '✓ ' : ''}
                          {item.label[language]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="rules-option-desc">
                  {isAr ? 'الزي القياسي فقط حالياً.' : 'Standard attire only for now.'}
                </p>
              )}
            </section>
          </div>

          {/* Civil Promotions & Royal Titles */}
          <div className="rules-two-col">
            <section className="rules-section">
              <h3 className="rules-section-title">
                <TrendingUp size={15} />
                <span>{isAr ? 'الترقي في السلم الوظيفي' : 'Civil Service Promotion'}</span>
              </h3>
              {snapshot.eligiblePromotions.length > 0 ? (
                <div className="rules-action-list">
                  {snapshot.eligiblePromotions.map((grade) => (
                    <div key={grade.id} className="rules-action-row">
                      <div>
                        <strong>{grade.label[language]}</strong>
                        <p className="rules-option-desc tabular-nums">
                          {isAr ? 'الحد الأدنى للراتب:' : 'Min salary:'}{' '}
                          {fmtNum(grade.minAnnualSalary, isAr)} {isAr ? 'ج.م/سنة' : 'EGP/yr'}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => requestCivilPromotion(grade.id)}
                      >
                        {isAr ? 'اطلب الترقية' : 'Promote'}
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rules-option-desc">
                  {nextGrade
                    ? isAr
                      ? `الدرجة التالية (${nextGrade.label.ar}) تحتاج لاستيفاء شروط السمات أو اللقب.`
                      : `Next grade (${nextGrade.label.en}) requires meeting attribute or title triggers.`
                    : isAr
                      ? 'وصلت إلى أعلى درجات الكادر المدني.'
                      : 'You have reached the highest civil service grade.'}
                </p>
              )}
            </section>

            <section className="rules-section">
              <h3 className="rules-section-title">
                <Crown size={15} />
                <span>{isAr ? 'الألقاب الملكية ومسار الأعيان' : 'Royal Titles & Philanthropy'}</span>
              </h3>
              {snapshot.eligibleRoyalTitles.length > 0 ? (
                <div className="rules-action-list" style={{ marginBottom: 10 }}>
                  {snapshot.eligibleRoyalTitles.map((title) => (
                    <div key={title.id} className="rules-action-row">
                      <div>
                        <strong>{title.label[language]}</strong>
                        <p className="rules-option-desc">{title.honorific[language]}</p>
                      </div>
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => petitionRoyalTitle(title.id)}
                      >
                        {isAr ? 'التماس الإنعام' : 'Petition Decree'}
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rules-option-desc" style={{ marginBottom: 10 }}>
                  {isAr
                    ? 'استوفِ شروط الكادر الأعلى (٨٠٠/١٢٠٠/١٨٠٠ ج.م سنوياً) أو مسار الأعيان (عقارات مملوكة + تبرعات خيرية) لفتح رتبة البكوية والباشوية.'
                    : 'Meet senior civil salary thresholds (800/1200/1800 EGP/yr) or the Notable path (owned properties + philanthropy) to unlock Bey & Pasha decrees.'}
                </p>
              )}

              <div className="rules-philanthropy-box">
                <div className="rules-section-title" style={{ marginBottom: 6 }}>
                  <HeartHandshake size={14} />
                  <span>
                    {isAr
                      ? `تبرع لأعمال الخير (رصيدك: ${formatPiasters(piasters, 'ar')})`
                      : `Donate to Philanthropy (Cash: ${formatPiasters(piasters, 'en')})`}
                  </span>
                </div>
                <div className="rules-philanthropy-btns">
                  {PHILANTHROPY_AMOUNTS_EGP.map((egp) => {
                    const costPiasters = egp * 100;
                    return (
                      <button
                        key={egp}
                        type="button"
                        className="btn-secondary tabular-nums"
                        disabled={piasters < costPiasters}
                        onClick={() => donateToPhilanthropy(costPiasters)}
                      >
                        {fmtNum(egp, isAr)} {isAr ? 'ج.م' : 'EGP'}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
