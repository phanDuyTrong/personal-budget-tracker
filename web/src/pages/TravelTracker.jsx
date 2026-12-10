import { useDisclosure } from "@/components/ui/compat";
import React, { useState, useMemo } from 'react';
import { useTripsWithCost, useTripTransactions, useTripMutations } from '@/features/trips/hooks';
import { useFormatAmount, useT } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/stores/settingsStore';
import { vi as viLocale } from 'date-fns/locale';
import { useWallets } from '@/features/wallets/hooks';
import { useCategories } from '@/features/categories/hooks';
import { useContacts } from '@/features/contacts/hooks';
import { useTransactionMutations } from '@/features/transactions/hooks';
import { TRANSACTION_SORT_MODES, sortTransactionsForDisplay } from '@/features/transactions/sort';
import { TransactionModal } from '@/pages/Transactions';
import { format, differenceInDays, parseISO } from 'date-fns';
import { 
    GlobeAmericasIcon, 
    CalculatorIcon, 
    CalendarIcon, 
    BanknotesIcon,
    PlusIcon,
    TrashIcon,
    PencilIcon,
    ChevronLeftIcon,
    FunnelIcon,
    MapPinIcon,
    MagnifyingGlassIcon,
    DocumentDuplicateIcon,
} from '@heroicons/react/24/outline';
import {
    Cell,
    Pie,
    PieChart,
    ResponsiveContainer,
} from 'recharts';

import { Button } from "@/components/ui/compat";
import { Input } from "@/components/ui/compat";
import { Select, SelectItem } from "@/components/ui/compat";
import { Autocomplete, AutocompleteItem } from "@/components/ui/compat";
import { Skeleton } from "@/components/ui/compat";
import { Modal as HeroModal, ModalContent, ModalHeader, ModalBody, ModalFooter } from "@/components/ui/compat";

import { 
    ConfirmModal,
    Panel,
    Tile,
    EmptyState,
    PageHeader,
    ViewToggle,
    useViewMode,
    DatePicker as CustomDatePicker,
} from '@/components/ui';
import { useToast } from '@/components/ui/useToast';
import { viFilter } from '@/lib/filters';
import { toISODate } from '@/lib/date';

// Translations with {n}-style placeholders.
function useTravelT() {
    const t = useT();
    const language = useSettingsStore((st) => st.language);
    const tf = (key, vars = {}) => String(t(key)).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
    const dateLocale = language === 'vi' ? viLocale : undefined;
    return { t, tf, dateLocale };
}

const TRIP_EMOJIS = ['✈️', '🏖️', '🏝️', '⛰️', '🏕️', '🏙️', '🚗', '🚆', '🛳️', '🎒', '🍜', '🎡', '🏯', '🗼', '🌸', '❄️'];

// Keep only the last full emoji the user typed (handles flags and skin tones).
function lastGrapheme(value) {
    if (!value) return '';
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
        const parts = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value)];
        return parts.length ? parts[parts.length - 1].segment : '';
    }
    return Array.from(value).slice(-1).join('');
}

function TripAvatar({ trip, size = 'md' }) {
    const box = size === 'lg' ? 'h-12 w-12 text-2xl' : size === 'sm' ? 'h-9 w-9 text-lg' : 'h-10 w-10 text-xl';
    return (
        <span className={`flex shrink-0 items-center justify-center rounded-full bg-primary-3 leading-none text-primary ${box}`} aria-hidden="true">
            {trip?.emoji ? trip.emoji : <GlobeAmericasIcon className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />}
        </span>
    );
}

const CHART_COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-4)', 'var(--chart-5)', 'var(--warning)', 'var(--chart-3)', 'var(--muted-foreground)'];

const normalizeSearchText = (value = '') =>
    String(value)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .trim();

function getTravelErrorMessage(error, fallback) {
    return error instanceof Error && error.message ? error.message : fallback;
}

function flattenCategories(categories) {
    const flat = [];
    const walk = (nodes, level = 0, root = null) => {
        (nodes || []).forEach((category) => {
            const currentRoot = root || category;
            flat.push({
                ...category,
                level,
                root,
                level2Name: level === 0 ? category.name : category.name,
                label: (level > 0 ? '　' : '') + category.name,
                rootName: currentRoot?.name || category.name,
            });
            if (category.children) walk(category.children, level + 1, currentRoot);
        });
    };
    walk(categories);
    return flat;
}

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

function DonutChart({ data, total, formatAmount }) {
    const { t } = useTravelT();
    const [activeIndex, setActiveIndex] = useState(0);
    const gid = 'donut' + React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
    const activeItem = data[activeIndex] || data[0];

    if (data.length === 0) {
        return <EmptyState icon={GlobeAmericasIcon} title={t('travel.noSpending')} description={t('travel.noSpendingDesc')} />;
    }

    return (
        <div className="flex flex-col items-center gap-5">
            <div className="relative h-72 w-72 overflow-visible [&_.recharts-sector]:cursor-pointer [&_.recharts-surface]:!overflow-visible [&_.recharts-wrapper]:!overflow-visible">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart margin={{ top: 24, right: 24, bottom: 24, left: 24 }}>
                        <defs>
                            {data.map((entry, i) => (
                                <linearGradient key={entry.name} id={`${gid}-${i}`} x1="0" y1="0" x2="1" y2="1">
                                    <stop offset="0%" style={{ stopColor: `color-mix(in oklab, ${entry.color} 70%, white)` }} />
                                    <stop offset="100%" style={{ stopColor: entry.color }} />
                                </linearGradient>
                            ))}
                        </defs>
                        <Pie
                            data={data}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={70}
                            outerRadius={96}
                            paddingAngle={3}
                            cornerRadius={9}
                            stroke="none"
                            activeIndex={activeIndex}
                            activeOuterRadius={108}
                            onMouseEnter={(_, index) => setActiveIndex(index)}
                            onMouseLeave={() => setActiveIndex(0)}
                        >
                            {data.map((entry, i) => (
                                <Cell key={entry.name} fill={`url(#${gid}-${i})`} />
                            ))}
                        </Pie>
                    </PieChart>
                </ResponsiveContainer>
                <div
                    className="pointer-events-none absolute left-1/2 top-1/2 h-32 w-32 -translate-x-1/2 -translate-y-1/2 rounded-full"
                    style={{
                        backgroundColor: 'var(--travel-donut-center-bg)',
                        boxShadow: 'var(--travel-donut-center-shadow)',
                    }}
                />
                <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 max-w-[130px] -translate-x-1/2 -translate-y-1/2 text-center">
                    <p className="truncate text-xs font-medium text-muted-foreground">
                        {activeItem?.name || t('travel.total')}
                    </p>
                    <p className="mt-1 text-lg font-semibold text-foreground">
                        {formatAmount(activeItem?.value || total)}
                    </p>
                </div>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
                {data.map((item, index) => (
                    <button
                        key={item.name}
                        type="button"
                        onMouseEnter={() => setActiveIndex(index)}
                        onFocus={() => setActiveIndex(index)}
                        className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                            activeIndex === index
                                ? 'bg-foreground text-background'
                                : 'bg-muted text-muted-foreground hover:text-foreground'
                        }`}
                    >
                        <span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                        {item.name}
                    </button>
                ))}
            </div>
        </div>
    );
}

// ─── Trip Detail View ───────────────────────────────────────────────────────
function TripDetailView({ trip, onBack, formatAmount }) {
    const { t, tf, dateLocale } = useTravelT();
    const { data: transactions = [], isLoading } = useTripTransactions(trip.id);
    const { data: wallets = [] } = useWallets();
    const { data: categoryTree = [] } = useCategories();
    const { data: contacts = [] } = useContacts();
    const { remove } = useTransactionMutations();
    const toast = useToast();

    const [filters, setFilters] = useState({
        search: '',
        categoryId: 'all',
        walletId: 'all',
        contactId: 'all',
        sortDate: TRANSACTION_SORT_MODES.NEWEST,
    });
    const [txModal, setTxModal] = useState(null);
    const [confirmTxDel, setConfirmTxDel] = useState(null);
    const [filtersOpen, setFiltersOpen] = useState(false);

    const flatCats = useMemo(() => flattenCategories(categoryTree), [categoryTree]);
    const categoryMap = useMemo(() => {
        const map = new Map();
        flatCats.forEach((cat) => map.set(cat.id, cat));
        return map;
    }, [flatCats]);
    const selectedCategoryIds = useMemo(
        () => collectCategoryAndDescendantIds(categoryTree, filters.categoryId),
        [categoryTree, filters.categoryId],
    );
    const expenseTransactions = useMemo(
        () => transactions.filter((tx) => tx.type === 'expense'),
        [transactions],
    );

    const filteredTransactions = useMemo(() => {
        const search = normalizeSearchText(filters.search);
        const rows = expenseTransactions.filter((tx) => {
            const matchesSearch = !search || [
                tx.description,
                tx.category?.name,
                tx.wallet?.name,
                tx.contact?.name,
                tx.amount,
                tx.date,
            ].filter(Boolean).some((value) => normalizeSearchText(value).includes(search));
            return (
                matchesSearch &&
                (selectedCategoryIds.length === 0 || selectedCategoryIds.includes(tx.category_id)) &&
                (filters.walletId === 'all' || tx.wallet_id === filters.walletId) &&
                (filters.contactId === 'all' || tx.contact_id === filters.contactId)
            );
        });
        return sortTransactionsForDisplay(rows, filters.sortDate);
    }, [expenseTransactions, filters, selectedCategoryIds]);

    const kpis = useMemo(() => {
        const total = expenseTransactions.reduce((s, tx) => s + Number(tx.net_amount ?? tx.amount), 0);
        const filteredTotal = filteredTransactions.reduce((s, tx) => s + Number(tx.net_amount ?? tx.amount), 0);
        const days = Math.max(differenceInDays(parseISO(trip.end_date), parseISO(trip.start_date)) + 1, 1);
        return { total, filteredTotal, avg: days > 0 ? total / days : 0, days };
    }, [expenseTransactions, filteredTransactions, trip]);

    const otherLabel = t('travel.other');
    const categorySummary = useMemo(() => {
        const groups = {};
        expenseTransactions.forEach((tx) => {
            const category = categoryMap.get(tx.category_id);
            const name = category?.level2Name || tx.category?.name || otherLabel;
            groups[name] = (groups[name] || 0) + Number(tx.net_amount ?? tx.amount);
        });
        let cursor = 0;
        return Object.entries(groups)
            .map(([name, value], index) => {
                const size = kpis.total > 0 ? (value / kpis.total) * 360 : 0;
                const item = {
                    name,
                    value,
                    color: CHART_COLORS[index % CHART_COLORS.length],
                    midpoint: cursor + size / 2,
                };
                cursor += size;
                return item;
            })
            .sort((a, b) => b.value - a.value);
    }, [categoryMap, expenseTransactions, kpis.total, otherLabel]);

    const updateFilter = (key, value) => {
        setFilters((prev) => ({
            ...prev,
            [key]: key === 'search' ? (value || '') : (value || 'all'),
        }));
    };

    const openCreateExpense = () => {
        setTxModal({
            amount: '',
            type: 'expense',
            walletId: '',
            categoryId: '',
            contactId: '',
            tripId: trip.id,
            description: '',
            date: toISODate(new Date()),
        });
    };

    const handleDeleteTx = async () => {
        try {
            await remove.mutateAsync(confirmTxDel);
            toast(t('travel.txDeleted'), 'success');
        } catch (error) {
            toast(getTravelErrorMessage(error, t('travel.txDeleteError')), 'error');
        }
        setConfirmTxDel(null);
    };

    const activeFilterCount = ['categoryId', 'walletId', 'contactId'].filter((k) => filters[k] !== 'all').length + (filters.search ? 1 : 0);
    const share = (v) => (kpis.total ? Math.min((v / kpis.total) * 100, 100) : 0);
    const rowActions = (tx) => (
        <div className="hidden shrink-0 items-center gap-0.5 transition-opacity md:flex md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100" onClick={(e) => e.stopPropagation()}>
            <Button isIconOnly size="sm" variant="light" aria-label={t('travel.duplicate')} title={t('travel.duplicate')} onClick={() => setTxModal({ intent: 'duplicate', data: { ...tx, trip_id: trip.id } })}>
                <DocumentDuplicateIcon className="h-4 w-4 text-muted-foreground" />
            </Button>
            <Button isIconOnly size="sm" variant="light" color="danger" aria-label={t('travel.delete')} title={t('travel.delete')} onClick={() => setConfirmTxDel(tx.id)}>
                <TrashIcon className="h-4 w-4" />
            </Button>
        </div>
    );

    return (
        <div className="space-y-6">
            <button
                type="button"
                onClick={onBack}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-card pl-2.5 pr-4 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
                <ChevronLeftIcon className="h-4 w-4" />
                {t('travel.backToTrips')}
            </button>

            <PageHeader
                title={<span className="flex items-center gap-3"><TripAvatar trip={trip} size="lg" />{trip.name}</span>}
                subtitle={
                    <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        {trip.destination && (
                            <span className="inline-flex items-center gap-1"><MapPinIcon className="h-4 w-4" />{trip.destination}</span>
                        )}
                        <span className="inline-flex items-center gap-1">
                            <CalendarIcon className="h-4 w-4" />
                            {format(parseISO(trip.start_date), 'dd/MM/yyyy')} → {format(parseISO(trip.end_date), 'dd/MM/yyyy')}
                        </span>
                    </span>
                }
                actions={
                    <Button color="primary" startContent={<PlusIcon className="h-4 w-4" />} onClick={openCreateExpense}>
                        {t('travel.addExpense')}
                    </Button>
                }
            />

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Tile inverse className="col-span-2 flex flex-col gap-6">
                    <div className="flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10"><BanknotesIcon className="h-4 w-4" /></span>
                        <span className="text-sm font-medium">{t('travel.totalCost')}</span>
                    </div>
                    <div>
                        <p className="text-xs text-inverse-foreground/60">{tf('travel.expenseCount', { n: expenseTransactions.length })}</p>
                        <p className="mt-0.5 truncate text-3xl font-semibold tabular-nums tracking-tight">{formatAmount(kpis.total)}</p>
                    </div>
                </Tile>
                <div className="rounded-[22px] bg-panel p-4 sm:p-5">
                    <div className="flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-3 text-primary"><CalculatorIcon className="h-4 w-4" /></span>
                        <span className="text-sm font-medium">{t('travel.dailyAvg')}</span>
                    </div>
                    <p className="mt-5 truncate text-xl font-semibold tabular-nums tracking-tight sm:text-2xl">{formatAmount(kpis.avg)}</p>
                </div>
                <div className="rounded-[22px] bg-panel p-4 sm:p-5">
                    <div className="flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-3 text-primary"><CalendarIcon className="h-4 w-4" /></span>
                        <span className="text-sm font-medium">{t('travel.tripDuration')}</span>
                    </div>
                    <p className="mt-5 text-xl font-semibold tabular-nums tracking-tight sm:text-2xl">{tf('travel.nDays', { n: kpis.days })}</p>
                </div>
            </div>

            <Panel title={t('travel.byCategory')} subtitle={t('travel.byCategoryHint')}>
                {categorySummary.length === 0 ? (
                    <Tile>
                        <EmptyState icon={GlobeAmericasIcon} title={t('travel.noSpending')} description={t('travel.noSpendingDesc')} />
                    </Tile>
                ) : (
                    <div className="grid grid-cols-1 gap-3 xl:grid-cols-[1fr_1.1fr]">
                        <Tile className="flex items-center justify-center">
                            <DonutChart data={categorySummary} total={kpis.total} formatAmount={formatAmount} />
                        </Tile>
                        <Tile className="!p-0 self-start overflow-hidden">
                            <ul className="divide-y divide-border">
                                {categorySummary.map((item) => (
                                    <li key={item.name} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                                        <span className="w-28 shrink-0 truncate text-sm font-medium sm:w-36">{item.name}</span>
                                        <div className="h-2 flex-1 rounded-full bg-foreground/[0.07] p-px">
                                            <div className="bar-fill h-full rounded-full" style={{ width: `${share(item.value)}%`, '--bar': item.color }} />
                                        </div>
                                        <span className="w-10 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{share(item.value).toFixed(0)}%</span>
                                        <span className="w-24 shrink-0 text-right text-sm font-semibold tabular-nums sm:w-28">{formatAmount(item.value)}</span>
                                    </li>
                                ))}
                            </ul>
                        </Tile>
                    </div>
                )}
            </Panel>

            <Panel
                title={t('travel.expenseList')}
                subtitle={`${tf('travel.txCount', { n: filteredTransactions.length })} · ${formatAmount(kpis.filteredTotal)}`}
            >
                <div className="mb-3 flex flex-col gap-2 lg:flex-row">
                    <div className="flex gap-2 lg:w-72">
                        <Input
                            isClearable
                            placeholder={t('travel.searchDesc')}
                            startContent={<MagnifyingGlassIcon className="h-4 w-4 text-muted-foreground" />}
                            value={filters.search}
                            onValueChange={(value) => updateFilter('search', value || '')}
                            className="flex-1"
                        />
                        <Button
                            color="surface"
                            className="lg:hidden"
                            startContent={<FunnelIcon className="h-4 w-4" />}
                            onClick={() => setFiltersOpen((v) => !v)}
                        >
                            {t('travel.filters')}{activeFilterCount ? ` · ${activeFilterCount}` : ''}
                        </Button>
                    </div>
                    <div className={`${filtersOpen ? 'grid' : 'hidden'} grid-cols-1 gap-2 sm:grid-cols-2 lg:grid lg:flex-1 lg:grid-cols-4`}>
                        <Autocomplete
                            placeholder={t('travel.wallet')}
                            defaultFilter={viFilter}
                            selectedKey={filters.walletId === 'all' ? null : filters.walletId}
                            onSelectionChange={(key) => updateFilter('walletId', key || 'all')}
                        >
                            <AutocompleteItem key="all" textValue={t('travel.allWallets')}>{t('travel.allWallets')}</AutocompleteItem>
                            {wallets.map((wallet) => <AutocompleteItem key={wallet.id} textValue={wallet.name}>{wallet.name}</AutocompleteItem>)}
                        </Autocomplete>
                        <Autocomplete
                            placeholder={t('travel.category')}
                            defaultFilter={viFilter}
                            selectedKey={filters.categoryId === 'all' ? null : filters.categoryId}
                            onSelectionChange={(key) => updateFilter('categoryId', key || 'all')}
                        >
                            <AutocompleteItem key="all" textValue={t('travel.allCategories')}>{t('travel.allCategories')}</AutocompleteItem>
                            {flatCats.map((cat) => <AutocompleteItem key={cat.id} textValue={cat.name}>{cat.label}</AutocompleteItem>)}
                        </Autocomplete>
                        <Autocomplete
                            placeholder={t('travel.contact')}
                            defaultFilter={viFilter}
                            selectedKey={filters.contactId === 'all' ? null : filters.contactId}
                            onSelectionChange={(key) => updateFilter('contactId', key || 'all')}
                        >
                            <AutocompleteItem key="all" textValue={t('travel.allContacts')}>{t('travel.allContacts')}</AutocompleteItem>
                            {contacts.map((contact) => <AutocompleteItem key={contact.id} textValue={contact.name}>{contact.name}</AutocompleteItem>)}
                        </Autocomplete>
                        <Select
                            aria-label={t('travel.sort')}
                            selectedKeys={[filters.sortDate]}
                            onSelectionChange={(keys) => updateFilter('sortDate', Array.from(keys)[0])}
                        >
                            <SelectItem key={TRANSACTION_SORT_MODES.NEWEST}>{t('travel.newest')}</SelectItem>
                            <SelectItem key={TRANSACTION_SORT_MODES.OLDEST}>{t('travel.oldest')}</SelectItem>
                            <SelectItem key={TRANSACTION_SORT_MODES.UPDATED_NEWEST}>{t('travel.updatedNewest')}</SelectItem>
                            <SelectItem key={TRANSACTION_SORT_MODES.UPDATED_OLDEST}>{t('travel.updatedOldest')}</SelectItem>
                        </Select>
                    </div>
                </div>

                <Tile className="!p-0 overflow-hidden">
                    {isLoading ? (
                        <div className="space-y-2 p-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-12 rounded-xl" />)}</div>
                    ) : filteredTransactions.length === 0 ? (
                        <EmptyState icon={GlobeAmericasIcon} title={t('travel.noMatch')} description={t('travel.noMatchDesc')} />
                    ) : (
                        <ul className="divide-y divide-border">
                            {filteredTransactions.map((tx) => {
                                const color = tx.category?.color || 'var(--muted-foreground)';
                                return (
                                    <li
                                        key={tx.id}
                                        role="button"
                                        tabIndex={0}
                                        onClick={() => setTxModal({ intent: 'edit', data: tx })}
                                        onKeyDown={(e) => { if (e.key === 'Enter') setTxModal({ intent: 'edit', data: tx }); }}
                                        className="group flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none sm:gap-4 sm:px-5"
                                    >
                                        <div className="hidden w-24 shrink-0 sm:block">
                                            <p className="text-sm font-medium">{format(parseISO(tx.date), 'dd/MM/yyyy')}</p>
                                            <p className="text-xs text-muted-foreground">{format(parseISO(tx.date), 'EEEE', { locale: dateLocale })}</p>
                                        </div>
                                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-medium">{tx.description || tx.category?.name || t('travel.uncategorized')}</p>
                                            <p className="truncate text-xs text-muted-foreground">
                                                <span className="sm:hidden">{format(parseISO(tx.date), 'dd/MM')} · </span>
                                                {[tx.category?.name || t('travel.uncategorized'), tx.wallet?.name, tx.contact?.name].filter(Boolean).join(' · ')}
                                            </p>
                                        </div>
                                        <span className="shrink-0 text-sm font-semibold tabular-nums text-destructive">−{formatAmount(Number(tx.amount))}</span>
                                        {rowActions(tx)}
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </Tile>
            </Panel>

            {txModal && (
                <TransactionModal
                    open
                    onClose={() => setTxModal(null)}
                    transaction={txModal}
                    onDelete={(id) => { setTxModal(null); setConfirmTxDel(id); }}
                />
            )}
            <ConfirmModal
                open={!!confirmTxDel}
                title={t('travel.deleteTx')}
                description={t('travel.deleteTxDesc')}
                onConfirm={handleDeleteTx}
                onCancel={() => setConfirmTxDel(null)}
            />
        </div>
    );
}

// ─── Main Component ──────────────────────────────────────────────────────────
export function TravelTracker() {
    const { t, tf } = useTravelT();
    const formatAmount = useFormatAmount();
    const { data: trips = [], isLoading } = useTripsWithCost();
    const { create, update, remove } = useTripMutations();
    const toast = useToast();

    const { isOpen, onOpen, onOpenChange } = useDisclosure();
    const [selectedTrip, setSelectedTrip] = useState(null); // for detail view
    const [editingTrip, setEditingTrip] = useState(null);   // null = create mode
    const [confirmDel, setConfirmDel] = useState(null);
    const [form, setForm] = useState({ name: '', destination: '', startDate: '', endDate: '', emoji: '' });

    const isEditMode = !!editingTrip;
    const [viewMode, setViewMode] = useViewMode('trips');

    const openCreate = () => {
        setEditingTrip(null);
        setForm({ name: '', destination: '', startDate: '', endDate: '', emoji: '' });
        onOpen();
    };

    const openEdit = (trip) => {
        setEditingTrip(trip);
        setForm({
            name: trip.name,
            destination: trip.destination || '',
            startDate: trip.start_date,
            endDate: trip.end_date,
            emoji: trip.emoji || '',
        });
        onOpen();
    };

    const handleSave = async () => {
        if (!form.name || !form.startDate || !form.endDate) {
            toast(t('travel.fillAll'), 'error');
            return;
        }
        if (new Date(form.endDate) < new Date(form.startDate)) {
            toast(t('travel.endAfterStart'), 'error');
            return;
        }
        try {
            if (isEditMode) {
                const saved = await update.mutateAsync({ id: editingTrip.id, ...form });
                toast(saved?._emojiSkipped ? t('travel.emojiSkipped') : t('travel.tripUpdated'), saved?._emojiSkipped ? 'info' : 'success');
            } else {
                const saved = await create.mutateAsync(form);
                toast(saved?._emojiSkipped ? t('travel.emojiSkipped') : t('travel.tripCreated'), saved?._emojiSkipped ? 'info' : 'success');
            }
            onOpenChange(false);
        } catch (error) {
            toast(getTravelErrorMessage(error, t('travel.genericError')), 'error');
        }
    };

    const handleDelete = async () => {
        try {
            await remove.mutateAsync(confirmDel);
            toast(t('travel.tripDeleted'), 'success');
            if (selectedTrip?.id === confirmDel) setSelectedTrip(null);
        } catch (error) {
            toast(getTravelErrorMessage(error, t('travel.deleteError')), 'error');
        }
        setConfirmDel(null);
    };

    const tripDuration = (trip) => {
        try {
            return Math.max(differenceInDays(parseISO(trip.end_date), parseISO(trip.start_date)) + 1, 1);
        } catch { return '—'; }
    };

    // Show detail view when a trip is selected
    if (selectedTrip) {
        return (
            <div>
                <TripDetailView
                    trip={selectedTrip}
                    onBack={() => setSelectedTrip(null)}
                    formatAmount={formatAmount}
                />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <PageHeader
                title={t('travel.title')}
                subtitle={t('travel.subtitle')}
                actions={
                    <>
                        <Button color="primary" startContent={<PlusIcon className="h-4 w-4" />} onClick={openCreate}>
                            {t('travel.addTrip')}
                        </Button>
                    </>
                }
            />

            {isLoading ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-40 rounded-[22px]" />)}</div>
            ) : trips.length === 0 ? (
                <Tile>
                    <EmptyState
                        icon={GlobeAmericasIcon}
                        title={t('travel.emptyTitle')}
                        description={t('travel.emptyDesc')}
                    />
                </Tile>
            ) : viewMode === 'list' ? (
                <Panel title={tf('travel.tripCount', { n: trips.length })} subtitle={t('travel.pickTrip')} actions={<ViewToggle value={viewMode} onChange={setViewMode} />}>
                    <Tile className="!p-0 overflow-hidden">
                        <ul className="divide-y divide-border">
                            {trips.map(trip => (
                                <li
                                    key={trip.id}
                                    role="button"
                                    tabIndex={0}
                                    onClick={() => setSelectedTrip(trip)}
                                    onKeyDown={(e) => { if (e.key === 'Enter') setSelectedTrip(trip); }}
                                    className="group flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none sm:gap-4 sm:px-5"
                                >
                                    <TripAvatar trip={trip} size="sm" />
                                    <div className="min-w-0 flex-1 sm:w-56 sm:flex-none">
                                        <p className="truncate font-medium">{trip.name}</p>
                                        <p className="truncate text-xs text-muted-foreground">{trip.destination || t('travel.noDestination')}</p>
                                    </div>
                                    <p className="hidden flex-1 text-sm text-muted-foreground md:block">
                                        {format(parseISO(trip.start_date), 'dd/MM/yyyy')} → {format(parseISO(trip.end_date), 'dd/MM/yyyy')} · {tf('travel.nDays', { n: tripDuration(trip) })}
                                    </p>
                                    <p className="shrink-0 text-right text-sm font-semibold tabular-nums">{formatAmount(trip.total_cost)}</p>
                                    <div className="flex shrink-0 gap-0.5 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100" onClick={e => e.stopPropagation()}>
                                        <Button isIconOnly size="sm" variant="light" aria-label={`${t('travel.edit')} ${trip.name}`} title={t('travel.edit')} onClick={() => openEdit(trip)}>
                                            <PencilIcon className="h-4 w-4 text-muted-foreground" />
                                        </Button>
                                        <Button isIconOnly size="sm" variant="light" color="danger" aria-label={`${t('travel.delete')} ${trip.name}`} title={t('travel.delete')} onClick={() => setConfirmDel(trip.id)}>
                                            <TrashIcon className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </Tile>
                </Panel>
            ) : (
                <Panel title={tf('travel.tripCount', { n: trips.length })} subtitle={t('travel.pickTrip')} actions={<ViewToggle value={viewMode} onChange={setViewMode} />}>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {trips.map(trip => (
                            <div
                                key={trip.id}
                                role="button"
                                tabIndex={0}
                                onClick={() => setSelectedTrip(trip)}
                                onKeyDown={(e) => { if (e.key === 'Enter') setSelectedTrip(trip); }}
                                className="group flex cursor-pointer flex-col gap-5 rounded-[22px] bg-card p-4 text-left transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-5"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex min-w-0 items-center gap-2.5">
                                        <TripAvatar trip={trip} />
                                        <div className="min-w-0">
                                            <h3 className="truncate font-medium leading-tight">{trip.name}</h3>
                                            <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                                                <MapPinIcon className="h-3 w-3" />{trip.destination || t('travel.noDestination')}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex shrink-0 gap-0.5 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100" onClick={e => e.stopPropagation()}>
                                        <Button isIconOnly size="sm" variant="light" aria-label={`${t('travel.edit')} ${trip.name}`} title={t('travel.edit')} onClick={() => openEdit(trip)}>
                                            <PencilIcon className="h-4 w-4 text-muted-foreground" />
                                        </Button>
                                        <Button isIconOnly size="sm" variant="light" color="danger" aria-label={`${t('travel.delete')} ${trip.name}`} title={t('travel.delete')} onClick={() => setConfirmDel(trip.id)}>
                                            <TrashIcon className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </div>
                                <div className="mt-auto">
                                    <p className="truncate text-2xl font-semibold tabular-nums tracking-tight">{formatAmount(trip.total_cost)}</p>
                                    <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                                        <CalendarIcon className="h-3 w-3" />
                                        {format(parseISO(trip.start_date), 'dd/MM/yyyy')} → {format(parseISO(trip.end_date), 'dd/MM/yyyy')} · {tf('travel.nDays', { n: tripDuration(trip) })}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </Panel>
            )}

            {/* Create / Edit Modal */}
            <HeroModal isOpen={isOpen} onOpenChange={onOpenChange} backdrop="blur" size="md">
                <ModalContent>
                    <ModalHeader className="font-semibold text-2xl px-6 pt-6">
                        {isEditMode ? t('travel.editTrip') : t('travel.newTrip')}
                    </ModalHeader>
                    <ModalBody className="px-6 py-4 space-y-4">
                        <Input
                            label={t('travel.name')}
                            placeholder={t('travel.namePh')}
                            variant="flat"
                            value={form.name}
                            onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                            isRequired
                        />
                        <Input
                            label={t('travel.destination')}
                            placeholder={t('travel.destinationPh')}
                            variant="flat"
                            value={form.destination}
                            onChange={e => setForm(p => ({ ...p, destination: e.target.value }))}
                        />
                        <div>
                            <div className="mb-2 flex items-center gap-3">
                                <TripAvatar trip={{ emoji: form.emoji }} />
                                <div>
                                    <p className="text-sm font-medium">{t('travel.icon')}</p>
                                    <p className="text-xs text-muted-foreground">{t('travel.iconHint')}</p>
                                </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={t('travel.icon')}>
                                {TRIP_EMOJIS.map((emoji) => (
                                    <button
                                        key={emoji}
                                        type="button"
                                        role="radio"
                                        aria-checked={form.emoji === emoji}
                                        onClick={() => setForm(p => ({ ...p, emoji }))}
                                        className={`flex h-10 w-10 items-center justify-center rounded-full text-xl transition-colors ${form.emoji === emoji ? 'bg-primary-3 ring-2 ring-primary' : 'bg-muted hover:bg-accent'}`}
                                    >
                                        {emoji}
                                    </button>
                                ))}
                                <input
                                    aria-label={t('travel.customEmoji')}
                                    placeholder="🙂"
                                    value={TRIP_EMOJIS.includes(form.emoji) ? '' : form.emoji}
                                    onChange={(e) => setForm(p => ({ ...p, emoji: lastGrapheme(e.target.value) }))}
                                    className="h-10 w-16 rounded-full border border-input bg-field text-center text-xl outline-none focus:ring-2 focus:ring-ring/25"
                                />
                                {form.emoji && (
                                    <button type="button" onClick={() => setForm(p => ({ ...p, emoji: '' }))} className="h-10 rounded-full px-3 text-xs text-muted-foreground transition-colors hover:text-foreground">
                                        {t('travel.clearIcon')}
                                    </button>
                                )}
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <CustomDatePicker
                                label={t('travel.startDate')}
                                value={form.startDate}
                                onChange={(val) => setForm(p => ({ ...p, startDate: val || '' }))}
                            />
                            <CustomDatePicker
                                label={t('travel.endDate')}
                                value={form.endDate}
                                onChange={(val) => setForm(p => ({ ...p, endDate: val || '' }))}
                            />
                        </div>
                        {form.startDate && form.endDate && (
                            <p className="text-center text-sm text-muted-foreground">
                                {tf('travel.nDays', { n: Math.max(differenceInDays(new Date(form.endDate), new Date(form.startDate)) + 1, 0) })}
                            </p>
                        )}
                    </ModalBody>
                    <ModalFooter className="px-6 pb-6 pt-2">
                        <Button variant="light" onClick={() => onOpenChange(false)}>{t('travel.cancel')}</Button>
                        <Button
                            color="primary"
                            onClick={handleSave}
                            className="font-bold"
                            isLoading={create.isPending || update.isPending}
                        >
                            {isEditMode ? t('travel.saveChanges') : t('travel.createTrip')}
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </HeroModal>

            {/* Confirm Delete */}
            <ConfirmModal
                open={!!confirmDel}
                title={t('travel.deleteTrip')}
                description={t('travel.deleteTripDesc')}
                onConfirm={handleDelete}
                onCancel={() => setConfirmDel(null)}
            />
        </div>
    );
}
