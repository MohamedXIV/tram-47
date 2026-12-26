import { z } from 'zod';
import transitRaw from '../../content/world/transit_network.json';
import { BilingualTextSchema, Point2DSchema } from '../narrative/schema';
import {
  getPlaceStage,
  isPlaceStageAtLeast,
  type KnowledgeEntry,
} from './knowledge';
import {
  hasAccessToInteriorLocation,
  type PropertyPortfolioState,
  type PropertyUnit,
} from './propertyMarket';
import type {
  BilingualText,
  LocationId,
  Point2D,
  TransitLineId,
  TransitStopId,
} from './types';

export const TransitStopSchema = z.object({
  id: z.string().min(1),
  locationId: z.string().min(1),
  wayfindingPlaceId: z.string().min(1),
  districtId: z.string().min(1),
  name: BilingualTextSchema,
  veiledLabel: BilingualTextSchema,
  mapX: z.number().min(0).max(100),
  mapY: z.number().min(0).max(100),
  spawnPosition: Point2DSchema,
  knownByDefault: z.boolean().default(false),
});

export const TransitSegmentSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  minutes: z.number().int().positive(),
});

export const TransitLineSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  vehicleType: z.enum(['tram', 'bus']),
  colorHex: z.string().min(4),
  farePiasters: z.number().int().nonnegative(),
  name: BilingualTextSchema,
  segments: z.array(TransitSegmentSchema).min(1),
});

export const TransitNetworkCatalogSchema = z.object({
  schemaVersion: z.string().min(1),
  mapTitle: BilingualTextSchema,
  mapSubtitle: BilingualTextSchema,
  transferWaitMinutes: z.number().int().nonnegative().default(5),
  transferExtraFarePiasters: z.number().int().nonnegative().default(1),
  stops: z.array(TransitStopSchema).min(1),
  lines: z.array(TransitLineSchema).min(1),
});

export type TransitStopDef = z.infer<typeof TransitStopSchema>;
export type TransitLineDef = z.infer<typeof TransitLineSchema>;
export type TransitNetworkCatalog = z.infer<typeof TransitNetworkCatalogSchema>;

export interface TransitRouteLeg {
  lineId: TransitLineId;
  lineCode: string;
  lineName: BilingualText;
  vehicleType: 'tram' | 'bus';
  colorHex: string;
  fromStopId: TransitStopId;
  toStopId: TransitStopId;
  minutes: number;
}

export interface ComputedTransitRoute {
  fromStopId: TransitStopId;
  toStopId: TransitStopId;
  targetLocationId: LocationId;
  arrivalPosition: Point2D;
  totalMinutes: number;
  totalFarePiasters: number;
  transfers: number;
  legs: TransitRouteLeg[];
}

export const DEFAULT_TRANSIT_NETWORK: TransitNetworkCatalog =
  TransitNetworkCatalogSchema.parse(transitRaw);

export function getTransitStopById(
  stopId: TransitStopId,
  catalog: TransitNetworkCatalog = DEFAULT_TRANSIT_NETWORK
): TransitStopDef | undefined {
  return catalog.stops.find((s) => s.id === stopId);
}

export function getTransitStopForLocation(
  locationId: LocationId,
  catalog: TransitNetworkCatalog = DEFAULT_TRANSIT_NETWORK
): TransitStopDef | undefined {
  return catalog.stops.find((s) => s.locationId === locationId);
}

/**
 * Epistemic Visibility Rule for the Illustrated 1947 Royal Cairo Transit Map:
 * A stop is revealed (unveiled) when:
 * - It is marked `knownByDefault`, OR
 * - The player is currently at its location, OR
 * - The player has learned at least `knows_transit` (or `visited`) in KnowledgeLedger, OR
 * - The player leases/owns a property whose exterior/interior matches this stop's location.
 * Otherwise, the stop remains softly veiled under epistemic fog until discovered.
 */
export function isTransitStopRevealed(params: {
  stop: TransitStopDef;
  playerLocation: LocationId;
  knowledgeLedger: readonly KnowledgeEntry[];
  propertyPortfolio?: PropertyPortfolioState;
  propertyCatalog?: readonly PropertyUnit[];
}): boolean {
  if (params.stop.knownByDefault) return true;
  if (params.stop.locationId === params.playerLocation) return true;

  const stageByPlace = getPlaceStage(
    params.knowledgeLedger,
    'player',
    params.stop.wayfindingPlaceId
  );
  if (isPlaceStageAtLeast(stageByPlace, 'knows_transit')) {
    return true;
  }

  const stageByLoc = getPlaceStage(
    params.knowledgeLedger,
    'player',
    params.stop.locationId
  );
  if (isPlaceStageAtLeast(stageByLoc, 'knows_transit')) {
    return true;
  }

  if (params.propertyPortfolio && params.propertyCatalog) {
    const holdsHere = params.propertyPortfolio.holdings.some((h) => {
      const unit = params.propertyCatalog!.find((u) => u.id === h.propertyId);
      return (
        unit?.sceneBinding.exteriorLocation === params.stop.locationId ||
        unit?.sceneBinding.interiorLocation === params.stop.locationId
      );
    });
    if (holdsHere) return true;
    if (
      hasAccessToInteriorLocation(
        params.propertyPortfolio,
        params.propertyCatalog,
        params.stop.locationId
      )
    ) {
      return true;
    }
  }

  return false;
}

interface GraphEdge {
  to: TransitStopId;
  line: TransitLineDef;
  minutes: number;
}

function buildGraph(catalog: TransitNetworkCatalog): Map<TransitStopId, GraphEdge[]> {
  const adj = new Map<TransitStopId, GraphEdge[]>();
  for (const stop of catalog.stops) {
    adj.set(stop.id, []);
  }
  for (const line of catalog.lines) {
    for (const seg of line.segments) {
      adj.get(seg.from)?.push({ to: seg.to, line, minutes: seg.minutes });
      adj.get(seg.to)?.push({ to: seg.from, line, minutes: seg.minutes });
    }
  }
  return adj;
}

/**
 * Pure Dijkstra shortest-time route planner across all data-driven Tram & Omnibus lines,
 * accounting for transfer wait minutes and transfer fare.
 */
export function computeTransitRoute(
  fromStopId: TransitStopId,
  toStopId: TransitStopId,
  catalog: TransitNetworkCatalog = DEFAULT_TRANSIT_NETWORK
): ComputedTransitRoute | null {
  if (fromStopId === toStopId) return null;
  const fromStop = getTransitStopById(fromStopId, catalog);
  const toStop = getTransitStopById(toStopId, catalog);
  if (!fromStop || !toStop) return null;

  const adj = buildGraph(catalog);

  interface StateNode {
    stopId: TransitStopId;
    lineId: TransitLineId | null;
    minutes: number;
    fare: number;
    transfers: number;
    legs: TransitRouteLeg[];
  }

  const bestByKey = new Map<string, number>();
  const queue: StateNode[] = [
    {
      stopId: fromStopId,
      lineId: null,
      minutes: 0,
      fare: 0,
      transfers: 0,
      legs: [],
    },
  ];

  let bestSolution: StateNode | null = null;

  while (queue.length > 0) {
    queue.sort((a, b) => a.minutes - b.minutes || a.transfers - b.transfers);
    const cur = queue.shift()!;

    if (bestSolution && cur.minutes >= bestSolution.minutes) {
      continue;
    }

    if (cur.stopId === toStopId) {
      bestSolution = cur;
      continue;
    }

    const edges = adj.get(cur.stopId) ?? [];
    for (const edge of edges) {
      const switchingLine = cur.lineId !== null && cur.lineId !== edge.line.id;
      const addedMinutes =
        edge.minutes + (switchingLine ? catalog.transferWaitMinutes : 0);
      const addedFare =
        cur.lineId === null
          ? edge.line.farePiasters
          : switchingLine
            ? catalog.transferExtraFarePiasters
            : 0;
      const nextMinutes = cur.minutes + addedMinutes;
      const nextTransfers = cur.transfers + (switchingLine ? 1 : 0);
      const key = `${edge.to}|${edge.line.id}`;
      const prevBest = bestByKey.get(key);
      if (prevBest !== undefined && prevBest <= nextMinutes) {
        continue;
      }
      bestByKey.set(key, nextMinutes);

      // Merge contiguous segments on the same line into one clean leg
      const nextLegs = cur.legs.map((l) => ({ ...l }));
      const lastLeg = nextLegs[nextLegs.length - 1];
      if (lastLeg && lastLeg.lineId === edge.line.id) {
        lastLeg.toStopId = edge.to;
        lastLeg.minutes += edge.minutes;
      } else {
        nextLegs.push({
          lineId: edge.line.id,
          lineCode: edge.line.code,
          lineName: edge.line.name,
          vehicleType: edge.line.vehicleType,
          colorHex: edge.line.colorHex,
          fromStopId: cur.stopId,
          toStopId: edge.to,
          minutes: edge.minutes,
        });
      }

      queue.push({
        stopId: edge.to,
        lineId: edge.line.id,
        minutes: nextMinutes,
        fare: cur.fare + addedFare,
        transfers: nextTransfers,
        legs: nextLegs,
      });
    }
  }

  if (!bestSolution) return null;

  return {
    fromStopId,
    toStopId,
    targetLocationId: toStop.locationId,
    arrivalPosition: { ...toStop.spawnPosition },
    totalMinutes: bestSolution.minutes,
    totalFarePiasters: bestSolution.fare,
    transfers: bestSolution.transfers,
    legs: bestSolution.legs,
  };
}
