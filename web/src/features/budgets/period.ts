// Same rule as supabase/functions/_shared/budget-period.ts (the edge copy); keep both in sync.
export type BudgetFigures = {
  limit: number;
  spent: number;
  totalLimit: number;
  totalSpent: number;
  percentage: number;
};

// A yearly budget is still entered as a monthly amount. Its own card compares
// 12 x amount with this year's spend so far; in the monthly total it counts
// as amount vs year-to-date spend / 12, so the totals add up to the real
// yearly spend without one big purchase distorting a single month.
export function budgetFigures({
  amount,
  isYearly,
  monthSpent,
  ytdSpent,
}: {
  amount: number | string | null | undefined;
  isYearly?: boolean | null;
  monthSpent: number;
  ytdSpent: number;
}): BudgetFigures {
  const monthly = Number(amount || 0);
  const limit = isYearly ? monthly * 12 : monthly;
  const spent = isYearly ? ytdSpent : monthSpent;
  return {
    limit,
    spent,
    totalLimit: monthly,
    totalSpent: isYearly ? ytdSpent / 12 : monthSpent,
    percentage: limit > 0 ? (spent / limit) * 100 : 0,
  };
}

// month is 1-12. Returns 1 Jan of that year to the last day of that month.
export function yearToDateRange(year: number, month: number) {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    from: `${year}-01-01`,
    to: `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`,
  };
}
