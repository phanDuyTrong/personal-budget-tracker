import { describe, expect, it } from "vitest";
import {
  computeSpendingPatternProfile,
  habitualContactFor,
} from "../../../../../supabase/functions/_shared/telegram-pattern-profile";

const profile = { examples: [], contactByType: { expense: "c-service", transfer: "c-me", income: "c-mom" } };

describe("habitualContactFor", () => {
  it("fills the habitual contact when nobody is mentioned", () => {
    expect(habitualContactFor({ type: "expense", contactId: null, isDebt: false, unmatched: [] }, profile)).toBe("c-service");
  });
  it("never books a debt on a guessed person (the bot must ask)", () => {
    expect(habitualContactFor({ type: "expense", contactId: null, isDebt: true, unmatched: ["contact"] }, profile)).toBeNull();
  });
  it("keeps the habit for everyday spending with an unknown companion", () => {
    expect(habitualContactFor({ type: "expense", contactId: null, isDebt: false, unmatched: ["contact"] }, profile)).toBe("c-service");
  });
  it("never fills transfers", () => {
    expect(habitualContactFor({ type: "transfer", contactId: null, isDebt: false, unmatched: [] }, profile)).toBeNull();
  });
});

describe("computeSpendingPatternProfile", () => {
  it("a correction made through the bot beats older history", () => {
    const rows = [1, 2, 3].map((i) => ({
      id: `t${i}`, type: "expense", description: "uống cà hê", category_id: "cat-food", category: { name: "Ăn uống" },
    }));
    const memories = [{
      source_text: "uống cà hê", created_at: "2026-12-01",
      parsed_payload: { corrected_by: "sửa danh mục uống nước", category_id: "cat-drink", category_name: "Uống nước" },
    }];
    expect(computeSpendingPatternProfile("uống cà hê 49k", rows, memories).category?.id).toBe("cat-drink");
  });
});
