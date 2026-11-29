export const proofTopics = {
  market: {
    label: "Kenyan low-cash investment options",
    url: "https://www.cma.or.ke/",
    fallback:
      "MMFs often have low entry points and may accrue returns daily; compare fees, liquidity, withdrawal timing, and disclosed returns. NSE shares through Ziidi Trader require eligibility (including age 18+), M-PESA access, and provider trading-window/market-hour rules; confirm current eligibility and trading times with Ziidi. SACCOs and chama pools rely on member governance and contribution schedules; dividends are not guaranteed. CBK T-bills/T-bonds are useful yield benchmarks but have different direct minimums and time horizons. Solana yield/RWA concepts carry protocol and counterparty risk; Devnet tokens are test assets, not investment yield. Confirm current terms with regulated providers.",
  },
  costs: {
    label: "Campus cost context",
    url: "https://www.knbs.or.ke/",
    fallback:
      "Use the KSh 12,000 monthly student model as an illustrative planning baseline, not a quoted national average. Confirm current campus meal, fare, data, and study-supply costs locally.",
  },
} as const;

export type ProofTopic = keyof typeof proofTopics;

export type ProofResult = {
  topic: ProofTopic;
  label: string;
  source: string;
  status: "live" | "fallback";
  insight: string;
  fetchedAt: string;
};
