import { useEffect, useMemo, useState } from 'react';
import { Bus, Clock, Compass, MapPin, Ticket, TramFront, X } from 'lucide-react';
import strings from '../../content/i18n/strings.json';
import {
  formatDurationMinutes,
  formatPiasters,
  toArabicDigits,
} from '../sim/clock';
import {
  computeTransitRoute,
  DEFAULT_TRANSIT_NETWORK,
  getTransitStopById,
  getTransitStopForLocation,
  isTransitStopRevealed,
} from '../sim/transitNetwork';
import type { TransitStopId } from '../sim/types';
import { propertyCatalog, useGameStore } from '../store/gameStore';

export function TransitMapModal() {
  const {
    language,
    location,
    piasters,
    knowledgeLedger,
    propertyPortfolio,
    transitMapOpen,
    activeTransitStopId,
    closeTransitMap,
    boardTransitToStop,
  } = useGameStore();

  const [selectedStopId, setSelectedStopId] = useState<TransitStopId | null>(null);

  const originStop = useMemo(() => {
    if (activeTransitStopId) {
      const byId = getTransitStopById(activeTransitStopId);
      if (byId) return byId;
    }
    return getTransitStopForLocation(location) ?? DEFAULT_TRANSIT_NETWORK.stops[0];
  }, [activeTransitStopId, location]);

  useEffect(() => {
    if (!transitMapOpen) {
      setSelectedStopId(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTransitMap();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [transitMapOpen, closeTransitMap]);

  if (!transitMapOpen) return null;

  const t = strings[language];
  const tr = t.transit;
  const isAr = language === 'ar';

  const revealedMap = new Map<string, boolean>();
  for (const stop of DEFAULT_TRANSIT_NETWORK.stops) {
    revealedMap.set(
      stop.id,
      isTransitStopRevealed({
        stop,
        playerLocation: location,
        knowledgeLedger,
        propertyPortfolio,
        propertyCatalog,
      })
    );
  }

  const selectedStop = selectedStopId
    ? getTransitStopById(selectedStopId) ?? null
    : null;
  const selectedIsRevealed = selectedStop
    ? Boolean(revealedMap.get(selectedStop.id))
    : false;
  const selectedIsOrigin = selectedStop?.id === originStop.id;

  const activeRoute =
    selectedStop && selectedIsRevealed && !selectedIsOrigin
      ? computeTransitRoute(originStop.id, selectedStop.id)
      : null;

  const canAffordRoute = activeRoute
    ? piasters >= activeRoute.totalFarePiasters
    : false;

  const stopLookup = new Map(
    DEFAULT_TRANSIT_NETWORK.stops.map((s) => [s.id, s])
  );

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={tr.title}
    >
      <div className="modal-card transit-modal-card">
        <header className="modal-header">
          <div>
            <p className="rules-kicker">{tr.kicker}</p>
            <h2 className="modal-title">
              <Compass size={20} />
              <span>{DEFAULT_TRANSIT_NETWORK.mapTitle[language]}</span>
            </h2>
            <p className="modal-subtitle">
              {DEFAULT_TRANSIT_NETWORK.mapSubtitle[language]}
            </p>
          </div>
          <button
            type="button"
            className="btn-chip"
            onClick={closeTransitMap}
            aria-label={t.actions.close}
          >
            <X size={15} />
            <span>{t.actions.close}</span>
          </button>
        </header>

        <div className="transit-layout">
          {/* Illustrated 1947 Royal Cairo Cartographic Map */}
          <section className="transit-map-panel" aria-label={tr.title}>
            <div className="transit-map-canvas">
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="transit-map-svg"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="cairoParchment" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#efe3c8" />
                    <stop offset="55%" stopColor="#e4d2ad" />
                    <stop offset="100%" stopColor="#d4be92" />
                  </linearGradient>
                  <linearGradient id="nileWater" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#8ba9ad" />
                    <stop offset="100%" stopColor="#6f8d93" />
                  </linearGradient>
                </defs>

                {/* Vintage Parchment Field */}
                <rect x="0" y="0" width="100" height="100" fill="url(#cairoParchment)" />

                {/* Subtle Survey Grid */}
                <g stroke="#b89f74" strokeWidth="0.22" strokeOpacity="0.45">
                  <line x1="20" y1="0" x2="20" y2="100" />
                  <line x1="40" y1="0" x2="40" y2="100" />
                  <line x1="60" y1="0" x2="60" y2="100" />
                  <line x1="80" y1="0" x2="80" y2="100" />
                  <line x1="0" y1="25" x2="100" y2="25" />
                  <line x1="0" y1="50" x2="100" y2="50" />
                  <line x1="0" y1="75" x2="100" y2="75" />
                </g>

                {/* Nile River & Gezira Island (Zamalek) */}
                <path
                  d="M 18 0 C 26 24, 30 42, 26 62 C 23 78, 17 90, 14 100 L 29 100 C 33 88, 38 72, 39 54 C 40 34, 35 16, 30 0 Z"
                  fill="url(#nileWater)"
                  opacity="0.78"
                />
                <ellipse
                  cx="26.5"
                  cy="35"
                  rx="6.2"
                  ry="16.5"
                  fill="#dfcca3"
                  stroke="#6f8d93"
                  strokeWidth="0.8"
                />
                {/* Qasr El-Nil / Zamalek Bridge */}
                <line
                  x1="28"
                  y1="38"
                  x2="42"
                  y2="41"
                  stroke="#745836"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />

                {/* Transit Lines (Data-Driven from transit_network.json) */}
                {DEFAULT_TRANSIT_NETWORK.lines.map((line) =>
                  line.segments.map((seg) => {
                    const a = stopLookup.get(seg.from);
                    const b = stopLookup.get(seg.to);
                    if (!a || !b) return null;
                    const bothKnown =
                      Boolean(revealedMap.get(a.id)) &&
                      Boolean(revealedMap.get(b.id));
                    const isHighlighted = Boolean(
                      activeRoute?.legs.some((leg) => leg.lineId === line.id)
                    );
                    return (
                      <line
                        key={`${line.id}_${seg.from}_${seg.to}`}
                        x1={a.mapX}
                        y1={a.mapY}
                        x2={b.mapX}
                        y2={b.mapY}
                        stroke={line.colorHex}
                        strokeWidth={isHighlighted ? 2.1 : 1.25}
                        strokeDasharray={
                          bothKnown
                            ? line.vehicleType === 'bus'
                              ? '3 1.4'
                              : undefined
                            : '1.6 1.8'
                        }
                        strokeOpacity={
                          isHighlighted ? 0.96 : bothKnown ? 0.78 : 0.34
                        }
                        strokeLinecap="round"
                      />
                    );
                  })
                )}

                {/* Vintage Double Cartographic Border */}
                <rect
                  x="1.5"
                  y="1.5"
                  width="97"
                  height="97"
                  fill="none"
                  stroke="#6e5434"
                  strokeWidth="0.65"
                />
                <rect
                  x="3"
                  y="3"
                  width="94"
                  height="94"
                  fill="none"
                  stroke="#8b6f47"
                  strokeWidth="0.3"
                />
              </svg>

              {/* Interactive Stop Pins overlaid on Map Coordinates */}
              {DEFAULT_TRANSIT_NETWORK.stops.map((stop) => {
                const isRevealed = Boolean(revealedMap.get(stop.id));
                const isOrigin = stop.id === originStop.id;
                const isSelected = stop.id === selectedStopId;
                const displayName = isRevealed
                  ? stop.name[language]
                  : stop.veiledLabel[language];

                return (
                  <button
                    key={stop.id}
                    type="button"
                    className={`transit-stop-btn ${
                      isOrigin
                        ? 'transit-stop-current'
                        : isRevealed
                          ? 'transit-stop-known'
                          : 'transit-stop-veiled'
                    } ${isSelected ? 'transit-stop-selected' : ''}`}
                    style={{
                      left: `${stop.mapX}%`,
                      top: `${stop.mapY}%`,
                    }}
                    onClick={() => setSelectedStopId(stop.id)}
                    aria-pressed={isSelected}
                    title={displayName}
                  >
                    <MapPin size={13} />
                    <span className="transit-stop-label">{displayName}</span>
                  </button>
                );
              })}
            </div>

            <div className="transit-map-legend">
              {DEFAULT_TRANSIT_NETWORK.lines.map((line) => (
                <span key={line.id} className="transit-legend-item">
                  <span
                    className="transit-legend-dot"
                    style={{ backgroundColor: line.colorHex }}
                  />
                  <span>{line.name[language]}</span>
                </span>
              ))}
              <span className="transit-legend-item">
                <span className="transit-legend-dot transit-legend-known" />
                <span>{tr.legendKnown}</span>
              </span>
              <span className="transit-legend-item">
                <span className="transit-legend-dot transit-legend-unknown" />
                <span>{tr.legendUnknown}</span>
              </span>
            </div>
          </section>

          {/* Ticket & Route Inspection Panel */}
          <aside className="transit-ticket-panel">
            <div className="transit-ticket-card">
              <div className="transit-ticket-header">
                <span className="rules-kicker">{tr.currentStop}</span>
                <strong>{originStop.name[language]}</strong>
              </div>

              {!selectedStop ? (
                <p className="transit-empty-state">{tr.selectDestination}</p>
              ) : selectedIsOrigin ? (
                <p className="transit-empty-state">{tr.alreadyHere}</p>
              ) : !selectedIsRevealed ? (
                <div className="transit-veiled-note">
                  <strong>{selectedStop.veiledLabel[language]}</strong>
                  <p>{tr.stopUnrevealed}</p>
                </div>
              ) : activeRoute ? (
                <>
                  <div className="transit-ticket-header">
                    <span className="rules-kicker">{tr.knownStop}</span>
                    <strong>{selectedStop.name[language]}</strong>
                  </div>

                  <div className="transit-line-pills">
                    {activeRoute.legs.map((leg, idx) => (
                      <span
                        key={`${leg.lineId}_${idx}`}
                        className="transit-line-pill"
                        style={{ borderColor: leg.colorHex }}
                      >
                        {leg.vehicleType === 'tram' ? (
                          <TramFront size={13} />
                        ) : (
                          <Bus size={13} />
                        )}
                        <span>{leg.lineName[language]}</span>
                      </span>
                    ))}
                  </div>

                  <div className="transit-ticket-rows tabular-nums">
                    <div className="transit-ticket-row">
                      <span>
                        <Clock size={14} /> {tr.durationLabel}
                      </span>
                      <strong>
                        {formatDurationMinutes(activeRoute.totalMinutes, language)}
                      </strong>
                    </div>
                    <div className="transit-ticket-row">
                      <span>
                        <Ticket size={14} /> {tr.fareLabel}
                      </span>
                      <strong>
                        {formatPiasters(activeRoute.totalFarePiasters, language)}
                      </strong>
                    </div>
                    <div className="transit-ticket-row">
                      <span>{tr.routeLines}</span>
                      <strong>
                        {activeRoute.transfers === 0
                          ? tr.directTrip
                          : `${
                              isAr
                                ? toArabicDigits(activeRoute.transfers)
                                : activeRoute.transfers
                            } ${tr.transfersLabel}`}
                      </strong>
                    </div>
                  </div>

                  {!canAffordRoute && (
                    <p className="transit-veiled-note">{tr.insufficientFare}</p>
                  )}

                  <button
                    type="button"
                    className="btn-primary"
                    disabled={!canAffordRoute}
                    onClick={() => boardTransitToStop(selectedStop.id)}
                  >
                    <TramFront size={15} />
                    <span>{tr.boardBtn}</span>
                  </button>
                </>
              ) : null}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
