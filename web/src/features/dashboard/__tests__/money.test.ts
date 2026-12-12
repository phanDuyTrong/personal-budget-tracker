import { describe, expect, it } from 'vitest';
import { calculateDashboardKPIs, summarizeOverallBudget } from '../money';

describe('calculateDashboardKPIs', () => {
    it('calculates balances, current month values, and deltas versus the previous month', () => {
        const result = calculateDashboardKPIs({
            wallets: [
                { id: 'cash', balance: 100 },
                { id: 'bank', balance: 1000 },
            ],
            allTransactions: [
                { type: 'income', wallet_id: 'bank', amount: 500 },
                { type: 'expense', wallet_id: 'cash', amount: 25 },
                { type: 'transfer', wallet_id: 'bank', to_wallet_id: 'cash', amount: 200 },
            ],
            currentTransactions: [
                { type: 'income', amount: 1000 },
                { type: 'income', amount: 500 },
                { type: 'expense', amount: 600 },
                { type: 'transfer', amount: 200 },
            ],
            previousTransactions: [
                { type: 'income', amount: 1000 },
                { type: 'expense', amount: 500 },
            ],
        });

        expect(result.totalBalance).toBe(1575);
        expect(result.monthlyIncome).toBe(1500);
        expect(result.monthlyExpenses).toBe(600);
        expect(result.savingsRate).toBe(60);
        expect(result.deltas.income).toBe(50);
        expect(result.deltas.expenses).toBe(20);
        expect(result.deltas.savingsRate).toBe(10);
    });

    it('returns null deltas when previous month values are zero', () => {
        const result = calculateDashboardKPIs({
            currentTransactions: [
                { type: 'income', amount: 800 },
                { type: 'expense', amount: 200 },
            ],
            previousTransactions: [],
        });

        expect(result.savingsRate).toBe(75);
        expect(result.deltas.income).toBeNull();
        expect(result.deltas.expenses).toBeNull();
        expect(result.deltas.savingsRate).toBeNull();
    });
});

describe('summarizeOverallBudget', () => {
    const today = { year: 2026, month: 9, day: 15 };

    it('totals budgets and spending and reports remaining', () => {
        const summary = summarizeOverallBudget(
            [{ amount: 500000, spent: 634800 }, { amount: 1500000, spent: 1222498 }],
            2026, 8, today,
        );
        expect(summary.totalBudget).toBe(2000000);
        expect(summary.totalSpent).toBe(1857298);
        expect(summary.remaining).toBe(142702);
        expect(summary.isOver).toBe(false);
    });

    it('marks the current month partially elapsed and past months fully elapsed', () => {
        // today is 15 Sep 2026 (month is 1-based in `today`, 0-based in the args)
        expect(summarizeOverallBudget([], 2026, 7, today).elapsedPercentage).toBe(100);
        expect(summarizeOverallBudget([], 2026, 9, today).elapsedPercentage).toBe(0);
        expect(summarizeOverallBudget([], 2026, 8, today).elapsedPercentage).toBeCloseTo((15 / 30) * 100);
    });

    it('handles no budgets without dividing by zero', () => {
        const summary = summarizeOverallBudget([], 2026, 8, today);
        expect(summary.percentage).toBe(0);
        expect(summary.isOver).toBe(false);
    });
});

describe('summarizeOverallBudget with yearly budgets', () => {
    it('counts yearly budgets at a twelfth', () => {
        const result = summarizeOverallBudget(
            [{ amount: 50000, spent: 459000, totalLimit: 50000, totalSpent: 38250 }, { totalLimit: 100000, totalSpent: 20000 }],
            2026, 11, { year: 2026, month: 12, day: 12 },
        );
        expect(result.totalBudget).toBe(150000);
        expect(result.totalSpent).toBe(58250);
    });
});
