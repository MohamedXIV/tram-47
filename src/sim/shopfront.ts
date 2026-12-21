import type { BilingualText } from './types';

export interface ShopfrontState {
  owned: boolean;
  stockUnits: number;
  reputation: number;
  lastOperatedDay: number;
}

export const DEFAULT_SHOPFRONT_STATE: ShopfrontState = {
  owned: false,
  stockUnits: 0,
  reputation: 10,
  lastOperatedDay: 0,
};

export const SHOPFRONT_LEASE_COST_PIASTERS = 300;
export const SHOPFRONT_STOCK_UNIT_COST = 15;
export const SHOPFRONT_RETAIL_PRICE = 38;
export const SHOPFRONT_ENERGY_COST = 25;

export const SHOPFRONT_NAME: BilingualText = {
  ar: 'مكتبة وأسطوانات القاهرة',
  en: 'Cairo Books & Gramophone Shop',
};

export function evaluateShopLease(params: {
  owned: boolean;
  piasters: number;
}): { allowed: true; cost: number } | { allowed: false; reason: 'already_owned' | 'insufficient_funds' } {
  if (params.owned) {
    return { allowed: false, reason: 'already_owned' };
  }
  if (params.piasters < SHOPFRONT_LEASE_COST_PIASTERS) {
    return { allowed: false, reason: 'insufficient_funds' };
  }
  return { allowed: true, cost: SHOPFRONT_LEASE_COST_PIASTERS };
}

export function evaluateShopStockPurchase(params: {
  owned: boolean;
  piasters: number;
  units: number;
}): { allowed: true; cost: number; units: number } | { allowed: false; reason: 'not_owned' | 'invalid_units' | 'insufficient_funds' } {
  if (!params.owned) return { allowed: false, reason: 'not_owned' };
  if (params.units <= 0) return { allowed: false, reason: 'invalid_units' };
  const cost = params.units * SHOPFRONT_STOCK_UNIT_COST;
  if (params.piasters < cost) {
    return { allowed: false, reason: 'insufficient_funds' };
  }
  return { allowed: true, cost, units: params.units };
}

export interface ShopTradeResult {
  allowed: boolean;
  reason?: 'not_owned' | 'already_operated' | 'no_stock';
  unitsSold: number;
  revenuePiasters: number;
  nextState: ShopfrontState;
}

export function runShopfrontTradeDay(params: {
  shop: ShopfrontState;
  day: number;
}): ShopTradeResult {
  if (!params.shop.owned) {
    return {
      allowed: false,
      reason: 'not_owned',
      unitsSold: 0,
      revenuePiasters: 0,
      nextState: params.shop,
    };
  }
  if (params.shop.lastOperatedDay === params.day) {
    return {
      allowed: false,
      reason: 'already_operated',
      unitsSold: 0,
      revenuePiasters: 0,
      nextState: params.shop,
    };
  }
  if (params.shop.stockUnits <= 0) {
    return {
      allowed: false,
      reason: 'no_stock',
      unitsSold: 0,
      revenuePiasters: 0,
      nextState: params.shop,
    };
  }

  const maxDemand = Math.min(8, 3 + Math.floor(params.shop.reputation / 15));
  const unitsSold = Math.min(params.shop.stockUnits, maxDemand);
  const reputationBonus = Math.floor(params.shop.reputation / 4);
  const revenuePiasters = unitsSold * SHOPFRONT_RETAIL_PRICE + reputationBonus;

  return {
    allowed: true,
    unitsSold,
    revenuePiasters,
    nextState: {
      owned: true,
      stockUnits: params.shop.stockUnits - unitsSold,
      reputation: Math.min(100, params.shop.reputation + 4),
      lastOperatedDay: params.day,
    },
  };
}
