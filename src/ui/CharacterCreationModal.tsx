import { useEffect, useMemo, useState } from 'react';
import { Award, Check, Coins, GraduationCap, Sparkles, UserPlus, X } from 'lucide-react';
import strings from '../../content/i18n/strings.json';
import { toArabicDigits } from '../sim/clock';
import {
  createDefaultCharacterDraft,
  getCivilGradeById,
  resolvePlayerVisuals,
  validateCharacterCreation,
  type AppearanceSlot,
  type CharacterCreationDraft,
} from '../sim/rules';
import { useGameStore } from '../store/gameStore';
import { PlayerPortrait } from './PlayerPortrait';

function fmtNum(n: number, isAr: boolean): string {
  const s = String(n);
  return isAr ? toArabicDigits(s) : s;
}

export function CharacterCreationModal() {
  const {
    language,
    characterCreationOpen,
    playerName,
    playerRuleProfile,
    activeRulePack,
    closeCharacterCreation,
    markOnboardingCompleted,
    applyCharacterCreation,
  } = useGameStore();

  const pack = activeRulePack;
  const cfg = pack.creationConfig;
  const isAr = language === 'ar';
  const t = strings[language];
  const cc = t.characterCreation;

  const [draft, setDraft] = useState<CharacterCreationDraft>(() =>
    createDefaultCharacterDraft(pack)
  );

  useEffect(() => {
    if (characterCreationOpen) {
      setDraft({
        name: playerName,
        credentialId: playerRuleProfile.credentialId,
        capitalTierId: playerRuleProfile.capitalTierId ?? pack.capitalTiers[0].id,
        baseAttributes: { ...playerRuleProfile.baseAttributes },
        traits: [...playerRuleProfile.traits],
        equippedAppearances: playerRuleProfile.equippedAppearances
          ? { ...playerRuleProfile.equippedAppearances }
          : undefined,
      });
    }
  }, [characterCreationOpen, playerName, playerRuleProfile, pack]);

  const preview = useMemo(
    () => validateCharacterCreation(draft, pack),
    [draft, pack]
  );

  const liveVisuals = useMemo(
    () =>
      resolvePlayerVisuals(
        {
          baseAttributes: draft.baseAttributes,
          credentialId: draft.credentialId,
          capitalTierId: draft.capitalTierId,
          traits: draft.traits,
          civilGradeId: preview.startingGradeId,
          annualSalary: preview.startingAnnualSalary,
          philanthropyTotal: 0,
          equippedAppearances: draft.equippedAppearances,
        },
        preview.unlockedAppearances,
        preview.startingSocialTitle.id
      ),
    [draft, preview]
  );

  if (!characterCreationOpen) return null;

  const handleClose = () => {
    markOnboardingCompleted();
    closeCharacterCreation();
  };

  const handleEquipPreviewItem = (slot: AppearanceSlot, id: string) => {
    setDraft((prev) => {
      const current = liveVisuals.equippedBySlot[slot];
      const nextVal = slot === 'accessory' && current === id ? 'none' : id;
      return {
        ...prev,
        equippedAppearances: {
          ...(prev.equippedAppearances ?? {}),
          [slot]: nextVal,
        },
      };
    });
  };

  const positiveTraits = pack.traits.filter((tr) => tr.pointCost >= 0);
  const flawTraits = pack.traits.filter((tr) => tr.pointCost < 0);

  const toggleTrait = (traitId: string) => {
    setDraft((prev) => {
      const exists = prev.traits.includes(traitId);
      return {
        ...prev,
        traits: exists
          ? prev.traits.filter((id) => id !== traitId)
          : [...prev.traits, traitId],
      };
    });
  };

  const adjustAttribute = (attrId: string, delta: number) => {
    setDraft((prev) => {
      const current = prev.baseAttributes[attrId] ?? cfg.baseAttributeValue;
      const next = Math.max(
        cfg.minAttributeValue,
        Math.min(cfg.maxAttributeValue, current + delta)
      );
      return {
        ...prev,
        baseAttributes: {
          ...prev.baseAttributes,
          [attrId]: next,
        },
      };
    });
  };

  const handleReset = () => {
    setDraft(createDefaultCharacterDraft(pack));
  };

  const handleConfirm = () => {
    if (!preview.valid) return;
    applyCharacterCreation(draft);
  };

  const startingGrade = getCivilGradeById(pack, preview.startingGradeId);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={cc.title}
    >
      <div className="modal-card rules-modal-card">
        <header className="modal-header">
          <div>
            <h2 className="modal-title">
              <UserPlus size={18} style={{ display: 'inline', marginInlineEnd: 6 }} />
              {cc.title}
            </h2>
            <p className="modal-subtitle">{cc.subtitle}</p>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={handleClose}
            aria-label={t.actions.close}
          >
            <X size={16} />
          </button>
        </header>

        {/* Live Portrait & Point Budget Banner */}
        <div className="rules-portrait-banner">
          <PlayerPortrait visuals={liveVisuals} size="md" />
          <div
            className={`rules-budget-bar ${preview.pointsRemaining < 0 ? 'rules-budget-over' : ''}`}
            style={{ flex: 1, marginTop: 0 }}
          >
            <div className="rules-budget-item tabular-nums">
              <span className="rules-muted">{cc.pointsRemaining}</span>
              <strong className="rules-budget-num">
                {fmtNum(preview.pointsRemaining, isAr)} / {fmtNum(preview.budget, isAr)}
              </strong>
            </div>
            <div className="rules-budget-item tabular-nums">
              <span className="rules-muted">{cc.flawRefund}</span>
              <strong>
                +{fmtNum(preview.flawPointsRefunded, isAr)} / {fmtNum(cfg.maxFlawRefund, isAr)}
              </strong>
            </div>
            <div className="rules-budget-item tabular-nums">
              <span className="rules-muted">{cc.startingRankTitle}</span>
              <strong>
                {startingGrade ? startingGrade.label[language] : preview.startingGradeId} ·{' '}
                {preview.startingSocialTitle.label[language]}
              </strong>
            </div>
            <div className="rules-budget-item tabular-nums">
              <span className="rules-muted">{cc.startingCash}</span>
              <strong>
                {fmtNum(preview.startingMoney, isAr)} {cc.currencyShort}
              </strong>
            </div>
          </div>
        </div>

        <div className="rules-scroll-body">
          {/* Name Input */}
          <section className="rules-section">
            <label className="rules-field-label">
              <span>{cc.characterName}</span>
              <input
                type="text"
                className="rules-text-input"
                value={draft.name}
                maxLength={40}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder={cc.namePlaceholder}
              />
            </label>
          </section>

          {/* Credentials & Starting Capital */}
          <div className="rules-two-col">
            <section className="rules-section">
              <h3 className="rules-section-title">
                <GraduationCap size={15} />
                <span>{cc.credentialHeading}</span>
              </h3>
              <div className="rules-option-list">
                {pack.credentials.map((cred) => {
                  const selected = draft.credentialId === cred.id;
                  const grade = getCivilGradeById(pack, cred.startingGradeId);
                  return (
                    <button
                      key={cred.id}
                      type="button"
                      className={`rules-option-card ${selected ? 'rules-option-selected' : ''}`}
                      onClick={() =>
                        setDraft((prev) => ({ ...prev, credentialId: cred.id }))
                      }
                    >
                      <div className="rules-option-head">
                        <strong>{cred.label[language]}</strong>
                        <span className="rules-cost-badge tabular-nums">
                          {cred.pointCost > 0
                            ? `-${fmtNum(cred.pointCost, isAr)}`
                            : fmtNum(0, isAr)}{' '}
                          {cc.pointsUnit}
                        </span>
                      </div>
                      <p className="rules-option-desc">{cred.description[language]}</p>
                      {grade && (
                        <span className="rules-option-meta">
                          {cc.startsAt} {grade.label[language]}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rules-section">
              <h3 className="rules-section-title">
                <Coins size={15} />
                <span>{cc.capitalHeading}</span>
              </h3>
              <div className="rules-option-list">
                {pack.capitalTiers.map((tier) => {
                  const selected = draft.capitalTierId === tier.id;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      className={`rules-option-card ${selected ? 'rules-option-selected' : ''}`}
                      onClick={() =>
                        setDraft((prev) => ({ ...prev, capitalTierId: tier.id }))
                      }
                    >
                      <div className="rules-option-head">
                        <strong>{tier.label[language]}</strong>
                        <span className="rules-cost-badge tabular-nums">
                          {tier.pointCost > 0
                            ? `-${fmtNum(tier.pointCost, isAr)}`
                            : fmtNum(0, isAr)}{' '}
                          {cc.pointsUnit}
                        </span>
                      </div>
                      <p className="rules-option-desc">{tier.description[language]}</p>
                      <span className="rules-option-meta tabular-nums">
                        {fmtNum(tier.startingMoney, isAr)} {cc.currencyLong}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Attributes Allocator with Live Breakdown */}
          <section className="rules-section">
            <h3 className="rules-section-title">
              <Award size={15} />
              <span>
                {cc.attributesHeading.replace(
                  '{{cost}}',
                  fmtNum(cfg.attributePointCost, isAr)
                )}
              </span>
            </h3>
            <div className="rules-attr-grid">
              {pack.attributes.map((attr) => {
                const baseVal = draft.baseAttributes[attr.id] ?? cfg.baseAttributeValue;
                const breakdown = preview.resolvedAttributes[attr.id];
                const finalVal = breakdown?.final ?? baseVal;
                const modDiff = finalVal - baseVal;

                return (
                  <div key={attr.id} className="rules-attr-card">
                    <div className="rules-attr-head">
                      <div>
                        <strong>{attr.label[language]}</strong>
                        <p className="rules-option-desc">{attr.description[language]}</p>
                      </div>
                      <div className="rules-stepper tabular-nums">
                        <button
                          type="button"
                          className="btn-secondary rules-step-btn"
                          disabled={baseVal <= cfg.minAttributeValue}
                          onClick={() => adjustAttribute(attr.id, -1)}
                          aria-label={`Decrease ${attr.id}`}
                        >
                          −
                        </button>
                        <span className="rules-attr-val">
                          {fmtNum(finalVal, isAr)}
                          {modDiff !== 0 && (
                            <small className={modDiff > 0 ? 'rules-pos' : 'rules-neg'}>
                              {' '}
                              ({modDiff > 0 ? '+' : ''}
                              {fmtNum(modDiff, isAr)})
                            </small>
                          )}
                        </span>
                        <button
                          type="button"
                          className="btn-secondary rules-step-btn"
                          disabled={baseVal >= cfg.maxAttributeValue}
                          onClick={() => adjustAttribute(attr.id, 1)}
                          aria-label={`Increase ${attr.id}`}
                        >
                          +
                        </button>
                      </div>
                    </div>
                    {breakdown && breakdown.contributions.length > 0 && (
                      <div className="rules-breakdown-chips">
                        <span className="rules-mini-chip tabular-nums">
                          {cc.baseLabel}: {fmtNum(breakdown.base, isAr)}
                        </span>
                        {breakdown.contributions.map((c, idx) => (
                          <span key={`${c.sourceId}_${idx}`} className="rules-mini-chip tabular-nums">
                            {c.sourceLabel ? c.sourceLabel[language] : c.sourceId}:{' '}
                            {c.op === 'add'
                              ? `${c.value >= 0 ? '+' : ''}${fmtNum(c.value, isAr)}`
                              : `×${c.value}`}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Traits & Flaws */}
          <div className="rules-two-col">
            <section className="rules-section">
              <h3 className="rules-section-title">
                <Sparkles size={15} />
                <span>{cc.traitsHeading}</span>
              </h3>
              <div className="rules-trait-grid">
                {positiveTraits.map((trait) => {
                  const selected = draft.traits.includes(trait.id);
                  return (
                    <button
                      key={trait.id}
                      type="button"
                      className={`rules-trait-card ${selected ? 'rules-option-selected' : ''}`}
                      onClick={() => toggleTrait(trait.id)}
                    >
                      <div className="rules-option-head">
                        <strong>{trait.label[language]}</strong>
                        <span className="rules-cost-badge tabular-nums">
                          -{fmtNum(trait.pointCost, isAr)}
                        </span>
                      </div>
                      <p className="rules-option-desc">{trait.description[language]}</p>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rules-section">
              <h3 className="rules-section-title">
                <span>{cc.flawsHeading}</span>
              </h3>
              <div className="rules-trait-grid">
                {flawTraits.map((trait) => {
                  const selected = draft.traits.includes(trait.id);
                  return (
                    <button
                      key={trait.id}
                      type="button"
                      className={`rules-trait-card rules-flaw-card ${selected ? 'rules-flaw-selected' : ''}`}
                      onClick={() => toggleTrait(trait.id)}
                    >
                      <div className="rules-option-head">
                        <strong>{trait.label[language]}</strong>
                        <span className="rules-refund-badge tabular-nums">
                          +{fmtNum(Math.abs(trait.pointCost), isAr)}
                        </span>
                      </div>
                      <p className="rules-option-desc">{trait.description[language]}</p>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Unlocked Appearance Elements Preview */}
          <section className="rules-section">
            <h3 className="rules-section-title">
              <span>{cc.appearanceHeading}</span>
            </h3>
            {preview.unlockedAppearances.length > 0 ? (
              <div className="rules-breakdown-chips">
                {preview.unlockedAppearances.map((item) => {
                  const isEquipped = liveVisuals.equippedBySlot[item.slot] === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`rules-unlock-chip rules-unlock-btn ${isEquipped ? 'is-equipped' : ''}`}
                      onClick={() => handleEquipPreviewItem(item.slot, item.id)}
                    >
                      <Check size={12} />
                      <span>{item.label[language]}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="rules-option-desc">{cc.appearanceEmpty}</p>
            )}
          </section>

          {/* Validation Errors */}
          {!preview.valid && (
            <div className="rules-error-box" role="alert">
              {preview.errors.map((err, idx) => (
                <div key={`${err.code}_${idx}`}>• {err.detail}</div>
              ))}
            </div>
          )}
        </div>

        <footer className="modal-footer rules-footer">
          <button type="button" className="btn-secondary" onClick={handleReset}>
            {cc.reset}
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={handleClose}
            >
              {t.actions.cancel}
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={!preview.valid}
              onClick={handleConfirm}
            >
              <Check size={15} />
              <span>{cc.confirm}</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
