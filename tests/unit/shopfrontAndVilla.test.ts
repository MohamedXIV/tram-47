import { describe, expect, it } from 'vitest';
import {
  evaluateInteractionGate,
  getInteractablesForLocation,
  isWorldInputLocked,
} from '../../src/sim/interactions';
import {
  DEFAULT_SHOPFRONT_STATE,
  evaluateShopLease,
  evaluateShopStockPurchase,
  runShopfrontTradeDay,
  SHOPFRONT_LEASE_COST_PIASTERS,
} from '../../src/sim/shopfront';
import { useGameStore } from '../../src/store/gameStore';
import { parseSaveSnapshot } from '../../src/store/saveDb';

describe('T-16 Rentable Neighborhood Shopfront & Tier 3 Villa', () => {
  it('validates shopfront lease, restock, and daily trade economics', () => {
    expect(
      evaluateShopLease({ owned: false, piasters: SHOPFRONT_LEASE_COST_PIASTERS - 1 })
    ).toEqual({ allowed: false, reason: 'insufficient_funds' });

    expect(
      evaluateShopLease({ owned: false, piasters: SHOPFRONT_LEASE_COST_PIASTERS })
    ).toEqual({ allowed: true, cost: SHOPFRONT_LEASE_COST_PIASTERS });

    expect(
      evaluateShopStockPurchase({ owned: true, piasters: 100, units: 5 })
    ).toEqual({ allowed: true, cost: 75, units: 5 });

    const trade = runShopfrontTradeDay({
      shop: { owned: true, stockUnits: 5, reputation: 15, lastOperatedDay: 0 },
      day: 3,
    });
    expect(trade.allowed).toBe(true);
    expect(trade.unitsSold).toBeGreaterThan(0);
    expect(trade.revenuePiasters).toBeGreaterThan(0);
    expect(trade.nextState.lastOperatedDay).toBe(3);
    expect(trade.nextState.reputation).toBeGreaterThan(15);

    const repeatTrade = runShopfrontTradeDay({
      shop: trade.nextState,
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

  it('registers Tier 3 Zamalek Villa garden and salon interactables', () => {
    const gardenIds = getInteractablesForLocation('villa_garden').map((i) => i.id);
    expect(gardenIds).toContain('villa_street_gate');
    expect(gardenIds).toContain('villa_salon_door');

    const salonIds = getInteractablesForLocation('villa_salon').map((i) => i.id);
    expect(salonIds).toContain('villa_exit_door');
    expect(salonIds).toContain('villa_bed');
    expect(salonIds).toContain('villa_newspaper_desk');
  });

  it('gates store shopfront mutations by location and open modal state', () => {
    useGameStore.setState({
      location: 'hara_alley',
      shopfrontOpen: false,
      piasters: 500,
      shopfront: { ...DEFAULT_SHOPFRONT_STATE },
    });
    expect(useGameStore.getState().leaseNeighborhoodShop()).toBe(false);

    useGameStore.setState({
      location: 'street',
      shopfrontOpen: true,
      piasters: 500,
      shopfront: { ...DEFAULT_SHOPFRONT_STATE },
    });
    expect(useGameStore.getState().leaseNeighborhoodShop()).toBe(true);
    expect(useGameStore.getState().shopfront.owned).toBe(true);
    expect(useGameStore.getState().operateNeighborhoodShop()).toBe(true);
  });

  it('keeps backward compatibility for legacy saves without shopfront field', () => {
    const legacySave = {
      schemaVersion: 1,
      savedAt: '2026-01-01T00:00:00.000Z',
      state: {
        day: 4,
        timeSlot: 'morning',
        energy: 90,
        piasters: 240,
        rentAmountPiasters: 120,
        nextRentDay: 7,
        rentOverdue: false,
        activeJobId: null,
        jobHiredDay: null,
        flags: [],
        seenLineIds: [],
        dialogueSeed: 47,
        lastReadPaperDay: 1,
        location: 'street',
        furniture: [{ id: 'radio_table', x: -2.2, z: 1.6 }],
        language: 'ar',
        visualMode: 'monochrome',
      },
    };
    const parsed = parseSaveSnapshot(legacySave);
    expect(parsed).not.toBeNull();
    expect(parsed?.state.shopfront).toEqual(DEFAULT_SHOPFRONT_STATE);
  });
});
