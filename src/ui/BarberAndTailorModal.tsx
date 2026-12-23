import { useEffect, useState } from 'react';
import {
  Check,
  Lock,
  Scissors,
  Shirt,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import strings from '../../content/i18n/strings.json';
import { formatPiasters, toArabicDigits } from '../sim/clock';
import {
  useGameStore,
  wardrobeAndBarbersCatalog,
} from '../store/gameStore';
import { PlayerPortrait } from './PlayerPortrait';

type SalonTab = 'barbers' | 'tailor';

function fmtNum(n: number, isAr: boolean): string {
  return isAr ? toArabicDigits(n) : String(n);
}

export function BarberAndTailorModal() {
  const {
    barberSalonOpen,
    language,
    piasters,
    ownedWardrobeIds,
    discoveredBarberIds,
    currentBarberId,
    closeBarberSalon,
    buyClothing,
    equipAppearance,
    getBarberHaircut,
    getPlayerRuleSnapshot,
  } = useGameStore();

  const [activeTab, setActiveTab] = useState<SalonTab>('barbers');

  useEffect(() => {
    if (!barberSalonOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeBarberSalon();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [barberSalonOpen, closeBarberSalon]);

  if (!barberSalonOpen) return null;

  const isAr = language === 'ar';
  const t = strings[language];
  const bt = t.barberTailor;
  const snapshot = getPlayerRuleSnapshot();
  const discoveredBarbers = wardrobeAndBarbersCatalog.barbers.filter((b) =>
    discoveredBarberIds.includes(b.id)
  );
  const undiscoveredFamousCount = wardrobeAndBarbersCatalog.barbers.filter(
    (b) => b.famous && !discoveredBarberIds.includes(b.id)
  ).length;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={bt.ariaLabel}
      onClick={(e) => {
        if (e.target === e.currentTarget) closeBarberSalon();
      }}
    >
      <div className="rules-modal salon-modal" dir={isAr ? 'rtl' : 'ltr'}>
        <header className="rules-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <PlayerPortrait visuals={snapshot.resolvedVisuals} size="md" />
            <div>
              <p className="rules-kicker">{bt.kicker}</p>
              <h2 className="rules-title">{bt.title}</h2>
            </div>
          </div>

          <div className="rules-header-actions">
            <span className="rules-points-pill tabular-nums">
              {formatPiasters(piasters, language)}
            </span>
            <button
              type="button"
              className="btn-chip"
              onClick={closeBarberSalon}
              aria-label={t.actions.close}
            >
              <X size={15} />
              <span>{t.actions.close}</span>
            </button>
          </div>
        </header>

        <div className="salon-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'barbers'}
            className={`salon-tab-btn ${activeTab === 'barbers' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('barbers')}
          >
            <Scissors size={15} />
            <span>{bt.tabBarbers}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'tailor'}
            className={`salon-tab-btn ${activeTab === 'tailor' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('tailor')}
          >
            <Shirt size={15} />
            <span>{bt.tabTailor}</span>
          </button>
        </div>

        <div className="rules-body">
          {activeTab === 'barbers' ? (
            <div className="salon-stack">
              {discoveredBarbers.map((barber) => {
                const isRegular = currentBarberId === barber.id;
                const tierLabel =
                  barber.tier === 3
                    ? bt.tierFamous
                    : barber.tier === 2
                      ? bt.tierEffendiya
                      : bt.tierHara;

                return (
                  <section
                    key={barber.id}
                    className={`rules-section salon-barber-card ${
                      barber.famous ? 'is-famous' : ''
                    }`}
                  >
                    <div className="salon-barber-head">
                      <div>
                        <div className="salon-badge-row">
                          <span
                            className={`salon-tier-badge tier-${barber.tier}`}
                          >
                            {barber.famous && <Star size={11} />}
                            <span>{tierLabel}</span>
                          </span>
                          <span className="salon-district-tag">
                            {barber.district[language]}
                          </span>
                          {isRegular && (
                            <span className="salon-regular-tag">
                              {bt.currentBarber}
                            </span>
                          )}
                        </div>
                        <h3 className="salon-barber-name">
                          {barber.name[language]} — {barber.salonName[language]}
                        </h3>
                        <p className="rules-option-desc">
                          {barber.bio[language]}
                        </p>
                      </div>
                    </div>

                    <div className="salon-haircut-grid">
                      {barber.haircuts.map((cut) => {
                        const canAfford = piasters >= cut.pricePiasters;
                        return (
                          <div key={cut.id} className="salon-haircut-item">
                            <div className="salon-haircut-info">
                              <strong>{cut.label[language]}</strong>
                              <p className="rules-option-desc">
                                {cut.description[language]}
                              </p>
                              <div className="salon-perk-chips">
                                <span className="rules-unlock-chip tabular-nums">
                                  +{fmtNum(cut.energyGain, isAr)}{' '}
                                  {bt.energyLabel}
                                </span>
                                {cut.modifiers.map((mod, idx) => (
                                  <span
                                    key={`${cut.id}_mod_${idx}`}
                                    className="rules-unlock-chip tabular-nums"
                                  >
                                    +{fmtNum(mod.value, isAr)} {mod.stat}
                                  </span>
                                ))}
                                {cut.appearanceId && (
                                  <span className="rules-unlock-chip">
                                    <Sparkles size={11} />{' '}
                                    {bt.unlocksHairstyle}
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              className="btn-primary tabular-nums"
                              disabled={!canAfford}
                              onClick={() => getBarberHaircut(barber.id, cut.id)}
                            >
                              {formatPiasters(cut.pricePiasters, language)}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}

              {undiscoveredFamousCount > 0 && (
                <div className="salon-discovery-hint">
                  <Lock size={15} />
                  <span>
                    {bt.undiscoveredHint.replace(
                      '{{count}}',
                      fmtNum(undiscoveredFamousCount, isAr)
                    )}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="salon-tailor-grid">
              {wardrobeAndBarbersCatalog.clothingCatalog.map((item) => {
                const isOwned = ownedWardrobeIds.includes(item.id);
                const isEquipped =
                  snapshot.resolvedVisuals.equippedBySlot[item.slot] === item.id;
                const canAfford = piasters >= item.pricePiasters;

                return (
                  <div
                    key={item.id}
                    className={`salon-tailor-card ${isEquipped ? 'is-equipped' : ''}`}
                  >
                    <div className="salon-tailor-top">
                      <span className="salon-district-tag">
                        {item.tailorDistrict[language]}
                      </span>
                      {isOwned ? (
                        <span className="salon-owned-pill">
                          <Check size={12} />
                          <span>{bt.owned}</span>
                        </span>
                      ) : (
                        <span className="salon-price-pill tabular-nums">
                          {formatPiasters(item.pricePiasters, language)}
                        </span>
                      )}
                    </div>

                    <h4 className="salon-tailor-title">
                      {item.label[language]}
                    </h4>
                    <p className="rules-option-desc">
                      {item.description[language]}
                    </p>

                    <div className="salon-tailor-actions">
                      {isOwned ? (
                        <button
                          type="button"
                          className={
                            isEquipped ? 'btn-secondary' : 'btn-primary'
                          }
                          onClick={() =>
                            equipAppearance(
                              item.slot,
                              item.slot === 'accessory' && isEquipped
                                ? null
                                : item.id
                            )
                          }
                        >
                          {isEquipped
                            ? item.slot === 'accessory'
                              ? bt.unequip
                              : bt.equipped
                            : bt.equip}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn-primary tabular-nums"
                          disabled={!canAfford}
                          onClick={() => buyClothing(item.id)}
                        >
                          {bt.buyAndEquip.replace(
                            '{{price}}',
                            formatPiasters(item.pricePiasters, language)
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
