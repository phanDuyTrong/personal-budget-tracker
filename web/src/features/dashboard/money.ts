import { calculateLiveBalance, type TransactionLike, type WalletLike } from '@/features/wallets/balance';

export type DashboardKPIInput = {
    wallets?: WalletLike[];
    allTransactions?: TransactionLike[];
    currentTransactions?: TransactionLike[];
    previousTransactions?: TransactionLike[];
};

function sumByType(transactions: TransactionLike[] = [], type: string) {
    return transactions
        .filter(transaction => transaction.type === type)
        .reduce((sum, transaction) => sum + Number(transaction.amount), 0);
}

function percentageDelta(current: number, previous: number) {
    return previous > 0 ? ((current - previous) / previous) * 100 : null;
}

export function calculateDashboardKPIs({
    wallets = [],
    allTransactions = [],
    currentTransactions = [],
    previousTransactions = [],
}: DashboardKPIInput) {
    const income = sumByType(currentTransactions, 'income');
    const expenses = sumByType(currentTransactions, 'expense');
    const previousIncome = sumByType(previousTransactions, 'income');
    const previousExpenses = sumByType(previousTransactions, 'expense');
    const savingsRate = income > 0 ? ((income - expenses) / income) * 100 : 0;
    const previousSavingsRate = previousIncome > 0 ? ((previousIncome - previousExpenses) / previousIncome) * 100 : 0;

    return {
        totalBalance: calculateLiveBalance(wallets, allTransactions),
        monthlyIncome: income,
        monthlyExpenses: expenses,
        savingsRate: Math.round(savingsRate * 10) / 10,
        deltas: {
            income: percentageDelta(income, previousIncome),
            expenses: percentageDelta(expenses, previousExpenses),
            savingsRate: previousSavingsRate !== 0 ? savingsRate - previousSavingsRate : null,
        },
    };
}

export type BudgetHealthRow = {
    amount?: number | string | null;
    spent?: number | string | null;
    // Contribution to the monthly total (differs from amount/spent for yearly budgets).
    totalLimit?: number | null;
    totalSpent?: number | null;
};

// Overall progress across every budget in the selected month. `month` is
// 0-based (as in Dashboard state); `today` gives the current year/month/day
// so the "how far through the month are we" marker can be computed.
export function summarizeOverallBudget(
    rows: BudgetHealthRow[] = [],
    year: number,
    month: number,
    today: { year: number; month: number; day: number },
) {
    const totalBudget = rows.reduce((sum, row) => sum + (Number(row.totalLimit ?? row.amount) || 0), 0);
    const totalSpent = rows.reduce((sum, row) => sum + (Number(row.totalSpent ?? row.spent) || 0), 0);
    const percentage = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const selected = year * 12 + month;
    const current = today.year * 12 + (today.month - 1);
    let elapsedPercentage = 0;
    if (selected < current) elapsedPercentage = 100;
    else if (selected === current) elapsedPercentage = Math.min(today.day / daysInMonth, 1) * 100;

    return {
        totalBudget,
        totalSpent,
        remaining: totalBudget - totalSpent,
        percentage,
        elapsedPercentage,
        isOver: totalBudget > 0 && totalSpent > totalBudget,
        // Spending faster than the month is progressing.
        isAheadOfPace: totalBudget > 0 && percentage > elapsedPercentage,
    };
}
