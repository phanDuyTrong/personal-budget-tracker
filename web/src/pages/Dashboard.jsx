import { Progress } from "@/components/ui/compat";
import React, { useState, useMemo } from 'react';
import { useDashboardKPIs, useBudgetHealth, useTopCategories, useTrend } from '@/features/dashboard/hooks';
import { summarizeOverallBudget } from '@/features/dashboard/money';
import { useCalculatedWallets } from '@/features/wallets/hooks';
import { useCategories } from '@/features/categories/hooks';
import { useTransactions } from '@/features/transactions/hooks';
import { TRANSACTION_SORT_MODES, sortTransactionsForDisplay } from '@/features/transactions/sort';
import { useDateFormat, useFormatAmount, useT } from '@/hooks/useTranslation';
import { AmountDisplay, CategoryBadge, CountUp, Delta, DynamicIcon, EmptyState, Modal, PageHeader, Panel, RingProgress, TableSkeleton, Tile } from '@/components/ui';
import { Sparkline } from '@/components/ui/Sparkline';
import { Skeleton } from "@/components/ui/compat";
import { Select, SelectItem } from "@/components/ui/compat";
import { Button } from "@/components/ui/compat";
import { Chip } from "@/components/ui/compat";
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
    const t = useT();
    const fmtDate = useDateFormat();
    const [sortMode, setSortMode] = useState('spent-desc');
    const [selectedBudgetId, setSelectedBudgetId] = useState(null);

    const scope = useMemo(() => getMonthRangeByParts(year, month + 1), [month, year]);

    const sortedBudgets = useMemo(() => {
        const rows = [...(budgetHealth || [])];
        rows.sort((left, right) => {
            if (sortMode === 'spent-asc') return Number(left.spent || 0) - Number(right.spent || 0);
            if (sortMode === 'budget-asc') return Number(left.limit || 0) - Number(right.limit || 0);
            if (sortMode === 'budget-desc') return Number(right.limit || 0) - Number(left.limit || 0);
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
    const selectedLabel = selectedBudget?.category?.name || t('dashboard.selectedCategory');

    return (
        <Modal open={open} onClose={onClose} title={t('dashboard.explorerTitle')} size="5xl">
            <div className="space-y-6">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <Select
                        aria-label={t('dashboard.selectMonth')}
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
                        aria-label={t('dashboard.selectYear')}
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
                        aria-label={t('dashboard.sortBudgets')}
                        selectedKeys={[sortMode]}
                        onSelectionChange={(keys) => setSortMode(Array.from(keys)[0])}
                        variant="flat"
                    >
                        <SelectItem key="spent-desc" textValue={t('dashboard.sortSpentDesc')}>
                            {t('dashboard.sortSpentDesc')}
                        </SelectItem>
                        <SelectItem key="spent-asc" textValue={t('dashboard.sortSpentAsc')}>
                            {t('dashboard.sortSpentAsc')}
                        </SelectItem>
                        <SelectItem key="budget-desc" textValue={t('dashboard.sortBudgetDesc')}>
                            {t('dashboard.sortBudgetDesc')}
                        </SelectItem>
                        <SelectItem key="budget-asc" textValue={t('dashboard.sortBudgetAsc')}>
                            {t('dashboard.sortBudgetAsc')}
                        </SelectItem>
                    </Select>
                </div>

                <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)] xl:items-start">
                    <div className="space-y-3 min-w-0">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm font-medium text-foreground">{t('dashboard.budgetList')}</p>
                                <p className="text-sm text-muted-foreground">{fmtDate(new Date(year, month, 1), 'LLLL yyyy')}</p>
                            </div>
                            <Chip size="sm" variant="flat">
                                {t('dashboard.itemCount', { n: sortedBudgets.length })}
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
                                title={t('dashboard.noActiveBudgets')}
                                description={t('dashboard.noActiveBudgetsDesc')}
                            />
                        ) : (
                            <div className="max-h-[60vh] space-y-2 overflow-auto p-1">
                                {sortedBudgets.map((budget) => {
                                    const isSelected = budget.id === selectedBudgetId;
                                    return (
                                        <button
                                            key={budget.id}
                                            type="button"
                                            onClick={() => setSelectedBudgetId(budget.id)}
                                            aria-pressed={isSelected}
                                            className={`w-full rounded-2xl p-3 text-left ring-inset transition ${
                                                isSelected
                                                    ? 'bg-card ring-2 ring-primary shadow-sm'
                                                    : 'bg-muted ring-1 ring-transparent hover:ring-border'
                                            }`}
                                        >
                                            <div className="flex items-center gap-3">
                                                <RingProgress
                                                    size={52}
                                                    stroke={6}
                                                    value={Number(budget.percentage || 0)}
                                                    tone={budget.percentage > 90 ? 'danger' : budget.percentage > 75 ? 'warning' : 'success'}
                                                    label={t('dashboard.budgetUsedLabel', { name: budget.category?.name })}
                                                >
                                                    <span className="text-[11px] font-semibold tabular-nums">{Number(budget.percentage || 0).toFixed(0)}%</span>
                                                </RingProgress>
                                                <div className="min-w-0 flex-1">
                                                    <p className="truncate font-medium text-foreground">{budget.category?.name || t('common.unknown')}</p>
                                                    <p className="truncate text-xs tabular-nums text-muted-foreground">
                                                        <span className="font-medium text-foreground">{formatAmount(budget.spent)}</span> / {formatAmount(budget.limit)}{budget.is_yearly ? ` · ${t('budgets.yearlyShort')}` : ''}
                                                    </p>
                                                </div>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div className="space-y-4 min-w-0">
                        <div className="flex flex-col gap-3 rounded-3xl bg-muted p-4 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex items-center gap-4">
                            {selectedBudget && (
                                <RingProgress
                                    size={76}
                                    stroke={8}
                                    value={Number(selectedBudget.percentage || 0)}
                                    tone={selectedBudget.percentage > 90 ? 'danger' : selectedBudget.percentage > 75 ? 'warning' : 'success'}
                                    label={t('dashboard.selectedBudgetUsed')}
                                >
                                    <span className="text-sm font-semibold tabular-nums">{Number(selectedBudget.percentage || 0).toFixed(0)}%</span>
                                </RingProgress>
                            )}
                            <div>
                                <p className="text-xs text-muted-foreground">{t('dashboard.selectedBudget')}</p>
                                <h3 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
                                    {selectedLabel}
                                </h3>
                                <p className="text-sm text-muted-foreground">
                                    {selectedBudget
                                        ? t('dashboard.spentOf', { spent: formatAmount(selectedBudget.spent), total: formatAmount(selectedBudget.limit) })
                                        : t('dashboard.chooseBudget')}
                                </p>
                            </div>
                            </div>
                            {selectedBudget && (
                                <Button
                                    color="primary"
                                    variant="flat"
                                    onPress={() => navigateToTransactions(selectedBudget)}
                                >
                                    {t('dashboard.openInTransactions')}
                                </Button>
                            )}
                        </div>

                        {!selectedBudget ? (
                            <EmptyState
                                title={t('dashboard.pickBudget')}
                                description={t('dashboard.pickBudgetDesc')}
                            />
                        ) : txLoading ? (
                            <TableSkeleton rows={6} cols={6} />
                        ) : txRows.length === 0 ? (
                            <EmptyState
                                title={t('dashboard.noBudgetTx')}
                                description={t('dashboard.noBudgetTxDesc')}
                            />
                        ) : (
                            <div className="overflow-hidden rounded-3xl bg-card">
                                <div className="flex items-center justify-between border-b border-border px-4 py-3 text-xs text-muted-foreground sm:px-5">
                                    <span>{t(txRows.length === 1 ? 'dashboard.txCountOne' : 'dashboard.txCount', { n: txRows.length })}</span>
                                    <span>{t('common.amount')}</span>
                                </div>
                                <ul className="max-h-[52vh] divide-y divide-border overflow-y-auto">
                                    {txRows.map((tx) => (
                                        <li key={tx.id} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40 sm:gap-4 sm:px-5">
                                            <div className="hidden w-20 shrink-0 sm:block">
                                                <p className="text-sm font-medium tabular-nums">{fmtDate(new Date(tx.date), 'd MMM')}</p>
                                                <p className="text-xs text-muted-foreground">{fmtDate(new Date(tx.date), 'EEE')}</p>
                                            </div>
                                            <span
                                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                                                style={{ backgroundColor: (tx.category?.color || '#737373') + '1f', color: tx.category?.color || '#737373' }}
                                            >
                                                <DynamicIcon name={tx.category?.icon} className="h-4 w-4" />
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-sm font-medium" title={tx.description || undefined}>
                                                    {tx.description || tx.category?.name || t('common.transaction')}
                                                </p>
                                                <p className="truncate text-xs text-muted-foreground">
                                                    <span className="sm:hidden">{fmtDate(new Date(tx.date), 'd MMM')} · </span>
                                                    {[tx.wallet?.name, tx.contact?.name].filter(Boolean).join(' · ') || '—'}
                                                </p>
                                            </div>
                                            <AmountDisplay amount={Number(tx.amount)} type="expense" className="shrink-0 text-sm" />
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </Modal>
    );
}

const formatPercent = (n) => `${n.toFixed(1)}%`;

function StatTile({ icon: Icon, label, value, display, delta, good, trend, dataKey, color, fill, inverse = false, loading }) {
    const t = useT();
    return (
        <Tile inverse={inverse} className="flex min-w-0 flex-col gap-3">
            <div className="flex items-center gap-2">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${inverse ? 'bg-white/10' : 'bg-primary-3 text-primary'}`}>
                    <Icon className="h-4 w-4" />
                </span>
                <span className="text-sm font-medium">{label}</span>
            </div>
            <div className="min-w-0">
                {typeof delta === 'number' ? <Delta value={delta} good={good} /> : <span className={`text-xs ${inverse ? 'text-white/60' : 'text-muted-foreground'}`}>{t('dashboard.allWallets')}</span>}
                {loading ? (
                    <Skeleton className="mt-1 h-7 w-3/4 rounded-lg" />
                ) : (
                    <p className="mt-0.5 truncate text-xl font-semibold tabular-nums tracking-tight" title={value}>{display ?? value}</p>
                )}
            </div>
            <Sparkline data={trend} dataKey={dataKey} color={color} fill={fill} />
        </Tile>
    );
}

function MiniStat({ icon: Icon, label, value, display, note, loading }) {
    return (
        <div className="rounded-[22px] bg-panel p-4">
            <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-3 text-primary"><Icon className="h-4 w-4" /></span>
                <span className="truncate text-sm font-medium">{label}</span>
            </div>
            <div className="mt-3">{note}</div>
            {loading ? <Skeleton className="mt-1 h-7 w-2/3 rounded-lg" /> : <p className="mt-0.5 truncate text-xl font-semibold tabular-nums tracking-tight">{display ?? value}</p>}
        </div>
    );
}

// Net worth hero: its own card with a gradient derived from the chosen accent.
function NetWorthCard({ value, display, walletCount, trend, loading, onOpen }) {
    const t = useT();
    return (
        <section className="hero-gradient rounded-[28px] p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/20 backdrop-blur-sm">
                        <WalletIcon className="h-4 w-4" />
                    </span>
                    <div>
                        <p className="text-sm font-medium">{t('dashboard.netWorthTitle')}</p>
                        <p className="text-xs text-white/65">{t(walletCount === 1 ? 'dashboard.walletsCombinedOne' : 'dashboard.walletsCombined', { n: walletCount })}</p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onOpen}
                    aria-label={t('dashboard.openWallets')}
                    title={t('dashboard.openWallets')}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/20 transition-colors hover:bg-white/25"
                >
                    <ArrowUpRightIcon className="h-4 w-4" />
                </button>
            </div>
            <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                {loading ? (
                    <Skeleton className="h-10 w-48 rounded-xl bg-white/20" />
                ) : (
                    <p className="truncate text-4xl font-semibold tabular-nums tracking-tight sm:text-[42px]" title={value}>{display ?? value}</p>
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
    const t = useT();
    const fmtDate = useDateFormat();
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

    const months = Array.from({ length: 12 }, (_, i) => fmtDate(new Date(2000, i, 1), 'LLLL'));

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
    const greeting = t(hour < 12 ? 'dashboard.goodMorning' : hour < 18 ? 'dashboard.goodAfternoon' : 'dashboard.goodEvening');
    const monthLabel = fmtDate(new Date(dashYear, dashMonth, 1), 'LLLL yyyy');
    const recentTx = recentPage?.data || [];

    return (
        <div className="space-y-6">
            <PageHeader
                title={greeting}
                subtitle={t('dashboard.greetingSub', { month: monthLabel })}
                actions={
                    <>
                        <Button
                            isIconOnly
                            color="surface"
                            aria-label={t(hideBalances ? 'dashboard.showAmounts' : 'dashboard.hideAmounts')}
                            title={t(hideBalances ? 'dashboard.showAmounts' : 'dashboard.hideAmounts')}
                            onPress={toggleBalanceVisibility}
                        >
                            {hideBalances ? <EyeIcon className="h-5 w-5" /> : <EyeSlashIcon className="h-5 w-5" />}
                        </Button>
                        <Select
                            aria-label={t('dashboard.selectMonth')}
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
                            aria-label={t('dashboard.selectYear')}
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
                            {t('transactions.addTransaction')}
                        </Button>
                    </>
                }
            />

            <div className="stagger grid grid-cols-1 gap-4 xl:grid-cols-12 xl:items-start">
                {/* Right column first in the DOM order on phones: the month at a glance comes before charts. */}
                <div className="order-first space-y-4 xl:order-none xl:col-span-6 xl:col-start-7 xl:row-start-1">
                <NetWorthCard
                    value={fmtMasked(kpis?.totalBalance || 0)}
                    display={<CountUp value={kpis?.totalBalance || 0} format={fmtMasked} />}
                    walletCount={wallets.length}
                    trend={trend}
                    loading={kpiLoading}
                    onOpen={() => navigate('/wallets')}
                />
                <Panel
                    title={t('dashboard.thisMonth')}
                    subtitle={monthLabel}
                    actions={
                        <Button
                            isIconOnly
                            color="surface"
                            aria-label={t('dashboard.openMonthTx')}
                            title={t('dashboard.openMonthTx')}
                            onPress={() => navigate(`/transactions?${new URLSearchParams(dateFilter).toString()}`)}
                        >
                            <ArrowUpRightIcon className="h-4 w-4" />
                        </Button>
                    }
                >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <StatTile
                            icon={ArrowDownLeftIcon}
                            label={t('dashboard.income')}
                            value={fmtMasked(kpis?.monthlyIncome || 0)}
                            display={<CountUp value={kpis?.monthlyIncome || 0} format={fmtMasked} />}
                            delta={kpis?.deltas?.income}
                            good={(kpis?.deltas?.income ?? 0) >= 0}
                            trend={trend}
                            dataKey="income"
                            color="var(--primary-2)"
                            fill="var(--primary)"
                            loading={kpiLoading}
                        />
                        <StatTile
                            icon={ArrowUpRightIcon}
                            label={t('dashboard.spent')}
                            value={fmtMasked(kpis?.monthlyExpenses || 0)}
                            display={<CountUp value={kpis?.monthlyExpenses || 0} format={fmtMasked} />}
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
                            label={t('dashboard.savingsRate')}
                            loading={kpiLoading}
                            value={`${(kpis?.savingsRate || 0).toFixed(1)}%`}
                            display={<CountUp value={kpis?.savingsRate || 0} format={formatPercent} />}
                            note={typeof kpis?.deltas?.savingsRate === 'number'
                                ? <Delta value={kpis.deltas.savingsRate} good={kpis.deltas.savingsRate >= 0} />
                                : <span className="text-xs text-muted-foreground">{t('dashboard.vsLastMonthShort')}</span>}
                        />
                        <MiniStat
                            icon={ChartPieIcon}
                            label={t('dashboard.budgetUsed')}
                            loading={bhLoading}
                            value={budgetHealth && budgetHealth.length > 0 ? `${overallBudget.percentage.toFixed(0)}%` : '—'}
                            note={budgetHealth && budgetHealth.length > 0
                                ? <span className={`text-xs font-medium ${overallBudget.isOver ? 'text-destructive' : 'text-muted-foreground'}`}>
                                    {overallBudget.isOver ? t('dashboard.overBy', { amount: fmtMasked(Math.abs(overallBudget.remaining)) }) : t('dashboard.amountLeft', { amount: fmtMasked(overallBudget.remaining) })}
                                </span>
                                : <span className="text-xs text-muted-foreground">{t('dashboard.noBudgetsYet')}</span>}
                        />
                    </div>

                <Panel
                    title={t('dashboard.recentTx')}
                    subtitle={t('dashboard.recentTxSub')}
                    actions={<Button size="sm" color="surface" onPress={() => navigate('/transactions')}>{t('common.viewAll')}</Button>}
                >
                    <Tile className="!p-2 sm:!p-3">
                        {recentLoading ? (
                            <div className="space-y-2 p-2">
                                {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-11 w-full rounded-xl" />)}
                            </div>
                        ) : recentTx.length === 0 ? (
                            <p className="py-10 text-center text-sm text-muted-foreground">{t('dashboard.noTxYet')}</p>
                        ) : (
                            <div role="table" aria-label={t('dashboard.recentTx')}>
                                <div role="row" className="hidden grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_96px_minmax(0,1fr)] gap-3 border-b border-border px-2 pb-2 text-xs text-muted-foreground sm:grid">
                                    <span role="columnheader">{t('common.name')}</span>
                                    <span role="columnheader">{t('common.wallet')}</span>
                                    <span role="columnheader">{t('common.date')}</span>
                                    <span role="columnheader" className="text-right">{t('common.amount')}</span>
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
                                                <span className="block truncate text-sm font-medium">{tx.description || tx.category?.name || t('common.transaction')}</span>
                                                <span className="block truncate text-xs text-muted-foreground sm:hidden">
                                                    {fmtDate(new Date(tx.date), 'd MMM')} · {tx.wallet?.name || '—'}
                                                </span>
                                                <span className="hidden truncate text-xs text-muted-foreground sm:block">{tx.category?.name || t('common.uncategorized')}</span>
                                            </span>
                                        </span>
                                        <span role="cell" className="hidden truncate text-sm text-muted-foreground sm:block">{tx.wallet?.name || '—'}</span>
                                        <span role="cell" className="hidden text-sm text-muted-foreground sm:block">{fmtDate(new Date(tx.date), 'd MMM yyyy')}</span>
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
                    title={t('dashboard.budgetHealth')}
                    subtitle={monthLabel}
                    actions={<Button size="sm" color="surface" onPress={() => setBudgetHealthOpen(true)}>{t('dashboard.explore')}</Button>}
                >
                    <Tile className="space-y-5">
                        {bhLoading ? (
                            <div className="space-y-4">
                                {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-10 w-full rounded-xl" />)}
                            </div>
                        ) : !budgetHealth || budgetHealth.length === 0 ? (
                            <EmptyState icon={ChartPieIcon} title={t('dashboard.noBudgetsMonth')} description={t('dashboard.noBudgetsMonthDesc')} />
                        ) : (
                            <>
                                <div className="flex items-center gap-5">
                                    <RingProgress
                                        size={112}
                                        stroke={11}
                                        value={overallBudget.percentage}
                                        tone={overallBudget.percentage > 90 ? 'danger' : overallBudget.percentage > 75 ? 'warning' : 'success'}
                                        marker={overallBudget.elapsedPercentage > 0 && overallBudget.elapsedPercentage < 100 ? overallBudget.elapsedPercentage : undefined}
                                        label={t('dashboard.overallUsed')}
                                    >
                                        <div className="text-center leading-tight">
                                            <p className="text-xl font-semibold tabular-nums tracking-tight">{overallBudget.percentage.toFixed(0)}%</p>
                                            <p className="text-[11px] text-muted-foreground">{t('dashboard.used')}</p>
                                        </div>
                                    </RingProgress>
                                    <div className="min-w-0 space-y-1">
                                        <p className="text-xs text-muted-foreground">{t('dashboard.overall')}</p>
                                        <p className="truncate text-lg font-semibold tabular-nums tracking-tight">
                                            {fmtMasked(overallBudget.totalSpent)}
                                            <span className="text-sm font-normal text-muted-foreground"> / {fmtMasked(overallBudget.totalBudget)}</span>
                                        </p>
                                        <p className={`text-xs ${overallBudget.isAheadOfPace ? 'text-warning' : 'text-muted-foreground'}`}>
                                            {overallBudget.elapsedPercentage > 0 && overallBudget.elapsedPercentage < 100
                                                ? `${t(overallBudget.isAheadOfPace ? 'dashboard.aheadOfPace' : 'dashboard.onPace')} · ${t('dashboard.dotMarks', { pct: overallBudget.elapsedPercentage.toFixed(0) })}`
                                                : t(overallBudget.elapsedPercentage >= 100 ? 'dashboard.monthClosed' : 'dashboard.upcomingMonth')}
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
                                                tone={b.percentage > 90 ? 'danger' : b.percentage > 75 ? 'warning' : 'success'}
                                                label={t('dashboard.budgetUsedLabel', { name: b.category?.name })}
                                            >
                                                <span className="text-[10px] font-semibold tabular-nums">{b.percentage.toFixed(0)}%</span>
                                            </RingProgress>
                                            <span className="min-w-0">
                                                <span className="block truncate text-sm font-medium">{b.category?.name || t('common.unknown')}</span>
                                                <span className="block truncate text-xs tabular-nums text-muted-foreground">
                                                    <span className="text-foreground">{fmtMasked(b.spent)}</span> / {fmtMasked(b.limit)}{b.is_yearly ? ` · ${t('budgets.yearlyShort')}` : ''}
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
                    title={t('dashboard.topExpenses')}
                    subtitle={monthLabel}
                    actions={
                        <Select
                            aria-label={t('dashboard.howMany')}
                            size="sm"
                            className="w-28"
                            triggerClassName="rounded-full border-transparent"
                            selectedKeys={[topCatLimit]}
                            onSelectionChange={(keys) => setTopCatLimit(Array.from(keys)[0])}
                        >
                            {['5', '10', '20'].map((n) => (
                                <SelectItem key={n} textValue={t('dashboard.topN', { n })}>{t('dashboard.topN', { n })}</SelectItem>
                            ))}
                            <SelectItem key="9999" textValue={t('common.all')}>{t('common.all')}</SelectItem>
                        </Select>
                    }
                >
                    <Tile className="!p-2">
                        {tcLoading ? (
                            <div className="space-y-2 p-2">
                                {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-11 w-full rounded-xl" />)}
                            </div>
                        ) : !topCats || topCats.length === 0 ? (
                            <p className="py-10 text-center text-sm text-muted-foreground">{t('dashboard.noExpenses')}</p>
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
                                                        <Progress value={Math.min(share, 100)} color="primary" size="sm" className="w-16" aria-label={t('dashboard.shareLabel', { name: cat.name })} />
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
                        title={t('nav.wallets')}
                        subtitle={t('dashboard.activeCount', { n: wallets.length })}
                        actions={
                            <Button size="sm" color="surface" onPress={() => navigate('/wallets')}>{t('common.viewAll')}</Button>
                        }
                    >
                        <Tile className="!p-2">
                            {accLoading ? (
                                <div className="space-y-2 p-2">
                                    {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-11 w-full rounded-xl" />)}
                                </div>
                            ) : wallets.length === 0 ? (
                                <p className="py-8 text-center text-sm text-muted-foreground">{t('dashboard.noWalletsYet')}</p>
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
                                                    <p className="text-xs text-muted-foreground">{t(`wallets.types.${acc.type}`)}</p>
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
