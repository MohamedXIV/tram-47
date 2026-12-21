import { useEffect } from 'react';
import { Check, ShoppingBag, X } from 'lucide-react';
import strings from '../../content/i18n/strings.json';
import { formatPiasters } from '../sim/clock';
import { furnitureShopCatalog, useGameStore } from '../store/gameStore';

export function FurnitureShopModal() {
  const {
    shopOpen,
    language,
    piasters,
    furniture,
    closeShop,
    buyFurniture,
  } = useGameStore();

  useEffect(() => {
    if (!shopOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeShop();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shopOpen, closeShop]);

  if (!shopOpen) return null;

  const t = strings[language];
  const isAr = language === 'ar';

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t.shop.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) closeShop();
      }}
    >
      <section className="saves-panel" dir={isAr ? 'rtl' : 'ltr'}>
        <header className="saves-header">
          <div>
            <h2 className="saves-title">{t.shop.title}</h2>
            <p className="saves-subtitle tabular-nums">
              {t.shop.subtitle} · {t.shop.balanceLabel}{' '}
              <strong>{formatPiasters(piasters, language)}</strong>
            </p>
          </div>
          <button
            type="button"
            className="btn-chip"
            onClick={closeShop}
            aria-label={t.actions.close}
          >
            <X size={16} />
            <span>{t.actions.close}</span>
          </button>
        </header>

        <div className="saves-list">
          {furnitureShopCatalog.map((item) => {
            const owned = furniture.some((f) => f.id === item.id);
            const canAfford = piasters >= item.pricePiasters;

            return (
              <div key={item.id} className="save-slot-row">
                <div className="save-slot-info">
                  <div className="save-slot-heading">
                    <strong>{item.name[language]}</strong>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {formatPiasters(item.pricePiasters, language)}
                    </span>
                  </div>
                  <p className="save-slot-meta">{item.description[language]}</p>
                </div>

                <div className="save-slot-actions">
                  {owned ? (
                    <span className="shop-owned-label">
                      <Check size={14} />
                      <span>{t.shop.owned}</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={!canAfford}
                      onClick={() => buyFurniture(item.id)}
                    >
                      <ShoppingBag size={14} />
                      <span>{t.actions.buyItem}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
