import { describe, expect, it } from "vitest";
import { budgetFigures, yearToDateRange } from "../period";
import * as edge from "../../../../../supabase/functions/_shared/budget-period";

describe("budgetFigures", () => {
  it("monthly budget is unchanged", () => {
    expect(budgetFigures({ amount: 50000, isYearly: false, monthSpent: 20000, ytdSpent: 90000 })).toEqual({
      limit: 50000, spent: 20000, totalLimit: 50000, totalSpent: 20000, percentage: 40,
    });
  });

  it("yearly card shows a year", () => {
    expect(budgetFigures({ amount: 50000, isYearly: true, monthSpent: 459000, ytdSpent: 459000 })).toEqual({
      limit: 600000, spent: 459000, totalLimit: 50000, totalSpent: 38250, percentage: 76.5,
    });
  });

  it("zero spend", () => {
    expect(budgetFigures({ amount: 50000, isYearly: true, monthSpent: 0, ytdSpent: 0 }).percentage).toBe(0);
    expect(budgetFigures({ amount: 0, isYearly: false, monthSpent: 10, ytdSpent: 10 }).percentage).toBe(0);
  });

  it("edge copy matches", () => {
    const input = { amount: "50000", isYearly: true, monthSpent: 459000, ytdSpent: 579000 };
    expect(edge.budgetFigures(input)).toEqual(budgetFigures(input));
    expect(edge.yearToDateRange(2024, 2)).toEqual(yearToDateRange(2024, 2));
  });
});

describe("yearToDateRange", () => {
  it("uses the viewed year", () => {
    expect(yearToDateRange(2025, 2)).toEqual({ from: "2025-01-01", to: "2025-02-28" });
    expect(yearToDateRange(2026, 12)).toEqual({ from: "2026-01-01", to: "2026-12-31" });
  });
});
