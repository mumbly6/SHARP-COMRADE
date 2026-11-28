export const proofTopics = {
  market: {
    label: "Kenyan low-cash investment options",
    url: "https://www.cma.or.ke/",
    fallback:
      "MMFs can offer low entry amounts and liquidity; compare fees, withdrawal timing, and disclosed returns. NSE shares through Ziidi Trader require eligibility (including age 18+) and follow provider trading rules. SACCOs and chama pools rely on member governance and contribution schedules. CBK T-bills/T-bonds are useful yield benchmarks but have different minimums and time horizons. Devnet tokens are test assets, not investment yield. Confirm current terms with regulated providers.",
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
