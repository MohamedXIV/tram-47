import type { BilingualText, LocationId } from './types';

export type DistrictId =
  | 'sayeda_zeinab'
  | 'bulaq'
  | 'effendiya_tram47'
  | 'abdeen_downtown'
  | 'abbasiya'
  | 'garden_city_zamalek';

export type CommercialCategory =
  | 'books_records'
  | 'spices_groceries'
  | 'haberdashery'
  | 'workshop'
  | 'tailor_atelier';

export interface ResidentialCapability {
  rooms: number;
  comfort: number;
  prestige: number;
  maxOccupants: number;
}

export interface CommercialCapability {
  category: CommercialCategory;
  footTraffic: number;
  shelfCapacity: number;
  stockUnitCostPiasters: number;
  retailPricePiasters: number;
  dailyEnergyCost: number;
}

export interface SubletCapability {
  eligibleForSublet: boolean;
  expectedWeeklyRentPiasters: number;
  maintenanceWeeklyPiasters: number;
}

export interface PropertySceneBinding {
  exteriorLocation: LocationId;
  hubLocation?: LocationId;
  interiorLocation?: LocationId;
}

/**
 * D-12: Composed Property Entity (Composition over Inheritance).
 * A single PropertyUnit can be purely residential, purely commercial,
 * or mixed-use (both residential and commercial) simply by attaching capabilities.
 */
export interface PropertyUnit {
  id: string;
  districtId: DistrictId;
  streetAddress: BilingualText;
  name: BilingualText;
  district: BilingualText;
  description: BilingualText;
  weeklyRentPiasters: number;
  moveInDepositPiasters: number;
  purchasePricePiasters: number;
  sceneBinding: PropertySceneBinding;
  residential?: ResidentialCapability;
  commercial?: CommercialCapability;
  sublet?: SubletCapability;
}

export type PropertyTenure = 'leased' | 'owned';

export interface SubletTenantRecord {
  tenantName: BilingualText;
  weeklyRentInPiasters: number;
  startedDay: number;
}

export interface CommercialOpsState {
  stockUnits: number;
  reputation: number;
  lastOperatedDay: number;
}

export interface PropertyHolding {
  propertyId: string;
  tenure: PropertyTenure;
  acquiredDay: number;
  weeklyRentOutPiasters: number;
  subletTenant: SubletTenantRecord | null;
  commercialOps: CommercialOpsState | null;
}

export interface PropertyPortfolioState {
  primaryResidenceId: string | null;
  holdings: PropertyHolding[];
  lastWeeklySettlementDay: number;
}

export const DEFAULT_STARTING_PROPERTY_ID = 'hara_rooftop_room';
export const DEFAULT_NEIGHBORHOOD_SHOP_PROPERTY_ID = 'effendiya_books_shop';

const NPC_TENANT_POOL: Record<DistrictId, readonly BilingualText[]> = {
  sayeda_zeinab: [
    { ar: 'الأسطى محمود النجار', en: 'Usta Mahmoud the Carpenter' },
    { ar: 'السيد علي بيومي — كاتب حسابات', en: 'Sayed Ali Bayoumi — Bookkeeper' },
  ],
  bulaq: [
    { ar: 'إبراهيم أفندي — فني مطبعة', en: 'Ibrahim Effendi — Press Technician' },
    { ar: 'المعلم شحاتة التاجر', en: 'Moallem Shehata the Merchant' },
  ],
  effendiya_tram47: [
    { ar: 'كامل أفندي — موظف بالسكك الحديدية', en: 'Kamel Effendi — Railway Clerk' },
    { ar: 'الأستاذة سعاد — مدرسة لغة عربية', en: 'Miss Soad — Arabic Teacher' },
  ],
  abdeen_downtown: [
    { ar: 'الأستاذ رفيق — محامٍ شاب', en: 'Mr. Rafik — Junior Attorney' },
    { ar: 'الخواجة نقولا — تاجر أقمشة', en: 'Khawaga Nicola — Textile Dealer' },
  ],
  abbasiya: [
    { ar: 'الدكتور فؤاد — طبيب مقيم', en: 'Dr. Fouad — Resident Physician' },
    { ar: 'حسن أفندي — مهندس أشغال', en: 'Hassan Effendi — Public Works Engineer' },
  ],
  garden_city_zamalek: [
    { ar: 'السيد وجيه بك — مستشار مالي', en: 'Wagih Bey — Financial Counselor' },
    { ar: 'السيدة دولت هانم — أرملة دبلوماسي', en: 'Madame Dawlat — Diplomat Widow' },
  ],
};

export function getPropertyById(
  catalog: readonly PropertyUnit[],
  propertyId: string | null | undefined
): PropertyUnit | undefined {
  if (!propertyId) return undefined;
  return catalog.find((u) => u.id === propertyId);
}

export function getHolding(
  portfolio: PropertyPortfolioState,
  propertyId: string
): PropertyHolding | undefined {
  return portfolio.holdings.find((h) => h.propertyId === propertyId);
}

export type PropertyCapabilityFilter = 'all' | 'residential' | 'commercial' | 'mixed';

export interface PropertyFilterParams {
  districtId?: DistrictId | 'all';
  capability?: PropertyCapabilityFilter;
  maxWeeklyRentPiasters?: number;
  maxPurchasePricePiasters?: number;
}

export function filterProperties(
  catalog: readonly PropertyUnit[],
  filters: PropertyFilterParams = {}
): PropertyUnit[] {
  return catalog.filter((unit) => {
    if (
      filters.districtId &&
      filters.districtId !== 'all' &&
      unit.districtId !== filters.districtId
    ) {
      return false;
    }
    if (filters.capability === 'residential' && !unit.residential) return false;
    if (filters.capability === 'commercial' && !unit.commercial) return false;
    if (
      filters.capability === 'mixed' &&
      !(unit.residential && unit.commercial)
    ) {
      return false;
    }
    if (
      filters.maxWeeklyRentPiasters !== undefined &&
      unit.weeklyRentPiasters > filters.maxWeeklyRentPiasters
    ) {
      return false;
    }
    if (
      filters.maxPurchasePricePiasters !== undefined &&
      unit.purchasePricePiasters > filters.maxPurchasePricePiasters
    ) {
      return false;
    }
    return true;
  });
}

export function createEmptyPropertyPortfolio(): PropertyPortfolioState {
  return {
    primaryResidenceId: null,
    holdings: [],
    lastWeeklySettlementDay: 1,
  };
}

export function createInitialPropertyPortfolio(
  catalog: readonly PropertyUnit[],
  startingPropertyId: string | null = DEFAULT_STARTING_PROPERTY_ID
): PropertyPortfolioState {
  if (startingPropertyId === null) {
    return createEmptyPropertyPortfolio();
  }
  const starter =
    getPropertyById(catalog, startingPropertyId) ??
    catalog.find((u) => Boolean(u.residential)) ??
    catalog[0];

  if (!starter) {
    return createEmptyPropertyPortfolio();
  }

  return {
    primaryResidenceId: starter.residential ? starter.id : null,
    holdings: [
      {
        propertyId: starter.id,
        tenure: 'leased',
        acquiredDay: 1,
        weeklyRentOutPiasters: starter.weeklyRentPiasters,
        subletTenant: null,
        commercialOps: starter.commercial
          ? { stockUnits: 5, reputation: 10, lastOperatedDay: 0 }
          : null,
      },
    ],
    lastWeeklySettlementDay: 1,
  };
}

export interface PropertyMutationResult {
  allowed: boolean;
  reason?:
    | 'not_found'
    | 'already_held'
    | 'already_owned'
    | 'not_held'
    | 'not_residential'
    | 'not_commercial'
    | 'not_sublettable'
    | 'occupied_as_primary_home'
    | 'already_sublet'
    | 'no_tenant'
    | 'insufficient_funds'
    | 'cannot_vacate_only_home';
  costPiasters: number;
  portfolio: PropertyPortfolioState;
  unit?: PropertyUnit;
}

export function leasePropertyUnit(params: {
  portfolio: PropertyPortfolioState;
  catalog: readonly PropertyUnit[];
  propertyId: string;
  piasters: number;
  day: number;
  setAsPrimary?: boolean;
}): PropertyMutationResult {
  const unit = getPropertyById(params.catalog, params.propertyId);
  if (!unit) {
    return { allowed: false, reason: 'not_found', costPiasters: 0, portfolio: params.portfolio };
  }
  if (getHolding(params.portfolio, unit.id)) {
    return { allowed: false, reason: 'already_held', costPiasters: 0, portfolio: params.portfolio, unit };
  }
  if (params.piasters < unit.moveInDepositPiasters) {
    return {
      allowed: false,
      reason: 'insufficient_funds',
      costPiasters: 0,
      portfolio: params.portfolio,
      unit,
    };
  }

  const holding: PropertyHolding = {
    propertyId: unit.id,
    tenure: 'leased',
    acquiredDay: params.day,
    weeklyRentOutPiasters: unit.weeklyRentPiasters,
    subletTenant: null,
    commercialOps: unit.commercial
      ? { stockUnits: 5, reputation: 10, lastOperatedDay: 0 }
      : null,
  };

  const shouldSetPrimary =
    Boolean(unit.residential) &&
    (params.setAsPrimary || params.portfolio.primaryResidenceId === null);

  return {
    allowed: true,
    costPiasters: unit.moveInDepositPiasters,
    unit,
    portfolio: {
      ...params.portfolio,
      primaryResidenceId: shouldSetPrimary
        ? unit.id
        : params.portfolio.primaryResidenceId,
      holdings: [...params.portfolio.holdings, holding],
    },
  };
}

export function buyPropertyUnit(params: {
  portfolio: PropertyPortfolioState;
  catalog: readonly PropertyUnit[];
  propertyId: string;
  piasters: number;
  day: number;
  setAsPrimary?: boolean;
}): PropertyMutationResult {
  const unit = getPropertyById(params.catalog, params.propertyId);
  if (!unit) {
    return { allowed: false, reason: 'not_found', costPiasters: 0, portfolio: params.portfolio };
  }
  const existing = getHolding(params.portfolio, unit.id);
  if (existing?.tenure === 'owned') {
    return { allowed: false, reason: 'already_owned', costPiasters: 0, portfolio: params.portfolio, unit };
  }
  if (params.piasters < unit.purchasePricePiasters) {
    return {
      allowed: false,
      reason: 'insufficient_funds',
      costPiasters: 0,
      portfolio: params.portfolio,
      unit,
    };
  }

  const updatedHoldings: PropertyHolding[] = existing
    ? params.portfolio.holdings.map((h) =>
        h.propertyId === unit.id
          ? {
              ...h,
              tenure: 'owned',
              weeklyRentOutPiasters: 0,
            }
          : h
      )
    : [
        ...params.portfolio.holdings,
        {
          propertyId: unit.id,
          tenure: 'owned',
          acquiredDay: params.day,
          weeklyRentOutPiasters: 0,
          subletTenant: null,
          commercialOps: unit.commercial
            ? { stockUnits: 5, reputation: 10, lastOperatedDay: 0 }
            : null,
        },
      ];

  const shouldSetPrimary =
    Boolean(unit.residential) &&
    (params.setAsPrimary || params.portfolio.primaryResidenceId === null);

  return {
    allowed: true,
    costPiasters: unit.purchasePricePiasters,
    unit,
    portfolio: {
      ...params.portfolio,
      primaryResidenceId: shouldSetPrimary
        ? unit.id
        : params.portfolio.primaryResidenceId,
      holdings: updatedHoldings,
    },
  };
}

export function setPrimaryResidence(params: {
  portfolio: PropertyPortfolioState;
  catalog: readonly PropertyUnit[];
  propertyId: string;
}): PropertyMutationResult {
  const unit = getPropertyById(params.catalog, params.propertyId);
  if (!unit) {
    return { allowed: false, reason: 'not_found', costPiasters: 0, portfolio: params.portfolio };
  }
  if (!unit.residential) {
    return {
      allowed: false,
      reason: 'not_residential',
      costPiasters: 0,
      portfolio: params.portfolio,
      unit,
    };
  }
  const holding = getHolding(params.portfolio, unit.id);
  if (!holding) {
    return { allowed: false, reason: 'not_held', costPiasters: 0, portfolio: params.portfolio, unit };
  }
  const holdings = params.portfolio.holdings.map((h) =>
    h.propertyId === unit.id ? { ...h, subletTenant: null } : h
  );

  return {
    allowed: true,
    costPiasters: 0,
    unit,
    portfolio: {
      ...params.portfolio,
      primaryResidenceId: unit.id,
      holdings,
    },
  };
}

export function terminatePropertyLease(params: {
  portfolio: PropertyPortfolioState;
  catalog: readonly PropertyUnit[];
  propertyId: string;
}): PropertyMutationResult {
  const holding = getHolding(params.portfolio, params.propertyId);
  if (!holding || holding.tenure !== 'leased') {
    return { allowed: false, reason: 'not_held', costPiasters: 0, portfolio: params.portfolio };
  }

  const remaining = params.portfolio.holdings.filter(
    (h) => h.propertyId !== params.propertyId
  );

  let nextPrimary = params.portfolio.primaryResidenceId;
  if (nextPrimary === params.propertyId) {
    const fallbackHome = remaining.find((h) => {
      const u = getPropertyById(params.catalog, h.propertyId);
      return Boolean(u?.residential);
    });
    if (!fallbackHome) {
      return {
        allowed: false,
        reason: 'cannot_vacate_only_home',
        costPiasters: 0,
        portfolio: params.portfolio,
      };
    }
    nextPrimary = fallbackHome.propertyId;
  }

  return {
    allowed: true,
    costPiasters: 0,
    portfolio: {
      ...params.portfolio,
      primaryResidenceId: nextPrimary,
      holdings: remaining,
    },
  };
}

export function rentOutPropertyToNpc(params: {
  portfolio: PropertyPortfolioState;
  catalog: readonly PropertyUnit[];
  propertyId: string;
  day: number;
}): PropertyMutationResult {
  const unit = getPropertyById(params.catalog, params.propertyId);
  if (!unit) {
    return { allowed: false, reason: 'not_found', costPiasters: 0, portfolio: params.portfolio };
  }
  const holding = getHolding(params.portfolio, unit.id);
  if (!holding) {
    return { allowed: false, reason: 'not_held', costPiasters: 0, portfolio: params.portfolio, unit };
  }
  if (!unit.sublet?.eligibleForSublet) {
    return {
      allowed: false,
      reason: 'not_sublettable',
      costPiasters: 0,
      portfolio: params.portfolio,
      unit,
    };
  }
  if (params.portfolio.primaryResidenceId === unit.id) {
    return {
      allowed: false,
      reason: 'occupied_as_primary_home',
      costPiasters: 0,
      portfolio: params.portfolio,
      unit,
    };
  }
  if (holding.subletTenant) {
    return {
      allowed: false,
      reason: 'already_sublet',
      costPiasters: 0,
      portfolio: params.portfolio,
      unit,
    };
  }

  const pool = NPC_TENANT_POOL[unit.districtId];
  const tenantName = pool[(params.day + params.portfolio.holdings.length) % pool.length];

  const holdings = params.portfolio.holdings.map((h) =>
    h.propertyId === unit.id
      ? {
          ...h,
          subletTenant: {
            tenantName,
            weeklyRentInPiasters: unit.sublet!.expectedWeeklyRentPiasters,
            startedDay: params.day,
          },
        }
      : h
  );

  return {
    allowed: true,
    costPiasters: 0,
    unit,
    portfolio: {
      ...params.portfolio,
      holdings,
    },
  };
}

export function vacateSubletTenant(params: {
  portfolio: PropertyPortfolioState;
  propertyId: string;
}): PropertyMutationResult {
  const holding = getHolding(params.portfolio, params.propertyId);
  if (!holding) {
    return { allowed: false, reason: 'not_held', costPiasters: 0, portfolio: params.portfolio };
  }
  if (!holding.subletTenant) {
    return { allowed: false, reason: 'no_tenant', costPiasters: 0, portfolio: params.portfolio };
  }

  return {
    allowed: true,
    costPiasters: 0,
    portfolio: {
      ...params.portfolio,
      holdings: params.portfolio.holdings.map((h) =>
        h.propertyId === params.propertyId ? { ...h, subletTenant: null } : h
      ),
    },
  };
}

export interface CommercialStockResult {
  allowed: boolean;
  reason?: 'not_found' | 'not_held' | 'not_commercial' | 'invalid_units' | 'insufficient_funds' | 'sublet_active';
  costPiasters: number;
  unitsAdded: number;
  portfolio: PropertyPortfolioState;
}

export function buyCommercialStock(params: {
  portfolio: PropertyPortfolioState;
  catalog: readonly PropertyUnit[];
  propertyId: string;
  units: number;
  piasters: number;
}): CommercialStockResult {
  const unit = getPropertyById(params.catalog, params.propertyId);
  if (!unit) {
    return { allowed: false, reason: 'not_found', costPiasters: 0, unitsAdded: 0, portfolio: params.portfolio };
  }
  if (!unit.commercial) {
    return { allowed: false, reason: 'not_commercial', costPiasters: 0, unitsAdded: 0, portfolio: params.portfolio };
  }
  const holding = getHolding(params.portfolio, unit.id);
  if (!holding) {
    return { allowed: false, reason: 'not_held', costPiasters: 0, unitsAdded: 0, portfolio: params.portfolio };
  }
  if (holding.subletTenant) {
    return { allowed: false, reason: 'sublet_active', costPiasters: 0, unitsAdded: 0, portfolio: params.portfolio };
  }
  if (params.units <= 0) {
    return { allowed: false, reason: 'invalid_units', costPiasters: 0, unitsAdded: 0, portfolio: params.portfolio };
  }

  const cost = params.units * unit.commercial.stockUnitCostPiasters;
  if (params.piasters < cost) {
    return { allowed: false, reason: 'insufficient_funds', costPiasters: 0, unitsAdded: 0, portfolio: params.portfolio };
  }

  const currentOps = holding.commercialOps ?? {
    stockUnits: 0,
    reputation: 10,
    lastOperatedDay: 0,
  };
  const nextStock = Math.min(
    unit.commercial.shelfCapacity,
    currentOps.stockUnits + params.units
  );
  const actualAdded = nextStock - currentOps.stockUnits;

  return {
    allowed: true,
    costPiasters: actualAdded * unit.commercial.stockUnitCostPiasters,
    unitsAdded: actualAdded,
    portfolio: {
      ...params.portfolio,
      holdings: params.portfolio.holdings.map((h) =>
        h.propertyId === unit.id
          ? {
              ...h,
              commercialOps: {
                ...currentOps,
                stockUnits: nextStock,
              },
            }
          : h
      ),
    },
  };
}

export interface CommercialTradeResult {
  allowed: boolean;
  reason?:
    | 'not_found'
    | 'not_held'
    | 'not_commercial'
    | 'already_operated'
    | 'no_stock'
    | 'sublet_active';
  unitsSold: number;
  revenuePiasters: number;
  energyCost: number;
  portfolio: PropertyPortfolioState;
}

export function operateCommercialUnit(params: {
  portfolio: PropertyPortfolioState;
  catalog: readonly PropertyUnit[];
  propertyId: string;
  day: number;
}): CommercialTradeResult {
  const unit = getPropertyById(params.catalog, params.propertyId);
  if (!unit) {
    return { allowed: false, reason: 'not_found', unitsSold: 0, revenuePiasters: 0, energyCost: 0, portfolio: params.portfolio };
  }
  if (!unit.commercial) {
    return { allowed: false, reason: 'not_commercial', unitsSold: 0, revenuePiasters: 0, energyCost: 0, portfolio: params.portfolio };
  }
  const holding = getHolding(params.portfolio, unit.id);
  if (!holding) {
    return { allowed: false, reason: 'not_held', unitsSold: 0, revenuePiasters: 0, energyCost: 0, portfolio: params.portfolio };
  }
  if (holding.subletTenant) {
    return { allowed: false, reason: 'sublet_active', unitsSold: 0, revenuePiasters: 0, energyCost: 0, portfolio: params.portfolio };
  }

  const ops = holding.commercialOps ?? {
    stockUnits: 0,
    reputation: 10,
    lastOperatedDay: 0,
  };
  if (ops.lastOperatedDay === params.day) {
    return { allowed: false, reason: 'already_operated', unitsSold: 0, revenuePiasters: 0, energyCost: 0, portfolio: params.portfolio };
  }
  if (ops.stockUnits <= 0) {
    return { allowed: false, reason: 'no_stock', unitsSold: 0, revenuePiasters: 0, energyCost: 0, portfolio: params.portfolio };
  }

  const trafficDemand = Math.max(2, Math.round(unit.commercial.footTraffic / 20));
  const maxDemand = Math.min(10, trafficDemand + Math.floor(ops.reputation / 15));
  const unitsSold = Math.min(ops.stockUnits, maxDemand);
  const reputationBonus = Math.floor(ops.reputation / 4);
  const revenuePiasters = unitsSold * unit.commercial.retailPricePiasters + reputationBonus;

  return {
    allowed: true,
    unitsSold,
    revenuePiasters,
    energyCost: unit.commercial.dailyEnergyCost,
    portfolio: {
      ...params.portfolio,
      holdings: params.portfolio.holdings.map((h) =>
        h.propertyId === unit.id
          ? {
              ...h,
              commercialOps: {
                stockUnits: ops.stockUnits - unitsSold,
                reputation: Math.min(100, ops.reputation + 4),
                lastOperatedDay: params.day,
              },
            }
          : h
      ),
    },
  };
}

export interface WeeklyPropertyCashflowSummary {
  grossRentIncome: number;
  grossRentExpense: number;
  maintenanceCost: number;
  netWeeklyDelta: number;
}

export function summarizeWeeklyPropertyCashflow(
  portfolio: PropertyPortfolioState,
  catalog: readonly PropertyUnit[]
): WeeklyPropertyCashflowSummary {
  let grossRentIncome = 0;
  let grossRentExpense = 0;
  let maintenanceCost = 0;

  for (const holding of portfolio.holdings) {
    const unit = getPropertyById(catalog, holding.propertyId);
    if (holding.tenure === 'leased') {
      grossRentExpense += holding.weeklyRentOutPiasters;
    }
    if (holding.subletTenant) {
      grossRentIncome += holding.subletTenant.weeklyRentInPiasters;
    }
    if (holding.tenure === 'owned' || holding.subletTenant) {
      maintenanceCost += unit?.sublet?.maintenanceWeeklyPiasters ?? 0;
    }
  }

  return {
    grossRentIncome,
    grossRentExpense,
    maintenanceCost,
    netWeeklyDelta: grossRentIncome - grossRentExpense - maintenanceCost,
  };
}

export interface WeeklySettlementResult {
  settled: boolean;
  summary: WeeklyPropertyCashflowSummary;
  nextPiasters: number;
  rentOverdue: boolean;
  portfolio: PropertyPortfolioState;
}

export function settleWeeklyPropertyLedger(params: {
  portfolio: PropertyPortfolioState;
  catalog: readonly PropertyUnit[];
  piasters: number;
  day: number;
}): WeeklySettlementResult {
  const summary = summarizeWeeklyPropertyCashflow(params.portfolio, params.catalog);
  const projected = params.piasters + summary.netWeeklyDelta;

  if (projected < 0) {
    return {
      settled: false,
      summary,
      nextPiasters: params.piasters,
      rentOverdue: true,
      portfolio: params.portfolio,
    };
  }

  return {
    settled: true,
    summary,
    nextPiasters: projected,
    rentOverdue: false,
    portfolio: {
      ...params.portfolio,
      lastWeeklySettlementDay: params.day,
    },
  };
}

export function deriveDistrictFlagsForProperty(
  flags: readonly string[],
  unit: PropertyUnit
): string[] {
  const cleaned = flags.filter((f) => !f.startsWith('resides_'));
  cleaned.push(`resides_${unit.districtId}`);
  if (
    unit.districtId === 'effendiya_tram47' &&
    !cleaned.includes('moved_to_effendiya')
  ) {
    cleaned.push('moved_to_effendiya');
  }
  if (
    unit.districtId === 'garden_city_zamalek' &&
    !cleaned.includes('moved_to_villa')
  ) {
    cleaned.push('moved_to_villa');
  }
  return cleaned;
}

/**
 * T-28: Single source of truth for whether the player may enter or furnish
 * an interior residential scene (hara_room, apartment, villa_salon).
 * Access requires holding at least one un-sublet leased or owned property
 * bound to that interior location.
 */
export function hasAccessToInteriorLocation(
  portfolio: PropertyPortfolioState,
  catalog: readonly PropertyUnit[],
  interiorLocation: LocationId
): boolean {
  for (const holding of portfolio.holdings) {
    if (holding.subletTenant !== null) continue;
    const unit = getPropertyById(catalog, holding.propertyId);
    if (unit?.sceneBinding.interiorLocation === interiorLocation) {
      return true;
    }
  }
  return false;
}
