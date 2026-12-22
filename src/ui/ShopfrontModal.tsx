import { Store, X } from 'lucide-react';
import strings from '../../content/i18n/strings.json';
import { formatPiasters, toArabicDigits } from '../sim/clock';
import {
  DEFAULT_NEIGHBORHOOD_SHOP_PROPERTY_ID,
  getHolding,
  getPropertyById,
} from '../sim/propertyMarket';
import { propertyCatalog, useGameStore } from '../store/gameStore';

export function ShopfrontModal() {
  const {
    language,
    day,
    piasters,
    shopfrontOpen,
    propertyPortfolio,
    closeShopfront,
    leaseProperty,
    buyProperty,
    rentOutProperty,
    vacatePropertyTenant,
    buyCommercialUnitStock,
    operateCommercialProperty,
  } = useGameStore();

  if (!shopfrontOpen) return null;

  const shopUnit = getPropertyById(
    propertyCatalog,
    DEFAULT_NEIGHBORHOOD_SHOP_PROPERTY_ID
  );
  if (!shopUnit || !shopUnit.commercial) return null;

  const holding = getHolding(propertyPortfolio, shopUnit.id);
  const ops = holding?.commercialOps ?? null;
  const t = strings[language];
  const isAr = language === 'ar';
  const stockPackUnits = 5;
  const stockPackCost = stockPackUnits * shopUnit.commercial.stockUnitCostPiasters;
  const alreadyOperated = ops?.lastOperatedDay === day;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={shopUnit.name[language]}
    >
      <div className="modal-card">
        <header className="modal-header">
          <div>
            <h2 className="modal-title">
              <Store size={18} style={{ display: 'inline', marginInlineEnd: 6 }} />
              {shopUnit.name[language]}
            </h2>
            <p className="modal-subtitle">{shopUnit.streetAddress[language]}</p>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={closeShopfront}
            aria-label={t.actions.close}
          >
            <X size={16} />
          </button>
        </header>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.9rem',
            marginTop: '0.85rem',
          }}
        >
          <p className="tabular-nums" style={{ margin: 0 }}>
            <strong>{t.shop.balanceLabel}</strong>{' '}
            {formatPiasters(piasters, language)}
          </p>

          {!holding ? (
            <>
              <p style={{ margin: 0 }}>{shopUnit.description[language]}</p>
              <div className="dialogue-actions">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={piasters < shopUnit.moveInDepositPiasters}
                  onClick={() => leaseProperty(shopUnit.id, false)}
                >
                  {t.shopfront.leaseAction} (
                  {formatPiasters(shopUnit.moveInDepositPiasters, language)})
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={piasters < shopUnit.purchasePricePiasters}
                  onClick={() => buyProperty(shopUnit.id, false)}
                >
                  {t.actions.buyProperty} (
                  {formatPiasters(shopUnit.purchasePricePiasters, language)})
                </button>
              </div>
            </>
          ) : holding.subletTenant ? (
            <>
              <p style={{ margin: 0 }}>
                {t.newspaper.rentedOutToLabel}{' '}
                <strong>{holding.subletTenant.tenantName[language]}</strong> (+
                {formatPiasters(holding.subletTenant.weeklyRentInPiasters, language)}
                )
              </p>
              <div className="dialogue-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => vacatePropertyTenant(shopUnit.id)}
                >
                  {t.actions.endSublet}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="tabular-nums" style={{ display: 'flex', gap: '1.2rem' }}>
                <span>
                  {t.shopfront.stockLabel}{' '}
                  <strong>
                    {isAr
                      ? toArabicDigits(ops?.stockUnits ?? 0)
                      : (ops?.stockUnits ?? 0)}
                  </strong>
                </span>
                <span>
                  {t.shopfront.reputationLabel}{' '}
                  <strong>
                    {isAr
                      ? toArabicDigits(ops?.reputation ?? 10)
                      : (ops?.reputation ?? 10)}
                    %
                  </strong>
                </span>
              </div>

              <div className="dialogue-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={piasters < stockPackCost}
                  onClick={() => buyCommercialUnitStock(shopUnit.id, stockPackUnits)}
                >
                  {t.shopfront.buyStockAction} (
                  {formatPiasters(stockPackCost, language)})
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={alreadyOperated || (ops?.stockUnits ?? 0) <= 0}
                  onClick={() => operateCommercialProperty(shopUnit.id)}
                >
                  {alreadyOperated
                    ? t.shopfront.operatedToday
                    : t.shopfront.openForTrade}
                </button>
                {shopUnit.sublet?.eligibleForSublet && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => rentOutProperty(shopUnit.id)}
                  >
                    {t.actions.rentOutProperty} (+
                    {formatPiasters(
                      shopUnit.sublet.expectedWeeklyRentPiasters,
                      language
                    )}
                    )
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
