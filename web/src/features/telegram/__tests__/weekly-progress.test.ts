import { describe, expect, it } from "vitest";
import { summarizeBudgetProgress } from "../../../../../supabase/functions/_shared/telegram-weekly-alerts";

const categories = [
  { id: "food", name: "Ăn uống", parent_id: null },
  { id: "cafe", name: "Cafe", parent_id: "food" },
  { id: "grab", name: "Grab", parent_id: null },
];
const budgets = [
  { amount: 3_000_000, category_id: "food" },
  { amount: 1_000_000, category_id: "grab" },
];

describe("summarizeBudgetProgress", () => {
  it("is on pace when spent% is within 5 points of the elapsed month", () => {
    // 2026-12-10: 10 of 31 days elapsed (32%), 22 days left including today.
    const rows = [{ amount: 1_400_000, category_id: "cafe", date: "2026-12-02" }];
    const p = summarizeBudgetProgress({ budgets, categories, expenseRows: rows, today: "2026-12-10" });
    expect(p.totalLimit).toBe(4_000_000);
    expect(p.budgetSpent).toBe(1_400_000); // cafe rolls up into the food budget
    expect(p.status).toBe("ok"); // 35% vs 32%
    expect(p.daysLeft).toBe(22);
    expect(p.perDay).toBe(Math.floor(2_600_000 / 22));
  });

  it("flags spending faster than the calendar", () => {
    const rows = [{ amount: 2_000_000, category_id: "food", date: "2026-12-05" }];
    const p = summarizeBudgetProgress({ budgets, categories, expenseRows: rows, today: "2026-12-10" });
    expect(p.status).toBe("fast"); // 50% vs 32%
  });

  it("reports over budget and counts unbudgeted spend only in the month total", () => {
    const rows = [
      { amount: 4_500_000, category_id: "food", date: "2026-12-03" },
      { amount: 700_000, category_id: null, date: "2026-12-04" },
    ];
    const p = summarizeBudgetProgress({ budgets, categories, expenseRows: rows, today: "2026-12-31" });
    expect(p.status).toBe("over");
    expect(p.perDay).toBe(0);
    expect(p.daysLeft).toBe(1);
    expect(p.monthSpent).toBe(5_200_000);
  });

  it("ranks the last 7 days and ignores older or last-month rows", () => {
    const rows = [
      { amount: 900_000, category_id: "food", date: "2026-11-30" }, // previous month, but within 7 days
      { amount: 300_000, category_id: "cafe", date: "2026-12-02" },
      { amount: 50_000, category_id: null, date: "2026-12-03" },
      { amount: 999_000, category_id: "grab", date: "2026-11-20" }, // too old
    ];
    const p = summarizeBudgetProgress({ budgets, categories, expenseRows: rows, today: "2026-12-03" });
    expect(p.monthSpent).toBe(350_000);
    expect(p.topWeek).toEqual([
      { name: "Ăn uống", amount: 900_000 },
      { name: "Cafe", amount: 300_000 },
      { name: "Khác", amount: 50_000 },
    ]);
  });

  it("handles a week with no spending", () => {
    const p = summarizeBudgetProgress({ budgets, categories, expenseRows: [], today: "2026-12-01" });
    expect(p.topWeek).toEqual([]);
    expect(p.status).toBe("ok");
    expect(p.perDay).toBe(Math.floor(4_000_000 / 31));
  });

  it("counts a yearly budget at a twelfth in the total", () => {
    const p = summarizeBudgetProgress({
      budgets: [{ amount: 50_000, category_id: "grab", is_yearly: true }],
      categories,
      expenseRows: [
        { amount: 459_000, category_id: "grab", date: "2026-12-05" },
        { amount: 120_000, category_id: "grab", date: "2026-03-01" },
      ],
      today: "2026-12-12",
    });
    expect(p.totalLimit).toBe(50_000);
    expect(p.budgetSpent).toBe(48_250);
    expect(p.monthSpent).toBe(459_000);
  });
});
