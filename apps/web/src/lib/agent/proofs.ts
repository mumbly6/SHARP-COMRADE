export const proofTopics = {
  market: {
    label: "Kenyan low-cash investment comparisons",
    url: "https://www.cma.or.ke/",
    fallback:
      "Compare regulated MMF minimums, fees and withdrawal timing. NSE shares through Ziidi Trader require age 18+ eligibility and remain subject to M-PESA trading-window/provider rules. SACCO and chama pools depend on governance and contribution schedules. Use CBK T-bill/T-bond benchmarks for a market reference with different minimums and horizons. Solana yield/RWA concepts are experimental and Devnet tokens are test assets, not yield. Verify current terms with regulated providers.",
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
