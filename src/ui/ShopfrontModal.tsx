import { Store, X } from 'lucide-react';
import strings from '../../content/i18n/strings.json';
import { formatPiasters, toArabicDigits } from '../sim/clock';
import {
  SHOPFRONT_LEASE_COST_PIASTERS,
  SHOPFRONT_NAME,
  SHOPFRONT_STOCK_UNIT_COST,
} from '../sim/shopfront';
import { useGameStore } from '../store/gameStore';

export function ShopfrontModal() {
  const {
    language,
    day,
    piasters,
    shopfrontOpen,
    shopfront,
    closeShopfront,
    leaseNeighborhoodShop,
    buyShopStock,
    operateNeighborhoodShop,
  } = useGameStore();

  if (!shopfrontOpen) return null;

  const t = strings[language];
  const isAr = language === 'ar';
  const stockPackUnits = 5;
  const stockPackCost = stockPackUnits * SHOPFRONT_STOCK_UNIT_COST;
  const alreadyOperated = shopfront.lastOperatedDay === day;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={SHOPFRONT_NAME[language]}
    >
      <div className="modal-card">
        <header className="modal-header">
          <div>
            <h2 className="modal-title">
              <Store size={18} style={{ display: 'inline', marginInlineEnd: 6 }} />
              {SHOPFRONT_NAME[language]}
            </h2>
            <p className="modal-subtitle">{t.shopfront.subtitle}</p>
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

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', marginTop: '0.85rem' }}>
          <p className="tabular-nums" style={{ margin: 0 }}>
            <strong>{t.shop.balanceLabel}</strong>{' '}
            {formatPiasters(piasters, language)}
          </p>

          {!shopfront.owned ? (
            <>
              <p style={{ margin: 0 }}>{t.shopfront.leasePitch}</p>
              <button
                type="button"
                className="btn-primary"
                disabled={piasters < SHOPFRONT_LEASE_COST_PIASTERS}
                onClick={leaseNeighborhoodShop}
              >
                {t.shopfront.leaseAction} (
                {formatPiasters(SHOPFRONT_LEASE_COST_PIASTERS, language)})
              </button>
            </>
          ) : (
            <>
              <div className="tabular-nums" style={{ display: 'flex', gap: '1.2rem' }}>
                <span>
                  {t.shopfront.stockLabel}{' '}
                  <strong>
                    {isAr
                      ? toArabicDigits(shopfront.stockUnits)
                      : shopfront.stockUnits}
                  </strong>
                </span>
                <span>
                  {t.shopfront.reputationLabel}{' '}
                  <strong>
                    {isAr
                      ? toArabicDigits(shopfront.reputation)
                      : shopfront.reputation}
                    %
                  </strong>
                </span>
              </div>

              <div className="dialogue-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={piasters < stockPackCost}
                  onClick={() => buyShopStock(stockPackUnits)}
                >
                  {t.shopfront.buyStockAction} (
                  {formatPiasters(stockPackCost, language)})
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={alreadyOperated || shopfront.stockUnits <= 0}
                  onClick={operateNeighborhoodShop}
                >
                  {alreadyOperated
                    ? t.shopfront.operatedToday
                    : t.shopfront.openForTrade}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
