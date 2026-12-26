import { describe, expect, it } from 'vitest';
import {
  evaluateInteractionGate,
  getInteractablesForLocation,
  isWorldInputLocked,
} from '../../src/sim/interactions';
import {
  buyCommercialStock,
  createInitialPropertyPortfolio,
  DEFAULT_NEIGHBORHOOD_SHOP_PROPERTY_ID,
  getHolding,
  leasePropertyUnit,
  operateCommercialUnit,
} from '../../src/sim/propertyMarket';
import { propertyCatalog, useGameStore } from '../../src/store/gameStore';

describe('Commercial Shopfront & Zamalek Villa Interactables (Composed)', () => {
  it('validates commercial unit lease, restock, and daily trade economics', () => {
    const initial = createInitialPropertyPortfolio(propertyCatalog);

    const blockedLease = leasePropertyUnit({
      portfolio: initial,
      catalog: propertyCatalog,
      propertyId: DEFAULT_NEIGHBORHOOD_SHOP_PROPERTY_ID,
      piasters: 299,
      day: 1,
    });
    expect(blockedLease.allowed).toBe(false);
    expect(blockedLease.reason).toBe('insufficient_funds');

    const leased = leasePropertyUnit({
      portfolio: initial,
      catalog: propertyCatalog,
      propertyId: DEFAULT_NEIGHBORHOOD_SHOP_PROPERTY_ID,
      piasters: 300,
      day: 1,
    });
    expect(leased.allowed).toBe(true);
    expect(leased.costPiasters).toBe(300);

    const restock = buyCommercialStock({
      portfolio: leased.portfolio,
      catalog: propertyCatalog,
      propertyId: DEFAULT_NEIGHBORHOOD_SHOP_PROPERTY_ID,
      units: 5,
      piasters: 100,
    });
    expect(restock.allowed).toBe(true);
    expect(restock.costPiasters).toBe(75);
    expect(restock.unitsAdded).toBe(5);

    const trade = operateCommercialUnit({
      portfolio: restock.portfolio,
      catalog: propertyCatalog,
      propertyId: DEFAULT_NEIGHBORHOOD_SHOP_PROPERTY_ID,
      day: 3,
    });
    expect(trade.allowed).toBe(true);
    expect(trade.unitsSold).toBeGreaterThan(0);
    expect(trade.revenuePiasters).toBeGreaterThan(0);

    const repeatTrade = operateCommercialUnit({
      portfolio: trade.portfolio,
      catalog: propertyCatalog,
      propertyId: DEFAULT_NEIGHBORHOOD_SHOP_PROPERTY_ID,
      day: 3,
    });
    expect(repeatTrade.allowed).toBe(false);
    expect(repeatTrade.reason).toBe('already_operated');
  });

  it('enforces spatial gating and world-input lock for neighborhood_shopfront', () => {
    const blockedWrongLoc = evaluateInteractionGate({
      interactableId: 'neighborhood_shopfront',
      playerLocation: 'hara_alley',
      playerPosition: { x: 9.4, z: 0.9 },
      locked: false,
    });
    expect(blockedWrongLoc.allowed).toBe(false);

    const blockedFar = evaluateInteractionGate({
      interactableId: 'neighborhood_shopfront',
      playerLocation: 'street',
      playerPosition: { x: 0, z: 0.4 },
      locked: false,
    });
    expect(blockedFar.allowed).toBe(false);

    const allowed = evaluateInteractionGate({
      interactableId: 'neighborhood_shopfront',
      playerLocation: 'street',
      playerPosition: { x: 9.2, z: 0.4 },
      locked: false,
    });
    expect(allowed.allowed).toBe(true);

    expect(
      isWorldInputLocked({
        activeDialogue: null,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        shopfrontOpen: true,
        savesOpen: false,
      })
    ).toBe(true);
  });

  it('registers Zamalek Villa garden and salon interactables', () => {
    const gardenIds = getInteractablesForLocation('villa_garden').map((i) => i.id);
    expect(gardenIds).toContain('villa_bus_stop');
    expect(gardenIds).not.toContain('villa_street_gate');
    expect(gardenIds).toContain('villa_salon_door');

    const salonIds = getInteractablesForLocation('villa_salon').map((i) => i.id);
    expect(salonIds).toContain('villa_exit_door');
    expect(salonIds).toContain('villa_bed');
    expect(salonIds).toContain('villa_newspaper_desk');
  });

  it('leases and operates neighborhood shopfront through unified store actions', () => {
    useGameStore.setState({
      location: 'street',
      day: 4,
      piasters: 500,
      propertyPortfolio: createInitialPropertyPortfolio(propertyCatalog),
    });

    expect(
      useGameStore
        .getState()
        .leaseProperty(DEFAULT_NEIGHBORHOOD_SHOP_PROPERTY_ID, false)
    ).toBe(true);
    expect(
      getHolding(
        useGameStore.getState().propertyPortfolio,
        DEFAULT_NEIGHBORHOOD_SHOP_PROPERTY_ID
      )?.tenure
    ).toBe('leased');
    expect(
      useGameStore
        .getState()
        .operateCommercialProperty(DEFAULT_NEIGHBORHOOD_SHOP_PROPERTY_ID)
    ).toBe(true);
  });
});
