const DEMO_KES_PER_USD = 129;

export type RailPreview = {
  reference: string;
  amountKsh: number;
  demoUsdEquivalent: number;
  status: "Sandbox / Simulated Off-Chain Rail";
};

export function previewRailSettlement(amountKsh: number): RailPreview {
  if (!Number.isFinite(amountKsh) || amountKsh <= 0) {
    throw new Error("Enter a positive KSh amount.");
  }

  const roundedKsh = Math.round(amountKsh);
  return {
    reference: `DEMO-RAIL-${roundedKsh.toString(36).toUpperCase()}`,
    amountKsh: roundedKsh,
    demoUsdEquivalent: Math.round((roundedKsh / DEMO_KES_PER_USD) * 100) / 100,
    status: "Sandbox / Simulated Off-Chain Rail",
  };
}
