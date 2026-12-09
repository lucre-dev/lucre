import { z } from "zod";

export const VenueIdSchema = z.enum([
  "exotic",
  "alpaca_live",
  "alpaca_paper",
  "manual",
]);
export type VenueId = z.infer<typeof VenueIdSchema>;

export const InstrumentKindSchema = z.enum(["spot", "perp", "cash"]);
export type InstrumentKind = z.infer<typeof InstrumentKindSchema>;

export const SideSchema = z.enum(["long", "short"]);
export type Side = z.infer<typeof SideSchema>;

export const ThemeSchema = z.enum([
  "robotics",
  "china_ai",
  "frontier_ai",
  "semis",
  "us_tech",
  "china_tech",
  "crypto",
  "macro",
  "cash",
  "other",
]);
export type Theme = z.infer<typeof ThemeSchema>;

export const GeographySchema = z.enum(["US", "China", "Korea", "Global"]);
export type Geography = z.infer<typeof GeographySchema>;

export const ConvictionSchema = z.enum(["high", "medium", "low"]);
export type Conviction = z.infer<typeof ConvictionSchema>;

export const PerpDetailsSchema = z.object({
  orderbookId: z.string(),
  marginUsd: z.number(),
  leverage: z.number(),
  liquidationPrice: z.number(),
  fundingRate8h: z.number(),
  /** Signed annualized carry from trader's perspective (+ = earning, - = paying). */
  fundingCarryAprPct: z.number(),
  /** Signed cumulative funding USD from trader's perspective (+ = earned, - = paid). */
  netFundingUsd: z.number(),
});
export type PerpDetails = z.infer<typeof PerpDetailsSchema>;

export const VenuePositionSchema = z.object({
  venue: VenueIdSchema,
  symbol: z.string(),
  entityId: z.string(),
  name: z.string(),
  kind: InstrumentKindSchema,
  side: SideSchema,
  quantity: z.number(),
  entryPrice: z.number(),
  markPrice: z.number(),
  notionalUsd: z.number(),
  costBasisUsd: z.number(),
  unrealizedPnlUsd: z.number(),
  unrealizedPnlPct: z.number(),
  realizedPnlUsd: z.number(),
  theme: ThemeSchema.optional(),
  geo: GeographySchema.optional(),
  perp: PerpDetailsSchema.optional(),
});
export type VenuePosition = z.infer<typeof VenuePositionSchema>;

export const VenueFillSchema = z.object({
  id: z.string(),
  venue: VenueIdSchema,
  symbol: z.string(),
  entityId: z.string(),
  side: z.enum(["buy", "sell"]),
  quantity: z.number(),
  price: z.number(),
  notionalUsd: z.number(),
  feeUsd: z.number(),
  timestamp: z.string(),
});
export type VenueFill = z.infer<typeof VenueFillSchema>;

export const VenueSnapshotSchema = z.object({
  venue: VenueIdSchema,
  accountRef: z.string(),
  syncedAt: z.string(),
  equityUsd: z.number(),
  cashUsd: z.number(),
  withdrawableCashUsd: z.number(),
  netDepositsUsd: z.number().nullable(),
  buyingPowerUsd: z.number().nullable(),
  unrealizedPnlUsd: z.number(),
  positions: z.array(VenuePositionSchema),
  recentFills: z.array(VenueFillSchema),
});
export type VenueSnapshot = z.infer<typeof VenueSnapshotSchema>;

export const ThesisSchema = z.object({
  entityId: z.string(),
  summary: z.string().min(1),
  exitCondition: z.string().optional(),
  conviction: ConvictionSchema,
  horizon: z.string().optional(),
  updatedAt: z.string(),
});
export type Thesis = z.infer<typeof ThesisSchema>;

export const ManualPositionSchema = z.object({
  entityId: z.string(),
  symbol: z.string(),
  name: z.string(),
  quantity: z.number().positive(),
  entryPrice: z.number().nonnegative(),
  markPrice: z.number().nonnegative(),
  theme: ThemeSchema.optional(),
  geo: GeographySchema.optional(),
  notes: z.string().optional(),
  updatedAt: z.string(),
});
export type ManualPosition = z.infer<typeof ManualPositionSchema>;

export const SCHEMA_VERSION = 1 as const;

const EventBase = {
  id: z.string().min(1),
  seq: z.number().int().nonnegative(),
  createdAt: z.string(),
  schemaVersion: z.literal(SCHEMA_VERSION),
  prevHash: z.string().nullable(),
  hash: z.string().min(1),
};

export const GenesisEventSchema = z.object({
  ...EventBase,
  kind: z.literal("GENESIS"),
  payload: z.object({
    owner: z.string(),
    note: z.string().optional(),
  }),
});

export const VenueSyncedEventSchema = z.object({
  ...EventBase,
  kind: z.literal("VENUE_SYNCED"),
  payload: z.object({
    snapshot: VenueSnapshotSchema,
  }),
});

export const ThesisSetEventSchema = z.object({
  ...EventBase,
  kind: z.literal("THESIS_SET"),
  payload: z.object({
    thesis: ThesisSchema,
  }),
});

export const ThesisRemovedEventSchema = z.object({
  ...EventBase,
  kind: z.literal("THESIS_REMOVED"),
  payload: z.object({
    entityId: z.string(),
  }),
});

export const ManualPositionSetEventSchema = z.object({
  ...EventBase,
  kind: z.literal("MANUAL_POSITION_SET"),
  payload: z.object({
    position: ManualPositionSchema,
  }),
});

export const ManualPositionRemovedEventSchema = z.object({
  ...EventBase,
  kind: z.literal("MANUAL_POSITION_REMOVED"),
  payload: z.object({
    entityId: z.string(),
  }),
});

export const LucreEventSchema = z.discriminatedUnion("kind", [
  GenesisEventSchema,
  VenueSyncedEventSchema,
  ThesisSetEventSchema,
  ThesisRemovedEventSchema,
  ManualPositionSetEventSchema,
  ManualPositionRemovedEventSchema,
]);
export type LucreEvent = z.infer<typeof LucreEventSchema>;

export type LucreEventEnvelope = Omit<LucreEvent, "prevHash" | "hash">;

export interface EntityMeta {
  entityId: string;
  name: string;
  theme: Theme;
  geo: Geography;
  aliases: string[];
}

export interface EquityPoint {
  timestamp: string;
  liveEquityUsd: number;
  paperEquityUsd: number;
  venue: VenueId;
}

export interface VenueSummary {
  venue: VenueId;
  label: string;
  isLive: boolean;
  accountRef: string;
  syncedAt: string;
  equityUsd: number;
  cashUsd: number;
  withdrawableCashUsd: number;
  netDepositsUsd: number | null;
  unrealizedPnlUsd: number;
  positionCount: number;
  notionalUsd: number;
}

export interface HoldingRow {
  entityId: string;
  name: string;
  theme: Theme;
  geo: Geography;
  venues: VenueId[];
  kinds: InstrumentKind[];
  totalNotionalUsd: number;
  totalCostBasisUsd: number;
  totalUnrealizedPnlUsd: number;
  unrealizedPnlPct: number;
  weightPct: number;
  legs: VenuePosition[];
  thesis: Thesis | null;
}

export interface ExposureBucket {
  key: string;
  label: string;
  valueUsd: number;
  weightPct: number;
  positionCount: number;
}

export interface PerpPositionRisk {
  venue: VenueId;
  symbol: string;
  entityId: string;
  name: string;
  side: Side;
  quantity: number;
  entryPrice: number;
  markPrice: number;
  notionalUsd: number;
  marginUsd: number;
  unrealizedPnlUsd: number;
  unrealizedPnlPct: number;
  liquidationPrice: number;
  liqDistancePct: number | null;
  fundingRate8h: number;
  fundingCarryAprPct: number;
  netFundingUsd: number;
  estDailyCarryUsd: number;
}

export interface PerpRadarView {
  accountEquityUsd: number;
  cashUsd: number;
  withdrawableCashUsd: number;
  netDepositsUsd: number | null;
  totalNotionalUsd: number;
  effectiveLeverage: number;
  netFundingUsd: number;
  estDailyCarryUsd: number;
  weightedCarryAprPct: number;
  positions: PerpPositionRisk[];
}

export interface PortfolioView {
  generatedAt: string;
  includePaper: boolean;
  chainHead: string | null;
  eventCount: number;
  totals: {
    liveNetWorthUsd: number;
    liveCashUsd: number;
    liveNotionalUsd: number;
    liveUnrealizedPnlUsd: number;
    paperEquityUsd: number;
    paperCashUsd: number;
  };
  venues: VenueSummary[];
  holdings: HoldingRow[];
  byTheme: ExposureBucket[];
  byGeo: ExposureBucket[];
  byVenue: ExposureBucket[];
  perpRadar: PerpRadarView | null;
  recentFills: VenueFill[];
  history: EquityPoint[];
  theses: Thesis[];
}

export interface ExoticMarketSummary {
  orderbookId: string;
  name: string;
  baseSymbol: string;
  baseName: string;
  entityId: string;
  theme: Theme;
  geo: Geography;
  markPrice: number;
  oraclePrice: number;
  change24hPct: number;
  volume24hUsd: number;
  openInterestUsd: number;
  maxLeverage: number;
  fundingRate8h: number;
  longCarryAprPct: number;
}
