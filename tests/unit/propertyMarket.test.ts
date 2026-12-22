import { describe, expect, it } from 'vitest';
import {
  buyCommercialStock,
  buyPropertyUnit,
  createInitialPropertyPortfolio,
  DEFAULT_NEIGHBORHOOD_SHOP_PROPERTY_ID,
  DEFAULT_STARTING_PROPERTY_ID,
  filterProperties,
  getHolding,
  leasePropertyUnit,
  operateCommercialUnit,
  rentOutPropertyToNpc,
  setPrimaryResidence,
  settleWeeklyPropertyLedger,
  summarizeWeeklyPropertyCashflow,
  terminatePropertyLease,
  vacateSubletTenant,
} from '../../src/sim/propertyMarket';
import { propertyCatalog, useGameStore } from '../../src/store/gameStore';
import {
  buildSaveSnapshot,
  parseSaveSnapshot,
  SAVE_SCHEMA_VERSION,
} from '../../src/store/saveDb';

describe('T-17 (D-12): Unified Composed Property & Tenancy Framework', () => {
  it('loads 15+ composed Cairo properties spanning residential, commercial, and mixed-use units across districts', () => {
    expect(propertyCatalog.length).toBeGreaterThanOrEqual(15);

    const residential = filterProperties(propertyCatalog, {
      capability: 'residential',
    });
    const commercial = filterProperties(propertyCatalog, {
      capability: 'commercial',
    });
    const mixed = filterProperties(propertyCatalog, { capability: 'mixed' });

    expect(residential.length).toBeGreaterThanOrEqual(10);
    expect(commercial.length).toBeGreaterThanOrEqual(5);
    expect(mixed.length).toBeGreaterThanOrEqual(3);

    // Mixed-use buildings carry both residential and commercial capabilities without inheritance
    for (const unit of mixed) {
      expect(unit.residential).toBeDefined();
      expect(unit.commercial).toBeDefined();
    }
  });

  it('supports owning/leasing multiple units, switching primary home, and earning passive weekly rent from NPC tenants', () => {
    let portfolio = createInitialPropertyPortfolio(
      propertyCatalog,
      DEFAULT_STARTING_PROPERTY_ID
    );
    expect(portfolio.primaryResidenceId).toBe(DEFAULT_STARTING_PROPERTY_ID);
    expect(portfolio.holdings.length).toBe(1);

    // Buy a second flat in Effendiya without moving in yet
    const buyEff = buyPropertyUnit({
      portfolio,
      catalog: propertyCatalog,
      propertyId: 'effendiya_second_floor',
      piasters: 2000,
      day: 3,
      setAsPrimary: false,
    });
    expect(buyEff.allowed).toBe(true);
    expect(buyEff.costPiasters).toBe(1520);
    portfolio = buyEff.portfolio;
    expect(portfolio.holdings.length).toBe(2);
    expect(getHolding(portfolio, 'effendiya_second_floor')?.tenure).toBe('owned');

    // Rent out the owned Effendiya flat to an NPC tenant for weekly passive income
    const sublet = rentOutPropertyToNpc({
      portfolio,
      catalog: propertyCatalog,
      propertyId: 'effendiya_second_floor',
      day: 4,
    });
    expect(sublet.allowed).toBe(true);
    portfolio = sublet.portfolio;
    const rentedHolding = getHolding(portfolio, 'effendiya_second_floor');
    expect(rentedHolding?.subletTenant?.weeklyRentInPiasters).toBe(88);

    // Cannot rent out the unit currently occupied as primary home
    const blockedPrimary = rentOutPropertyToNpc({
      portfolio,
      catalog: propertyCatalog,
      propertyId: DEFAULT_STARTING_PROPERTY_ID,
      day: 4,
    });
    expect(blockedPrimary.allowed).toBe(false);
    expect(blockedPrimary.reason).toBe('occupied_as_primary_home');

    // Weekly cashflow: +88 income - 30 hara lease - 10 effendiya maintenance = +48 net passive profit!
    const cashflow = summarizeWeeklyPropertyCashflow(portfolio, propertyCatalog);
    expect(cashflow.grossRentIncome).toBe(88);
    expect(cashflow.grossRentExpense).toBe(30);
    expect(cashflow.maintenanceCost).toBe(10);
    expect(cashflow.netWeeklyDelta).toBe(48);

    const settlement = settleWeeklyPropertyLedger({
      portfolio,
      catalog: propertyCatalog,
      piasters: 100,
      day: 7,
    });
    expect(settlement.settled).toBe(true);
    expect(settlement.nextPiasters).toBe(148);

    // Move primary home into the owned Effendiya flat (vacates tenant automatically), then terminate old Hara lease
    const moved = setPrimaryResidence({
      portfolio,
      catalog: propertyCatalog,
      propertyId: 'effendiya_second_floor',
    });
    expect(moved.allowed).toBe(true);
    expect(moved.portfolio.primaryResidenceId).toBe('effendiya_second_floor');
    expect(
      getHolding(moved.portfolio, 'effendiya_second_floor')?.subletTenant
    ).toBeNull();

    const ended = terminatePropertyLease({
      portfolio: moved.portfolio,
      catalog: propertyCatalog,
      propertyId: DEFAULT_STARTING_PROPERTY_ID,
    });
    expect(ended.allowed).toBe(true);
    expect(ended.portfolio.holdings.length).toBe(1);
  });

  it('runs unified commercial operations on both pure shopfronts and mixed-use buildings', () => {
    let portfolio = createInitialPropertyPortfolio(propertyCatalog);

    // Lease a mixed-use corner building (residential + commercial)
    const leasedMixed = leasePropertyUnit({
      portfolio,
      catalog: propertyCatalog,
      propertyId: 'hara_spice_shop_mixed',
      piasters: 300,
      day: 2,
      setAsPrimary: false,
    });
    expect(leasedMixed.allowed).toBe(true);
    portfolio = leasedMixed.portfolio;

    // Restock and operate the mixed-use shop
    const restock = buyCommercialStock({
      portfolio,
      catalog: propertyCatalog,
      propertyId: 'hara_spice_shop_mixed',
      units: 5,
      piasters: 200,
    });
    expect(restock.allowed).toBe(true);
    expect(restock.unitsAdded).toBe(5);
    portfolio = restock.portfolio;

    const trade = operateCommercialUnit({
      portfolio,
      catalog: propertyCatalog,
      propertyId: 'hara_spice_shop_mixed',
      day: 2,
    });
    expect(trade.allowed).toBe(true);
    expect(trade.revenuePiasters).toBeGreaterThan(0);
    portfolio = trade.portfolio;

    // Renting out the commercial unit blocks self-operation until tenant vacates
    const sublet = rentOutPropertyToNpc({
      portfolio,
      catalog: propertyCatalog,
      propertyId: 'hara_spice_shop_mixed',
      day: 3,
    });
    expect(sublet.allowed).toBe(true);
    const blockedOp = operateCommercialUnit({
      portfolio: sublet.portfolio,
      catalog: propertyCatalog,
      propertyId: 'hara_spice_shop_mixed',
      day: 3,
    });
    expect(blockedOp.allowed).toBe(false);
    expect(blockedOp.reason).toBe('sublet_active');

    const vacated = vacateSubletTenant({
      portfolio: sublet.portfolio,
      propertyId: 'hara_spice_shop_mixed',
    });
    expect(vacated.allowed).toBe(true);
  });

  it('persists PropertyPortfolioState in v2 saves and cleanly rejects legacy v1 saves (D-16)', () => {
    const initial = createInitialPropertyPortfolio(propertyCatalog);
    const leased = leasePropertyUnit({
      portfolio: initial,
      catalog: propertyCatalog,
      propertyId: DEFAULT_NEIGHBORHOOD_SHOP_PROPERTY_ID,
      piasters: 500,
      day: 2,
    });

    const snap = buildSaveSnapshot({
      day: 3,
      timeSlot: 'morning',
      energy: 92,
      piasters: 200,
      rentAmountPiasters: 90,
      nextRentDay: 7,
      rentOverdue: false,
      activeJobId: null,
      jobHiredDay: null,
      workedDay: 0,
      shiftsCompleted: 0,
      flags: ['unemployed', 'resides_sayeda_zeinab'],
      seenLineIds: [],
      dialogueSeed: 47,
      lastReadPaperDay: 1,
      propertyPortfolio: leased.portfolio,
      location: 'hara_alley',
      furniture: [{ id: 'radio_table', x: -2.2, z: 1.6 }],
      language: 'ar',
      visualMode: 'monochrome',
    });
    expect(snap.schemaVersion).toBe(SAVE_SCHEMA_VERSION);

    const parsed = parseSaveSnapshot(snap);
    expect(parsed).not.toBeNull();
    expect(parsed?.state.propertyPortfolio.holdings.length).toBe(2);

    // Pre-release save policy (D-16): reject incompatible v1 saves cleanly
    const legacyV1 = { ...snap, schemaVersion: 1 };
    expect(parseSaveSnapshot(legacyV1)).toBeNull();
  });

  it('integrates lease, buy, sublet, and commercial trade through useGameStore', () => {
    const freshPortfolio = createInitialPropertyPortfolio(propertyCatalog);
    useGameStore.setState({
      day: 2,
      piasters: 2000,
      energy: 100,
      propertyPortfolio: freshPortfolio,
      location: 'street',
    });

    expect(
      useGameStore
        .getState()
        .buyProperty(DEFAULT_NEIGHBORHOOD_SHOP_PROPERTY_ID, false)
    ).toBe(true);
    expect(
      useGameStore
        .getState()
        .operateCommercialProperty(DEFAULT_NEIGHBORHOOD_SHOP_PROPERTY_ID)
    ).toBe(true);
    expect(
      useGameStore
        .getState()
        .rentOutProperty(DEFAULT_NEIGHBORHOOD_SHOP_PROPERTY_ID)
    ).toBe(true);
    expect(
      getHolding(
        useGameStore.getState().propertyPortfolio,
        DEFAULT_NEIGHBORHOOD_SHOP_PROPERTY_ID
      )?.subletTenant
    ).not.toBeNull();
  });
});
