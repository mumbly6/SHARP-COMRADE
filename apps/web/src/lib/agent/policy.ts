export type BudgetCategory = {
  name: string;
  limit: number;
  spent: number;
};

export function evaluateBudgetRequest(
  category: BudgetCategory,
  requestedAmount: number,
) {
  if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
    return {
      allowed: false,
      requiresReview: false,
      reason: "Enter a positive amount.",
    };
  }

  const requiresReview = category.spent + requestedAmount > category.limit;
  return {
    allowed: true,
    requiresReview,
    reason: requiresReview
      ? `This request needs guardian approval because it exceeds the ${category.name} cap.`
      : "Within the current monthly category cap.",
  };
}

export function gigSplit(amount: number, personalPercent = 15, podPercent = 10) {
  const safeAmount = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  const safePersonalPercent = Number.isFinite(personalPercent)
    ? Math.min(100, Math.max(0, personalPercent))
    : 15;
  const safePodPercent = Number.isFinite(podPercent)
    ? Math.min(100 - safePersonalPercent, Math.max(0, podPercent))
    : 10;
  const personal = Math.round((safeAmount * safePersonalPercent) / 100);
  const pod = Math.round((safeAmount * safePodPercent) / 100);

  return {
    personal,
    pod,
    available: safeAmount - personal - pod,
  };
}
