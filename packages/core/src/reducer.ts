import type {
  EquityPoint,
  LucreEvent,
  ManualPosition,
  Thesis,
  VenueId,
  VenueSnapshot,
} from "@lucre/types";

export interface PortfolioState {
  owner: string | null;
  eventCount: number;
  chainHead: string | null;
  snapshots: Partial<Record<VenueId, VenueSnapshot>>;
  theses: Record<string, Thesis>;
  manualPositions: Record<string, ManualPosition>;
  history: EquityPoint[];
}

export function emptyState(): PortfolioState {
  return {
    owner: null,
    eventCount: 0,
    chainHead: null,
    snapshots: {},
    theses: {},
    manualPositions: {},
    history: [],
  };
}

function computeLiveAndPaperEquity(
  snapshots: Partial<Record<VenueId, VenueSnapshot>>,
  manualPositions: Record<string, ManualPosition>,
): { liveEquityUsd: number; paperEquityUsd: number } {
  let liveEquityUsd = 0;
  let paperEquityUsd = 0;
  for (const [venue, snap] of Object.entries(snapshots)) {
    if (!snap) continue;
    if (venue === "alpaca_paper") {
      paperEquityUsd += snap.equityUsd;
    } else {
      liveEquityUsd += snap.equityUsd;
    }
  }
  for (const pos of Object.values(manualPositions)) {
    liveEquityUsd += pos.quantity * pos.markPrice;
  }
  return { liveEquityUsd, paperEquityUsd };
}

export function applyEvent(
  state: PortfolioState,
  event: LucreEvent,
): PortfolioState {
  const next: PortfolioState = {
    owner: state.owner,
    eventCount: state.eventCount + 1,
    chainHead: event.hash,
    snapshots: { ...state.snapshots },
    theses: { ...state.theses },
    manualPositions: { ...state.manualPositions },
    history: state.history,
  };

  switch (event.kind) {
    case "GENESIS":
      next.owner = event.payload.owner;
      return next;

    case "VENUE_SYNCED": {
      const snap = event.payload.snapshot;
      next.snapshots[snap.venue] = snap;
      const { liveEquityUsd, paperEquityUsd } = computeLiveAndPaperEquity(
        next.snapshots,
        next.manualPositions,
      );
      next.history = [
        ...state.history,
        {
          timestamp: snap.syncedAt,
          liveEquityUsd,
          paperEquityUsd,
          venue: snap.venue,
        },
      ];
      return next;
    }

    case "THESIS_SET": {
      const t = event.payload.thesis;
      next.theses[t.entityId] = t;
      return next;
    }

    case "THESIS_REMOVED": {
      delete next.theses[event.payload.entityId];
      return next;
    }

    case "MANUAL_POSITION_SET": {
      const pos = event.payload.position;
      next.manualPositions[pos.entityId] = pos;
      return next;
    }

    case "MANUAL_POSITION_REMOVED": {
      delete next.manualPositions[event.payload.entityId];
      return next;
    }
  }
}

export function reduceEvents(events: LucreEvent[]): PortfolioState {
  let state = emptyState();
  for (const ev of events) {
    state = applyEvent(state, ev);
  }
  return state;
}
