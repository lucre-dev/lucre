import type { EntityMeta, Geography, Theme } from "@lucre/types";

export const ENTITY_REGISTRY: EntityMeta[] = [
  // Robotics & Humanoids
  { entityId: "UNITREE", name: "Unitree Robotics", theme: "robotics", geo: "China", aliases: ["UNITREE", "UNITREE/USD"] },
  { entityId: "RAINBOW", name: "Rainbow Robotics", theme: "robotics", geo: "Korea", aliases: ["RAINBOW", "RAINBOW/USD"] },
  { entityId: "DOOSAN", name: "Doosan Robotics", theme: "robotics", geo: "Korea", aliases: ["DOOSAN", "DOOSAN ROBOTICS", "DOOSAN/USD"] },
  { entityId: "ROBOTIS", name: "ROBOTIS", theme: "robotics", geo: "Korea", aliases: ["ROBOTIS", "ROBOTIS/USD"] },
  { entityId: "SPG", name: "SPG", theme: "robotics", geo: "Korea", aliases: ["SPG", "SPG/USD"] },
  { entityId: "LEADER_DRIVE", name: "Leader Drive", theme: "robotics", geo: "China", aliases: ["LEADER DRIVE", "LEADER_DRIVE", "LEADERDRIVE", "LEADER DRIVE/USD"] },
  { entityId: "INOVANCE", name: "Inovance", theme: "robotics", geo: "China", aliases: ["INOVANCE", "INOVANCE/USD"] },
  { entityId: "TUOPU", name: "Tuopu Group", theme: "robotics", geo: "China", aliases: ["TUOPU", "TUOPU GROUP", "TUOPU/USD"] },
  { entityId: "SHUANGHUAN", name: "Shuanghuan", theme: "robotics", geo: "China", aliases: ["SHUANGHUAN", "SHUANGHUAN/USD"] },
  { entityId: "HYUNDAI", name: "Hyundai Motor (Boston Dynamics)", theme: "robotics", geo: "Korea", aliases: ["HYUNDAI", "HYMTF", "HYUNDAI/USD"] },

  // China AI & Tech
  { entityId: "ZAI", name: "Z.ai (Zhipu AI)", theme: "china_ai", geo: "China", aliases: ["Z.AI", "ZAI", "Z.AI/USD", "ZHIPU"] },
  { entityId: "MINIMAX", name: "MiniMax", theme: "china_ai", geo: "China", aliases: ["MINIMAX", "MINIMAX/USD"] },
  { entityId: "SENSETIME", name: "SenseTime", theme: "china_ai", geo: "China", aliases: ["SENSETIME", "SENSETIME/USD"] },
  { entityId: "MEITUAN", name: "Meituan", theme: "china_tech", geo: "China", aliases: ["MEITUAN", "MPNGY", "MPNGF", "3690.HK"] },
  { entityId: "JD_HEALTH", name: "JD Health", theme: "china_tech", geo: "China", aliases: ["JD HEALTH", "JD_HEALTH", "JD HEALTH/USD"] },
  { entityId: "BABA", name: "Alibaba", theme: "china_tech", geo: "China", aliases: ["BABA", "ALIBABA"] },
  { entityId: "TCEHY", name: "Tencent", theme: "china_tech", geo: "China", aliases: ["TCEHY", "TENCENT"] },
  { entityId: "BIDU", name: "Baidu", theme: "china_ai", geo: "China", aliases: ["BIDU", "BAIDU"] },
  { entityId: "PDD", name: "PDD Holdings", theme: "china_tech", geo: "China", aliases: ["PDD"] },

  // Frontier AI (Private / US)
  { entityId: "OPENAI", name: "OpenAI", theme: "frontier_ai", geo: "US", aliases: ["OPENAI", "OPENAI/USD"] },
  { entityId: "ANTHROPIC", name: "Anthropic", theme: "frontier_ai", geo: "US", aliases: ["ANT", "ANTHROPIC", "ANT/USD"] },

  // Semiconductors & AI Infra
  { entityId: "NVDA", name: "NVIDIA", theme: "semis", geo: "US", aliases: ["NVDA", "NVDA/USD"] },
  { entityId: "SK_HYNIX", name: "SK Hynix", theme: "semis", geo: "Korea", aliases: ["SK HYNIX", "SK_HYNIX", "SKHYNIX", "SK HYNIX/USD", "HXSCL"] },
  { entityId: "SAMSUNG", name: "Samsung Electronics", theme: "semis", geo: "Korea", aliases: ["SAMSUNG", "SAMSUNG/USD", "SSNLF"] },
  { entityId: "TSM", name: "TSMC", theme: "semis", geo: "Global", aliases: ["TSM", "TSMC"] },
  { entityId: "ASML", name: "ASML", theme: "semis", geo: "Global", aliases: ["ASML"] },
  { entityId: "AVGO", name: "Broadcom", theme: "semis", geo: "US", aliases: ["AVGO"] },
  { entityId: "AMD", name: "AMD", theme: "semis", geo: "US", aliases: ["AMD"] },
  { entityId: "CAMBRICON", name: "Cambricon", theme: "semis", geo: "China", aliases: ["CAMBRICON", "CAMBRICON/USD"] },
  { entityId: "MOORE_THREADS", name: "Moore Threads", theme: "semis", geo: "China", aliases: ["MOORE THREADS", "MOORE_THREADS", "MOORE THREADS/USD"] },
  { entityId: "BIREN", name: "Biren Technology", theme: "semis", geo: "China", aliases: ["BIREN", "BIREN/USD"] },
  { entityId: "HYGON", name: "Hygon", theme: "semis", geo: "China", aliases: ["HYGON", "HYGON/USD"] },
  { entityId: "SMIC", name: "SMIC", theme: "semis", geo: "China", aliases: ["SMIC", "SMIC/USD"] },
  { entityId: "HUA_HONG", name: "Hua Hong Semi", theme: "semis", geo: "China", aliases: ["HUA HONG", "HUA_HONG", "HUA HONG/USD"] },
  { entityId: "CXMT", name: "CXMT", theme: "semis", geo: "China", aliases: ["CXMT", "CXMT/USD"] },
  { entityId: "NAURA", name: "Naura", theme: "semis", geo: "China", aliases: ["NAURA", "NAURA/USD"] },
  { entityId: "EMPYREAN", name: "Empyrean", theme: "semis", geo: "China", aliases: ["EMPYREAN", "EMPYREAN/USD"] },
  { entityId: "INNOLIGHT", name: "Zhongji Innolight", theme: "semis", geo: "China", aliases: ["ZHONGJI INNOLIGHT", "INNOLIGHT", "ZHONGJI INNOLIGHT/USD"] },
  { entityId: "OMNIVISION", name: "OmniVision", theme: "semis", geo: "China", aliases: ["OMNIVISION", "OMNIVISION/USD"] },

  // US Tech & Macro
  { entityId: "AAPL", name: "Apple", theme: "us_tech", geo: "US", aliases: ["AAPL", "AAPL/USD"] },
  { entityId: "GOOGL", name: "Alphabet", theme: "us_tech", geo: "US", aliases: ["GOOGL", "GOOG", "GOOGL/USD"] },
  { entityId: "MSFT", name: "Microsoft", theme: "us_tech", geo: "US", aliases: ["MSFT"] },
  { entityId: "AMZN", name: "Amazon", theme: "us_tech", geo: "US", aliases: ["AMZN"] },
  { entityId: "META", name: "Meta", theme: "us_tech", geo: "US", aliases: ["META"] },
  { entityId: "TSLA", name: "Tesla", theme: "robotics", geo: "US", aliases: ["TSLA", "TSLA/USD"] },
  { entityId: "PLTR", name: "Palantir", theme: "us_tech", geo: "US", aliases: ["PLTR"] },
  { entityId: "SPY", name: "S&P 500 ETF", theme: "macro", geo: "US", aliases: ["SPY", "SPY/USD", "VOO"] },
  { entityId: "QQQ", name: "Nasdaq-100 ETF", theme: "macro", geo: "US", aliases: ["QQQ", "QQQ/USD"] },
  { entityId: "GLD", name: "Gold", theme: "macro", geo: "Global", aliases: ["GLD", "GLD/USD", "XAU/USD"] },
  { entityId: "BTC", name: "Bitcoin", theme: "crypto", geo: "Global", aliases: ["BTC", "BTCUSD", "BTC/USD", "IBIT"] },
  { entityId: "ETH", name: "Ethereum", theme: "crypto", geo: "Global", aliases: ["ETH", "ETHUSD", "ETH/USD", "ETHA"] },
  { entityId: "SOL", name: "Solana", theme: "crypto", geo: "Global", aliases: ["SOL", "SOLUSD", "SOL/USD"] },
];

const ALIAS_INDEX = new Map<string, EntityMeta>();
for (const meta of ENTITY_REGISTRY) {
  ALIAS_INDEX.set(normalizeKey(meta.entityId), meta);
  ALIAS_INDEX.set(normalizeKey(meta.name), meta);
  for (const a of meta.aliases) {
    ALIAS_INDEX.set(normalizeKey(a), meta);
  }
}

export function normalizeKey(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, " ");
}

export function resolveEntity(
  rawSymbol: string,
  fallback?: { name?: string; theme?: Theme; geo?: Geography },
): EntityMeta {
  const key = normalizeKey(rawSymbol);
  const direct = ALIAS_INDEX.get(key);
  if (direct) return direct;

  // Strip /USD or -USD suffix and retry
  const base = key.replace(/(\/USD|-USD|USD)$/, "").trim();
  const byBase = ALIAS_INDEX.get(base);
  if (byBase) return byBase;

  const entityId = (base || key).replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "");
  return {
    entityId: entityId || key,
    name: fallback?.name ?? rawSymbol,
    theme: fallback?.theme ?? "other",
    geo: fallback?.geo ?? "US",
    aliases: [rawSymbol],
  };
}

export const THEME_LABELS: Record<Theme, string> = {
  robotics: "Robotics",
  china_ai: "China AI",
  frontier_ai: "Frontier AI",
  semis: "Semis & Infra",
  us_tech: "US Tech",
  china_tech: "China Tech",
  crypto: "Crypto",
  macro: "Macro / ETF",
  cash: "Cash",
  other: "Other",
};

export const VENUE_LABELS: Record<string, string> = {
  exotic: "Exotic (Pod)",
  alpaca_live: "Alpaca Live",
  alpaca_paper: "Alpaca Paper",
  manual: "Manual",
};
