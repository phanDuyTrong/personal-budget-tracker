import React, { useState, useMemo } from 'react';
import { useDashboardKPIs, useBudgetHealth, useTopCategories, useTrend } from '@/features/dashboard/hooks';
import { summarizeOverallBudget } from '@/features/dashboard/money';
import { useCalculatedWallets } from '@/features/wallets/hooks';
import { useCategories } from '@/features/categories/hooks';
import { useTransactions } from '@/features/transactions/hooks';
import { TRANSACTION_SORT_MODES, sortTransactionsForDisplay } from '@/features/transactions/sort';
import { useFormatAmount } from '@/hooks/useTranslation';
import { AmountDisplay, CategoryBadge, Delta, DynamicIcon, EmptyState, Modal, PageHeader, Panel, RingProgress, TableSkeleton, Tile } from '@/components/ui';
import { Sparkline } from '@/components/ui/Sparkline';
import { Skeleton } from "@/components/ui/compat";
import { Select, SelectItem } from "@/components/ui/compat";
import { Button } from "@/components/ui/compat";
import { Chip } from "@/components/ui/compat";
import { Table, TableHeader, TableColumn, TableBody, TableRow, TableCell } from "@/components/ui/compat";
import {
    WalletIcon,
    BanknotesIcon,
    ChartPieIcon,
    ArrowUpRightIcon,
    ArrowDownLeftIcon,
    EyeIcon,
    EyeSlashIcon,
    PlusIcon,
} from '@heroicons/react/24/outline';
import { format } from 'date-fns';
import { useNavigate } from 'react-router-dom';
import { useSettingsStore } from '@/stores/settingsStore';
import { TrendChart } from '@/components/dashboard/TrendChart';
import { getMonthRangeByParts, getVietnamDateParts } from '@/lib/date';

const PREDEFINED_WALLET_ORDER = ['Tài khoản', 'Tiền mặt', 'Tiết kiệm', 'Vàng', 'Chứng khoán', 'Crypto', 'Trading'];

function collectCategoryAndDescendantIds(categories, selectedId) {
    if (!selectedId || selectedId === 'all') return [];

    const findNode = (nodes) => {
        for (const node of nodes || []) {
            if (node.id === selectedId) return node;
            const childMatch = findNode(node.children);
            if (childMatch) return childMatch;
        }
        return null;
    };

    const collectIds = (node) => [
        node.id,
        ...((node.children || []).flatMap((child) => collectIds(child))),
    ];

    const selectedNode = findNode(categories);
    return selectedNode ? collectIds(selectedNode) : [selectedId];
}

function BudgetHealthModal({
    open,
    onClose,
    month,
    year,
    months,
    years,
    onMonthChange,
    onYearChange,
    budgetHealth,
    loading,
    formatAmount,
    categoryTree,
    navigateToTransactions,
}) {
    const [sortMode, setSortMode] = useState('spent-desc');
    const [selectedBudgetId, setSelectedBudgetId] = useState(null);

    const scope = useMemo(() => getMonthRangeByParts(year, month + 1), [month, year]);

    const sortedBudgets = useMemo(() => {
        const rows = [...(budgetHealth || [])];
        rows.sort((left, right) => {
            if (sortMode === 'spent-asc') return Number(left.spent || 0) - Number(right.spent || 0);
            if (sortMode === 'budget-asc') return Number(left.amount || 0) - Number(right.amount || 0);
            if (sortMode === 'budget-desc') return Number(right.amount || 0) - Number(left.amount || 0);
            return Number(right.spent || 0) - Number(left.spent || 0);
        });
        return rows;
    }, [budgetHealth, sortMode]);

    const selectedBudget = useMemo(
        () => sortedBudgets.find((budget) => budget.id === selectedBudgetId) || sortedBudgets[0] || null,
        [selectedBudgetId, sortedBudgets],
    );

    const selectedCategoryIds = useMemo(
        () => collectCategoryAndDescendantIds(categoryTree, selectedBudget?.category_id || selectedBudget?.category?.id),
        [categoryTree, selectedBudget],
    );

    const { data: transactionPage, isLoading: txLoading } = useTransactions({
        page: 1,
        limit: 200,
        type: 'expense',
        date_from: scope.from,
        date_to: scope.to,
        ...(selectedCategoryIds.length > 0 && { category_ids: selectedCategoryIds }),
        sortDate: TRANSACTION_SORT_MODES.NEWEST,
    });

    const txRows = useMemo(
        () => sortTransactionsForDisplay(transactionPage?.data || [], TRANSACTION_SORT_MODES.NEWEST),
        [transactionPage],
    );
    const selectedLabel = selectedBudget?.category?.name || 'Selected category';

    return (
        <Modal open={open} onClose={onClose} title="Budget Health Explorer" size="5xl">
            <div className="space-y-6">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <Select
                        aria-label="Select month"
                        selectedKeys={[`${month}`]}
                        onSelectionChange={(keys) => onMonthChange(Number(Array.from(keys)[0]))}
                        variant="flat"
                    >
                        {months.map((label, index) => (
                            <SelectItem key={`${index}`} textValue={label}>
                                {label}
                            </SelectItem>
                        ))}
                    </Select>
                    <Select
                        aria-label="Select year"
                        selectedKeys={[`${year}`]}
                        onSelectionChange={(keys) => onYearChange(Number(Array.from(keys)[0]))}
                        variant="flat"
                    >
                        {years.map((value) => (
                            <SelectItem key={`${value}`} textValue={`${value}`}>
                                {value}
                            </SelectItem>
                        ))}
                    </Select>
                    <Select
                        aria-label="Sort budget health"
                        selectedKeys={[sortMode]}
                        onSelectionChange={(keys) => setSortMode(Array.from(keys)[0])}
                        variant="flat"
                    >
                        <SelectItem key="spent-desc" textValue="Highest spending first">
                            Highest spending
                        </SelectItem>
                        <SelectItem key="spent-asc" textValue="Lowest spending first">
                            Lowest spending
                        </SelectItem>
                        <SelectItem key="budget-desc" textValue="Highest budget first">
                            Highest budget
                        </SelectItem>
                        <SelectItem key="budget-asc" textValue="Lowest budget first">
                            Lowest budget
                        </SelectItem>
                    </Select>
                </div>

                <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)] xl:items-start">
                    <div className="space-y-3 min-w-0">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Budget list</p>
                                <p className="text-sm text-muted-foreground">{format(new Date(year, month, 1), 'MMMM yyyy')}</p>
                            </div>
                            <Chip size="sm" variant="flat" className="font-semibold uppercase">
                                {sortedBudgets.length} items
                            </Chip>
                        </div>
                        {loading ? (
                            <div className="space-y-3">
                                {Array.from({ length: 4 }).map((_, index) => (
                                    <Skeleton key={index} className="h-24 rounded-3xl" />
                                ))}
                            </div>
                        ) : sortedBudgets.length === 0 ? (
                            <EmptyState
                                title="No active budgets"
                                description="Pick a different month or year to inspect budget usage."
                            />
                        ) : (
                            <div className="max-h-[60vh] space-y-3 overflow-auto pr-1">
                                {sortedBudgets.map((budget) => {
                                    const percent = Math.min(Number(budget.percentage || 0), 100);
                                    const isSelected = budget.id === selectedBudgetId;
                                    return (
                                        <button
                                            key={budget.id}
                                            type="button"
                                            onClick={() => setSelectedBudgetId(budget.id)}
                                            className={`w-full rounded-3xl border p-4 text-left transition ${
                                                isSelected
                                                    ? 'border-primary bg-primary/5 shadow-sm'
                                                    : 'border-transparent bg-muted hover:border-primary/30'
                                            }`}
                                        >
                                            <div className="flex items-start justify-between gap-4">
                                                <div>
                                                    <p className="text-base font-semibold text-foreground">
                                                        {budget.category?.name || 'Unknown'}
                                                    </p>
                                                    <p className="text-xs font-semibold text-muted-foreground">
                                                        {Number(budget.percentage || 0).toFixed(0)}% utilized
                                                    </p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-sm font-semibold tabular-nums text-foreground">
                                                        {formatAmount(budget.spent)}
                                                    </p>
                                                    <p className="text-xs font-bold text-muted-foreground">/ {formatAmount(budget.amount)}</p>
                                                </div>
                                            </div>
                                            <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                                                <div
                                                    className={`h-full rounded-full ${
                                                        budget.percentage > 90
                                                            ? 'bg-danger'
                                                            : budget.percentage > 75
                                                                ? 'bg-warning'
                                                                : 'bg-primary'
                                                    }`}
                                                    style={{ width: `${percent}%` }}
                                                />
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div className="space-y-4 min-w-0">
                        <div className="flex flex-col gap-3 rounded-3xl bg-muted p-4 sm:flex-row sm:items-start sm:justify-between">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Selected budget</p>
                                <h3 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
                                    {selectedLabel}
                                </h3>
                                <p className="text-sm text-muted-foreground">
                                    {selectedBudget
                                        ? `${formatAmount(selectedBudget.spent)} spent of ${formatAmount(selectedBudget.amount)}`
                                        : 'Choose a budget to inspect its transactions.'}
                                </p>
                            </div>
                            {selectedBudget && (
                                <Button
                                    color="primary"
                                    variant="flat"
                                    onPress={() => navigateToTransactions(selectedBudget)}
                                >
                                    Open in Transactions
                                </Button>
                            )}
                        </div>

                        {!selectedBudget ? (
                            <EmptyState
                                title="Pick a budget"
                                description="Select any budget on the left to see the transaction table."
                            />
                        ) : txLoading ? (
                            <TableSkeleton rows={6} cols={6} />
                        ) : txRows.length === 0 ? (
                            <EmptyState
                                title="No transactions in this budget"
                                description="There are no expense transactions for this category in the selected month."
                            />
                        ) : (
                            <div className="overflow-x-auto rounded-3xl bg-card">
                                <Table removeWrapper aria-label="Budget health transactions" className="bg-transparent min-w-[900px]">
                                    <TableHeader>
                                        <TableColumn className="bg-card py-3 text-xs font-medium">Date</TableColumn>
                                        <TableColumn className="bg-card py-3 text-xs font-medium">Wallet</TableColumn>
                                        <TableColumn className="bg-card py-3 text-xs font-medium">Amount</TableColumn>
                                        <TableColumn className="bg-card py-3 text-xs font-medium">Category</TableColumn>
                                        <TableColumn className="bg-card py-3 text-xs font-medium">Contact</TableColumn>
                                        <TableColumn className="bg-card py-3 text-xs font-medium">Description</TableColumn>
                                    </TableHeader>
                                    <TableBody items={txRows}>
                                        {(tx) => (
                                            <TableRow key={tx.id} className="border-b border-border">
                                                <TableCell className="py-4">
                                                    <div className="flex flex-col">
                                                        <span className="text-sm font-bold text-foreground">
                                                            {format(new Date(tx.date), 'MMM d, yyyy')}
                                                        </span>
                                                        <span className="text-xs text-muted-foreground capitalize">
                                                            {format(new Date(tx.date), 'EEEE')}
                                                        </span>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="py-4 text-sm font-bold text-foreground">
                                                    {tx.wallet?.name || '—'}
                                                </TableCell>
                                                <TableCell className="py-4">
                                                    <AmountDisplay amount={Number(tx.amount)} type="expense" />
                                                </TableCell>
                                                <TableCell className="py-4">
                                                    <Chip
                                                        variant="flat"
                                                        size="sm"
                                                        style={{
                                                            backgroundColor: (tx.category?.color || '#737373') + '20',
                                                            color: tx.category?.color || '#737373',
                                                        }}
                                                    >
                                                        {tx.category?.name || 'Uncategorized'}
                                                    </Chip>
                                                </TableCell>
                                                <TableCell className="py-4 text-sm text-muted-foreground">
                                                    {tx.contact?.name || '—'}
                                                </TableCell>
                                                <TableCell className="py-4">
                                                    <p className="max-w-[220px] truncate text-sm text-muted-foreground" title={tx.description}>
                                                        {tx.description || '—'}
                                                    </p>
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </Modal>
    );
}

function StatTile({ icon: Icon, label, value, delta, good, trend, dataKey, color, inverse = false, loading }) {
    return (
        <Tile inverse={inverse} className="flex min-w-0 flex-col gap-3">
            <div className="flex items-center gap-2">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${inverse ? 'bg-white/10' : 'bg-primary-3 text-primary'}`}>
                    <Icon className="h-4 w-4" />
                </span>
                <span className="text-sm font-medium">{label}</span>
            </div>
            <div className="min-w-0">
                {typeof delta === 'number' ? <Delta value={delta} good={good} /> : <span className={`text-xs ${inverse ? 'text-white/60' : 'text-muted-foreground'}`}>All wallets</span>}
                {loading ? (
                    <Skeleton className="mt-1 h-7 w-3/4 rounded-lg" />
                ) : (
                    <p className="mt-0.5 truncate text-xl font-semibold tabular-nums tracking-tight" title={value}>{value}</p>
                )}
            </div>
            <Sparkline data={trend} dataKey={dataKey} color={color} />
        </Tile>
    );
}

function MiniStat({ icon: Icon, label, value, note, loading }) {
    return (
        <div className="rounded-[22px] bg-panel p-4">
            <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-3 text-primary"><Icon className="h-4 w-4" /></span>
                <span className="truncate text-sm font-medium">{label}</span>
            </div>
            <div className="mt-3">{note}</div>
            {loading ? <Skeleton className="mt-1 h-7 w-2/3 rounded-lg" /> : <p className="mt-0.5 truncate text-xl font-semibold tabular-nums tracking-tight">{value}</p>}
        </div>
    );
}

// Net worth hero: its own card with a gradient derived from the chosen accent.
function NetWorthCard({ value, walletCount, trend, loading, onOpen }) {
    return (
        <section
            className="relative isolate overflow-hidden rounded-[28px] p-5 text-white sm:p-6"
            style={{
                background: [
                    'radial-gradient(90% 120% at 100% 0%, color-mix(in oklab, var(--primary) 70%, white) 0%, transparent 55%)',
                    'radial-gradient(70% 90% at 0% 100%, color-mix(in oklab, var(--primary) 60%, #3b0764) 0%, transparent 60%)',
                    'linear-gradient(135deg, color-mix(in oklab, var(--primary) 30%, #07070b) 0%, color-mix(in oklab, var(--primary) 70%, #0b0b12) 60%, var(--primary) 100%)',
                ].join(', '),
            }}
        >
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -z-10 opacity-25"
                style={{
                    backgroundImage: 'linear-gradient(rgba(255,255,255,.35) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.35) 1px, transparent 1px)',
                    backgroundSize: '26px 26px',
                    maskImage: 'radial-gradient(ellipse 70% 80% at 85% 10%, #000 20%, transparent 75%)',
                    WebkitMaskImage: 'radial-gradient(ellipse 70% 80% at 85% 10%, #000 20%, transparent 75%)',
                }}
            />
            <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/20 backdrop-blur-sm">
                        <WalletIcon className="h-4 w-4" />
                    </span>
                    <div>
                        <p className="text-sm font-medium">Net worth</p>
                        <p className="text-xs text-white/65">{walletCount} wallet{walletCount === 1 ? '' : 's'} combined</p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onOpen}
                    aria-label="Open wallets"
                    title="Open wallets"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/20 transition-colors hover:bg-white/25"
                >
                    <ArrowUpRightIcon className="h-4 w-4" />
                </button>
            </div>
            <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                {loading ? (
                    <Skeleton className="h-10 w-48 rounded-xl bg-white/20" />
                ) : (
                    <p className="truncate text-4xl font-semibold tabular-nums tracking-tight sm:text-[42px]" title={value}>{value}</p>
                )}
                <div className="w-full sm:w-56">
                    <Sparkline data={trend} dataKey="netWorth" color="#ffffff" height={56} />
                </div>
            </div>
        </section>
    );
}

export function Dashboard() {
    const fmt = useFormatAmount();
    const navigate = useNavigate();
    const { hideBalances, setHideBalances } = useSettingsStore();
    const { data: categoryTree = [] } = useCategories();

    const todayParts = useMemo(() => getVietnamDateParts(), []);
    const [dashMonth, setDashMonth] = useState(todayParts.month - 1);
    const [dashYear, setDashYear] = useState(todayParts.year);
    const [budgetHealthOpen, setBudgetHealthOpen] = useState(false);

    const dateFilter = useMemo(() => {
        const { from, to } = getMonthRangeByParts(dashYear, dashMonth + 1);
        return { date_from: from, date_to: to };
    }, [dashMonth, dashYear]);

    const { data: kpis, isLoading: kpiLoading } = useDashboardKPIs(dateFilter);
    const { data: budgetHealth, isLoading: bhLoading } = useBudgetHealth(dateFilter);
    const [topCatLimit, setTopCatLimit] = useState('5');
    const { data: topCats, isLoading: tcLoading } = useTopCategories({
        ...dateFilter,
        limit: Number(topCatLimit),
    });
    const { data: walletsRaw, isLoading: accLoading } = useCalculatedWallets();

    const wallets = useMemo(() => {
        const raw = walletsRaw || [];
        return [...raw].sort((a, b) => {
            const idxA = PREDEFINED_WALLET_ORDER.indexOf(a.name);
            const idxB = PREDEFINED_WALLET_ORDER.indexOf(b.name);
            if (idxA !== -1 && idxB !== -1) return idxA - idxB;
            if (idxA !== -1) return -1;
            if (idxB !== -1) return 1;
            return (a.name || '').localeCompare(b.name || '');
        });
    }, [walletsRaw]);

    const { data: trend } = useTrend('month');
    const { data: recentPage, isLoading: recentLoading } = useTransactions({ page: 1, limit: 6, sortDate: TRANSACTION_SORT_MODES.NEWEST });

    const fmtMasked = (amount) => (hideBalances ? '***' : fmt(amount));
    const overallBudget = useMemo(
        () => summarizeOverallBudget(budgetHealth || [], dashYear, dashMonth, todayParts),
        [budgetHealth, dashYear, dashMonth, todayParts],
    );
    const toggleBalanceVisibility = () => setHideBalances(!hideBalances);
    // Biggest spenders first so the categories that matter most lead the list.
    const budgetsBySpent = useMemo(
        () => [...(budgetHealth || [])].sort((a, b) => Number(b.spent || 0) - Number(a.spent || 0)),
        [budgetHealth],
    );

    const months = Array.from({ length: 12 }, (_, i) => {
        const d = new Date();
        d.setMonth(i);
        return d.toLocaleString('en-US', { month: 'long' });
    });

    const years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);

    const openBudgetTransactions = (budget) => {
        const categoryId = budget?.category_id || budget?.category?.id;
        if (!categoryId) return;
        const params = new URLSearchParams({
            date_from: dateFilter.date_from,
            date_to: dateFilter.date_to,
            category_id: categoryId,
        });
        navigate(`/transactions?${params.toString()}`);
    };

    const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()));
    const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const monthLabel = format(new Date(dashYear, dashMonth, 1), 'MMMM yyyy');
    const recentTx = recentPage?.data || [];

    return (
        <div className="space-y-6">
            <PageHeader
                title={greeting}
                subtitle={`Here is where your money stands for ${monthLabel}.`}
                actions={
                    <>
                        <Button
                            isIconOnly
                            color="surface"
                            aria-label={hideBalances ? 'Show amounts' : 'Hide amounts'}
                            title={hideBalances ? 'Show amounts' : 'Hide amounts'}
                            onPress={toggleBalanceVisibility}
                        >
                            {hideBalances ? <EyeIcon className="h-5 w-5" /> : <EyeSlashIcon className="h-5 w-5" />}
                        </Button>
                        <Select
                            aria-label="Select month"
                            className="w-36"
                            triggerClassName="rounded-full border-transparent"
                            selectedKeys={[`${dashMonth}`]}
                            onSelectionChange={(keys) => setDashMonth(Number(Array.from(keys)[0]))}
                        >
                            {months.map((m, i) => (
                                <SelectItem key={`${i}`} textValue={m}>{m}</SelectItem>
                            ))}
                        </Select>
                        <Select
                            aria-label="Select year"
                            className="w-24"
                            triggerClassName="rounded-full border-transparent"
                            selectedKeys={[`${dashYear}`]}
                            onSelectionChange={(keys) => setDashYear(Number(Array.from(keys)[0]))}
                        >
                            {years.map((y) => (
                                <SelectItem key={`${y}`} textValue={`${y}`}>{y}</SelectItem>
                            ))}
                        </Select>
                        <Button
                            color="primary"
                            className="hidden md:inline-flex"
                            startContent={<PlusIcon className="h-4 w-4" />}
                            onPress={() => navigate('/transactions', { state: { openTransaction: 'new' } })}
                        >
                            Add transaction
                        </Button>
                    </>
                }
            />

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:items-start">
                {/* Right column first in the DOM order on phones: the month at a glance comes before charts. */}
                <div className="order-first space-y-4 xl:order-none xl:col-span-6 xl:col-start-7 xl:row-start-1">
                <NetWorthCard
                    value={fmtMasked(kpis?.totalBalance || 0)}
                    walletCount={wallets.length}
                    trend={trend}
                    loading={kpiLoading}
                    onOpen={() => navigate('/wallets')}
                />
                <Panel
                    title="This month"
                    subtitle={monthLabel}
                    actions={
                        <Button
                            isIconOnly
                            color="surface"
                            aria-label="Open this month in Transactions"
                            title="Open this month in Transactions"
                            onPress={() => navigate(`/transactions?${new URLSearchParams(dateFilter).toString()}`)}
                        >
                            <ArrowUpRightIcon className="h-4 w-4" />
                        </Button>
                    }
                >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <StatTile
                            icon={ArrowDownLeftIcon}
                            label="Income"
                            value={fmtMasked(kpis?.monthlyIncome || 0)}
                            delta={kpis?.deltas?.income}
                            good={(kpis?.deltas?.income ?? 0) >= 0}
                            trend={trend}
                            dataKey="income"
                            color="var(--primary-2)"
                            loading={kpiLoading}
                        />
                        <StatTile
                            icon={ArrowUpRightIcon}
                            label="Spent"
                            value={fmtMasked(kpis?.monthlyExpenses || 0)}
                            delta={kpis?.deltas?.expenses}
                            good={(kpis?.deltas?.expenses ?? 0) <= 0}
                            trend={trend}
                            dataKey="expense"
                            color="var(--chart-1)"
                            loading={kpiLoading}
                        />
                    </div>
                </Panel>

                    <div className="grid grid-cols-2 gap-4">
                        <MiniStat
                            icon={BanknotesIcon}
                            label="Savings rate"
                            loading={kpiLoading}
                            value={`${(kpis?.savingsRate || 0).toFixed(1)}%`}
                            note={typeof kpis?.deltas?.savingsRate === 'number'
                                ? <Delta value={kpis.deltas.savingsRate} good={kpis.deltas.savingsRate >= 0} />
                                : <span className="text-xs text-muted-foreground">vs last month</span>}
                        />
                        <MiniStat
                            icon={ChartPieIcon}
                            label="Budget used"
                            loading={bhLoading}
                            value={budgetHealth && budgetHealth.length > 0 ? `${overallBudget.percentage.toFixed(0)}%` : '—'}
                            note={budgetHealth && budgetHealth.length > 0
                                ? <span className={`text-xs font-medium ${overallBudget.isOver ? 'text-destructive' : 'text-muted-foreground'}`}>
                                    {overallBudget.isOver ? `Over by ${fmtMasked(Math.abs(overallBudget.remaining))}` : `${fmtMasked(overallBudget.remaining)} left`}
                                </span>
                                : <span className="text-xs text-muted-foreground">No budgets yet</span>}
                        />
                    </div>

                <Panel
                    title="Recent transactions"
                    subtitle="Latest activity across all wallets"
                    actions={<Button size="sm" color="surface" onPress={() => navigate('/transactions')}>View all</Button>}
                >
                    <Tile className="!p-2 sm:!p-3">
                        {recentLoading ? (
                            <div className="space-y-2 p-2">
                                {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-11 w-full rounded-xl" />)}
                            </div>
                        ) : recentTx.length === 0 ? (
                            <p className="py-10 text-center text-sm text-muted-foreground">No transactions yet</p>
                        ) : (
                            <div role="table" aria-label="Recent transactions">
                                <div role="row" className="hidden grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_96px_minmax(0,1fr)] gap-3 border-b border-border px-2 pb-2 text-xs text-muted-foreground sm:grid">
                                    <span role="columnheader">Name</span>
                                    <span role="columnheader">Wallet</span>
                                    <span role="columnheader">Date</span>
                                    <span role="columnheader" className="text-right">Amount</span>
                                </div>
                                {recentTx.map((tx) => (
                                    <button
                                        key={tx.id}
                                        type="button"
                                        role="row"
                                        onClick={() => navigate('/transactions', { state: { openTransaction: { intent: 'edit', data: tx } } })}
                                        className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-muted sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_96px_minmax(0,1fr)]"
                                    >
                                        <span role="cell" className="flex min-w-0 items-center gap-3">
                                            <span
                                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                                                style={{ backgroundColor: (tx.category?.color || '#737373') + '1f', color: tx.category?.color || '#737373' }}
                                            >
                                                <DynamicIcon name={tx.category?.icon} className="h-4 w-4" />
                                            </span>
                                            <span className="min-w-0">
                                                <span className="block truncate text-sm font-medium">{tx.description || tx.category?.name || 'Transaction'}</span>
                                                <span className="block truncate text-xs text-muted-foreground sm:hidden">
                                                    {format(new Date(tx.date), 'MMM d')} · {tx.wallet?.name || '—'}
                                                </span>
                                                <span className="hidden truncate text-xs text-muted-foreground sm:block">{tx.category?.name || 'Uncategorized'}</span>
                                            </span>
                                        </span>
                                        <span role="cell" className="hidden truncate text-sm text-muted-foreground sm:block">{tx.wallet?.name || '—'}</span>
                                        <span role="cell" className="hidden text-sm text-muted-foreground sm:block">{format(new Date(tx.date), 'MMM d, yyyy')}</span>
                                        <span role="cell" className="text-right">
                                            {hideBalances ? <span className="text-sm">***</span> : <AmountDisplay amount={Number(tx.amount)} type={tx.type} className="text-sm" />}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </Tile>
                </Panel>

                <Panel
                    title="Budget health"
                    subtitle={monthLabel}
                    actions={<Button size="sm" color="surface" onPress={() => setBudgetHealthOpen(true)}>Explore</Button>}
                >
                    <Tile className="space-y-5">
                        {bhLoading ? (
                            <div className="space-y-4">
                                {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-10 w-full rounded-xl" />)}
                            </div>
                        ) : !budgetHealth || budgetHealth.length === 0 ? (
                            <EmptyState icon={ChartPieIcon} title="No budgets this month" description="Create a budget to see how your spending is pacing." />
                        ) : (
                            <>
                                <div className="flex items-center gap-5">
                                    <RingProgress
                                        size={112}
                                        stroke={11}
                                        value={overallBudget.percentage}
                                        tone={overallBudget.percentage > 90 ? 'danger' : overallBudget.percentage > 75 ? 'warning' : 'primary'}
                                        marker={overallBudget.elapsedPercentage > 0 && overallBudget.elapsedPercentage < 100 ? overallBudget.elapsedPercentage : undefined}
                                        label="Overall budget used"
                                    >
                                        <div className="text-center leading-tight">
                                            <p className="text-xl font-semibold tabular-nums tracking-tight">{overallBudget.percentage.toFixed(0)}%</p>
                                            <p className="text-[11px] text-muted-foreground">used</p>
                                        </div>
                                    </RingProgress>
                                    <div className="min-w-0 space-y-1">
                                        <p className="text-xs text-muted-foreground">Overall</p>
                                        <p className="truncate text-lg font-semibold tabular-nums tracking-tight">
                                            {fmtMasked(overallBudget.totalSpent)}
                                            <span className="text-sm font-normal text-muted-foreground"> / {fmtMasked(overallBudget.totalBudget)}</span>
                                        </p>
                                        <p className={`text-xs ${overallBudget.isAheadOfPace ? 'text-warning' : 'text-muted-foreground'}`}>
                                            {overallBudget.elapsedPercentage > 0 && overallBudget.elapsedPercentage < 100
                                                ? `${overallBudget.isAheadOfPace ? 'Spending faster than the month' : 'On pace'} · dot marks ${overallBudget.elapsedPercentage.toFixed(0)}% of the month`
                                                : overallBudget.elapsedPercentage >= 100 ? 'Month closed' : 'Upcoming month'}
                                        </p>
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 gap-1 border-t border-border pt-3 sm:grid-cols-2">
                                    {budgetsBySpent.map((b) => (
                                        <button
                                            key={b.id}
                                            type="button"
                                            onClick={() => openBudgetTransactions(b)}
                                            className="flex w-full items-center gap-3 rounded-2xl p-2 text-left transition-colors hover:bg-muted"
                                        >
                                            <RingProgress
                                                size={44}
                                                stroke={5}
                                                value={b.percentage}
                                                tone={b.percentage > 90 ? 'danger' : b.percentage > 75 ? 'warning' : 'primary'}
                                                label={`${b.category?.name} budget used`}
                                            >
                                                <span className="text-[10px] font-semibold tabular-nums">{b.percentage.toFixed(0)}%</span>
                                            </RingProgress>
                                            <span className="min-w-0">
                                                <span className="block truncate text-sm font-medium">{b.category?.name || 'Unknown'}</span>
                                                <span className="block truncate text-xs tabular-nums text-muted-foreground">
                                                    <span className="text-foreground">{fmtMasked(b.spent)}</span> / {fmtMasked(b.amount)}
                                                </span>
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            </>
                        )}
                    </Tile>
                </Panel>

                </div>
                <div className="space-y-4 xl:col-span-6 xl:col-start-1 xl:row-start-1">
                    <TrendChart />
                <Panel
                    title="Top expenses"
                    subtitle={monthLabel}
                    actions={
                        <Select
                            aria-label="How many categories"
                            size="sm"
                            className="w-28"
                            triggerClassName="rounded-full border-transparent"
                            selectedKeys={[topCatLimit]}
                            onSelectionChange={(keys) => setTopCatLimit(Array.from(keys)[0])}
                        >
                            <SelectItem key="5" textValue="Top 5">Top 5</SelectItem>
                            <SelectItem key="10" textValue="Top 10">Top 10</SelectItem>
                            <SelectItem key="20" textValue="Top 20">Top 20</SelectItem>
                            <SelectItem key="9999" textValue="All">All</SelectItem>
                        </Select>
                    }
                >
                    <Tile className="!p-2">
                        {tcLoading ? (
                            <div className="space-y-2 p-2">
                                {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-11 w-full rounded-xl" />)}
                            </div>
                        ) : !topCats || topCats.length === 0 ? (
                            <p className="py-10 text-center text-sm text-muted-foreground">No expenses recorded</p>
                        ) : (
                            <ul>
                                {topCats.slice(0, Number(topCatLimit)).map((cat, i) => {
                                    const share = kpis?.monthlyExpenses ? (Math.abs(cat.total) / kpis.monthlyExpenses) * 100 : 0;
                                    return (
                                        <li key={cat.id || i} className="flex items-center justify-between gap-3 rounded-xl px-2 py-2.5">
                                            <CategoryBadge category={cat} />
                                            <div className="shrink-0 text-right">
                                                <p className="text-sm font-semibold tabular-nums">{hideBalances ? '***' : fmt(Math.abs(cat.total))}</p>
                                                {share > 0 && (
                                                    <div className="mt-1 flex items-center justify-end gap-2">
                                                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                                                            <div className="h-full rounded-full bg-primary-2" style={{ width: `${Math.min(share, 100)}%` }} />
                                                        </div>
                                                        <span className="w-8 text-xs tabular-nums text-muted-foreground">{share.toFixed(0)}%</span>
                                                    </div>
                                                )}
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </Tile>
                </Panel>
                    <Panel
                        title="Wallets"
                        subtitle={`${wallets.length} active`}
                        actions={
                            <Button size="sm" color="surface" onPress={() => navigate('/wallets')}>View all</Button>
                        }
                    >
                        <Tile className="!p-2">
                            {accLoading ? (
                                <div className="space-y-2 p-2">
                                    {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-11 w-full rounded-xl" />)}
                                </div>
                            ) : wallets.length === 0 ? (
                                <p className="py-8 text-center text-sm text-muted-foreground">No wallets yet</p>
                            ) : (
                                <ul className="divide-y divide-border">
                                    {wallets.slice(0, 6).map((acc) => (
                                        <li key={acc.id} className="flex items-center justify-between gap-3 px-2 py-2.5">
                                            <div className="flex min-w-0 items-center gap-3">
                                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-3 text-sm font-semibold text-primary">
                                                    {(acc.name || '?').charAt(0).toUpperCase()}
                                                </span>
                                                <div className="min-w-0">
                                                    <p className="truncate text-sm font-medium">{acc.name}</p>
                                                    <p className="text-xs capitalize text-muted-foreground">{acc.type}</p>
                                                </div>
                                            </div>
                                            <span className={`shrink-0 text-sm font-semibold tabular-nums ${Number(acc.liveBalance) < 0 ? 'text-destructive' : ''}`}>
                                                {fmtMasked(acc.liveBalance)}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Tile>
                    </Panel>
                </div>
            </div>

            <BudgetHealthModal
                open={budgetHealthOpen}
                onClose={() => setBudgetHealthOpen(false)}
                month={dashMonth}
                year={dashYear}
                months={months}
                years={years}
                onMonthChange={setDashMonth}
                onYearChange={setDashYear}
                budgetHealth={budgetHealth || []}
                loading={bhLoading}
                formatAmount={fmtMasked}
                categoryTree={categoryTree}
                navigateToTransactions={openBudgetTransactions}
            />
        </div>
    );
}
