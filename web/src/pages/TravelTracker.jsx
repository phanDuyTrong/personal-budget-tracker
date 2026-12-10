import { useDisclosure } from "@/components/ui/compat";
import React, { useState, useMemo } from 'react';
import { useTripsWithCost, useTripTransactions, useTripMutations } from '@/features/trips/hooks';
import { useFormatAmount } from '@/hooks/useTranslation';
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
    const [activeIndex, setActiveIndex] = useState(0);
    const gid = 'donut' + React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
    const activeItem = data[activeIndex] || data[0];

    if (data.length === 0) {
        return <EmptyState icon={GlobeAmericasIcon} title="Chưa có chi tiêu" description="Thêm giao dịch và gắn với chuyến đi này." />;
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
                        {activeItem?.name || 'Tổng'}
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

    const categorySummary = useMemo(() => {
        const groups = {};
        expenseTransactions.forEach((tx) => {
            const category = categoryMap.get(tx.category_id);
            const name = category?.level2Name || tx.category?.name || 'Khác';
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
    }, [categoryMap, expenseTransactions, kpis.total]);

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
            toast('Đã xóa giao dịch.', 'success');
        } catch (error) {
            toast(getTravelErrorMessage(error, 'Lỗi khi xóa giao dịch.'), 'error');
        }
        setConfirmTxDel(null);
    };

    const activeFilterCount = ['categoryId', 'walletId', 'contactId'].filter((k) => filters[k] !== 'all').length + (filters.search ? 1 : 0);
    const share = (v) => (kpis.total ? Math.min((v / kpis.total) * 100, 100) : 0);
    const rowActions = (tx) => (
        <div className="hidden shrink-0 items-center gap-0.5 transition-opacity md:flex md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100" onClick={(e) => e.stopPropagation()}>
            <Button isIconOnly size="sm" variant="light" aria-label="Nhân bản" title="Nhân bản" onClick={() => setTxModal({ intent: 'duplicate', data: { ...tx, trip_id: trip.id } })}>
                <DocumentDuplicateIcon className="h-4 w-4 text-muted-foreground" />
            </Button>
            <Button isIconOnly size="sm" variant="light" color="danger" aria-label="Xóa" title="Xóa" onClick={() => setConfirmTxDel(tx.id)}>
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
                Tất cả chuyến đi
            </button>

            <PageHeader
                title={trip.name}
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
                        Thêm chi tiêu
                    </Button>
                }
            />

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Tile inverse className="col-span-2 flex flex-col gap-6">
                    <div className="flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10"><BanknotesIcon className="h-4 w-4" /></span>
                        <span className="text-sm font-medium">Tổng chi phí</span>
                    </div>
                    <div>
                        <p className="text-xs text-inverse-foreground/60">{expenseTransactions.length} khoản chi</p>
                        <p className="mt-0.5 truncate text-3xl font-semibold tabular-nums tracking-tight">{formatAmount(kpis.total)}</p>
                    </div>
                </Tile>
                <div className="rounded-[22px] bg-panel p-4 sm:p-5">
                    <div className="flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-3 text-primary"><CalculatorIcon className="h-4 w-4" /></span>
                        <span className="text-sm font-medium">Trung bình/ngày</span>
                    </div>
                    <p className="mt-5 truncate text-xl font-semibold tabular-nums tracking-tight sm:text-2xl">{formatAmount(kpis.avg)}</p>
                </div>
                <div className="rounded-[22px] bg-panel p-4 sm:p-5">
                    <div className="flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-3 text-primary"><CalendarIcon className="h-4 w-4" /></span>
                        <span className="text-sm font-medium">Thời gian</span>
                    </div>
                    <p className="mt-5 text-xl font-semibold tabular-nums tracking-tight sm:text-2xl">{kpis.days} ngày</p>
                </div>
            </div>

            <Panel title="Chi theo danh mục" subtitle="Chọn một nhóm để xem số tiền">
                {categorySummary.length === 0 ? (
                    <Tile>
                        <EmptyState icon={GlobeAmericasIcon} title="Chưa có chi tiêu" description="Thêm giao dịch và gắn với chuyến đi này." />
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
                                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                                            <div className="h-full rounded-full" style={{ width: `${share(item.value)}%`, backgroundColor: item.color }} />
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
                title="Danh sách chi tiêu"
                subtitle={`${filteredTransactions.length} giao dịch · ${formatAmount(kpis.filteredTotal)}`}
            >
                <div className="mb-3 flex flex-col gap-2 lg:flex-row">
                    <div className="flex gap-2 lg:w-72">
                        <Input
                            isClearable
                            placeholder="Tìm mô tả..."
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
                            Lọc{activeFilterCount ? ` · ${activeFilterCount}` : ''}
                        </Button>
                    </div>
                    <div className={`${filtersOpen ? 'grid' : 'hidden'} grid-cols-1 gap-2 sm:grid-cols-2 lg:grid lg:flex-1 lg:grid-cols-4`}>
                        <Autocomplete
                            placeholder="Tài khoản"
                            defaultFilter={viFilter}
                            selectedKey={filters.walletId === 'all' ? null : filters.walletId}
                            onSelectionChange={(key) => updateFilter('walletId', key || 'all')}
                        >
                            <AutocompleteItem key="all" textValue="Tất cả tài khoản">Tất cả tài khoản</AutocompleteItem>
                            {wallets.map((wallet) => <AutocompleteItem key={wallet.id} textValue={wallet.name}>{wallet.name}</AutocompleteItem>)}
                        </Autocomplete>
                        <Autocomplete
                            placeholder="Danh mục"
                            defaultFilter={viFilter}
                            selectedKey={filters.categoryId === 'all' ? null : filters.categoryId}
                            onSelectionChange={(key) => updateFilter('categoryId', key || 'all')}
                        >
                            <AutocompleteItem key="all" textValue="Tất cả danh mục">Tất cả danh mục</AutocompleteItem>
                            {flatCats.map((cat) => <AutocompleteItem key={cat.id} textValue={cat.name}>{cat.label}</AutocompleteItem>)}
                        </Autocomplete>
                        <Autocomplete
                            placeholder="Người liên quan"
                            defaultFilter={viFilter}
                            selectedKey={filters.contactId === 'all' ? null : filters.contactId}
                            onSelectionChange={(key) => updateFilter('contactId', key || 'all')}
                        >
                            <AutocompleteItem key="all" textValue="Tất cả người liên quan">Tất cả người liên quan</AutocompleteItem>
                            {contacts.map((contact) => <AutocompleteItem key={contact.id} textValue={contact.name}>{contact.name}</AutocompleteItem>)}
                        </Autocomplete>
                        <Select
                            aria-label="Sắp xếp"
                            selectedKeys={[filters.sortDate]}
                            onSelectionChange={(keys) => updateFilter('sortDate', Array.from(keys)[0])}
                        >
                            <SelectItem key={TRANSACTION_SORT_MODES.NEWEST}>Mới nhất</SelectItem>
                            <SelectItem key={TRANSACTION_SORT_MODES.OLDEST}>Cũ nhất</SelectItem>
                            <SelectItem key={TRANSACTION_SORT_MODES.UPDATED_NEWEST}>Cập nhật gần nhất</SelectItem>
                            <SelectItem key={TRANSACTION_SORT_MODES.UPDATED_OLDEST}>Cập nhật xa nhất</SelectItem>
                        </Select>
                    </div>
                </div>

                <Tile className="!p-0 overflow-hidden">
                    {isLoading ? (
                        <div className="space-y-2 p-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-12 rounded-xl" />)}</div>
                    ) : filteredTransactions.length === 0 ? (
                        <EmptyState icon={GlobeAmericasIcon} title="Không có chi tiêu" description="Thử đổi bộ lọc hoặc thêm giao dịch cho chuyến đi này." />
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
                                            <p className="text-xs text-muted-foreground">{format(parseISO(tx.date), 'EEEE')}</p>
                                        </div>
                                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-medium">{tx.description || tx.category?.name || 'Không phân loại'}</p>
                                            <p className="truncate text-xs text-muted-foreground">
                                                <span className="sm:hidden">{format(parseISO(tx.date), 'dd/MM')} · </span>
                                                {[tx.category?.name || 'Không phân loại', tx.wallet?.name, tx.contact?.name].filter(Boolean).join(' · ')}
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
                title="Xóa giao dịch"
                description="Giao dịch này sẽ bị xóa vĩnh viễn."
                onConfirm={handleDeleteTx}
                onCancel={() => setConfirmTxDel(null)}
            />
        </div>
    );
}

// ─── Main Component ──────────────────────────────────────────────────────────
export function TravelTracker() {
    const formatAmount = useFormatAmount();
    const { data: trips = [], isLoading } = useTripsWithCost();
    const { create, update, remove } = useTripMutations();
    const toast = useToast();

    const { isOpen, onOpen, onOpenChange } = useDisclosure();
    const [selectedTrip, setSelectedTrip] = useState(null); // for detail view
    const [editingTrip, setEditingTrip] = useState(null);   // null = create mode
    const [confirmDel, setConfirmDel] = useState(null);
    const [form, setForm] = useState({ name: '', destination: '', startDate: '', endDate: '' });

    const isEditMode = !!editingTrip;
    const [viewMode, setViewMode] = useViewMode('trips');

    const openCreate = () => {
        setEditingTrip(null);
        setForm({ name: '', destination: '', startDate: '', endDate: '' });
        onOpen();
    };

    const openEdit = (trip) => {
        setEditingTrip(trip);
        setForm({
            name: trip.name,
            destination: trip.destination || '',
            startDate: trip.start_date,
            endDate: trip.end_date,
        });
        onOpen();
    };

    const handleSave = async () => {
        if (!form.name || !form.startDate || !form.endDate) {
            toast('Vui lòng điền đầy đủ thông tin.', 'error');
            return;
        }
        if (new Date(form.endDate) < new Date(form.startDate)) {
            toast('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.', 'error');
            return;
        }
        try {
            if (isEditMode) {
                await update.mutateAsync({ id: editingTrip.id, ...form });
                toast('Cập nhật chuyến đi thành công!', 'success');
            } else {
                await create.mutateAsync(form);
                toast('Tạo chuyến đi thành công!', 'success');
            }
            onOpenChange(false);
        } catch (error) {
            toast(getTravelErrorMessage(error, 'Có lỗi xảy ra, thử lại sau.'), 'error');
        }
    };

    const handleDelete = async () => {
        try {
            await remove.mutateAsync(confirmDel);
            toast('Đã xóa chuyến đi.', 'success');
            if (selectedTrip?.id === confirmDel) setSelectedTrip(null);
        } catch (error) {
            toast(getTravelErrorMessage(error, 'Lỗi khi xóa.'), 'error');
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
                title="Theo dõi du lịch"
                subtitle="Quản lý và theo dõi chi tiêu các chuyến đi của bạn"
                actions={
                    <>
                        <Button color="primary" startContent={<PlusIcon className="h-4 w-4" />} onClick={openCreate}>
                            Thêm chuyến đi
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
                        title="Chưa có chuyến đi nào"
                        description='Nhấn "Thêm chuyến đi" để bắt đầu theo dõi chi tiêu du lịch.'
                    />
                </Tile>
            ) : viewMode === 'list' ? (
                <Panel title={`${trips.length} chuyến đi`} subtitle="Chọn một chuyến để xem chi tiết" actions={<ViewToggle value={viewMode} onChange={setViewMode} />}>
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
                                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-3 text-primary">
                                        <GlobeAmericasIcon className="h-4 w-4" />
                                    </span>
                                    <div className="min-w-0 flex-1 sm:w-56 sm:flex-none">
                                        <p className="truncate font-medium">{trip.name}</p>
                                        <p className="truncate text-xs text-muted-foreground">{trip.destination || 'Chưa có điểm đến'}</p>
                                    </div>
                                    <p className="hidden flex-1 text-sm text-muted-foreground md:block">
                                        {format(parseISO(trip.start_date), 'dd/MM/yyyy')} → {format(parseISO(trip.end_date), 'dd/MM/yyyy')} · {tripDuration(trip)} ngày
                                    </p>
                                    <p className="shrink-0 text-right text-sm font-semibold tabular-nums">{formatAmount(trip.total_cost)}</p>
                                    <div className="flex shrink-0 gap-0.5 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100" onClick={e => e.stopPropagation()}>
                                        <Button isIconOnly size="sm" variant="light" aria-label={`Sửa ${trip.name}`} title="Chỉnh sửa" onClick={() => openEdit(trip)}>
                                            <PencilIcon className="h-4 w-4 text-muted-foreground" />
                                        </Button>
                                        <Button isIconOnly size="sm" variant="light" color="danger" aria-label={`Xóa ${trip.name}`} title="Xóa" onClick={() => setConfirmDel(trip.id)}>
                                            <TrashIcon className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </Tile>
                </Panel>
            ) : (
                <Panel title={`${trips.length} chuyến đi`} subtitle="Chọn một chuyến để xem chi tiết" actions={<ViewToggle value={viewMode} onChange={setViewMode} />}>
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
                                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-3 text-primary">
                                            <GlobeAmericasIcon className="h-5 w-5" />
                                        </span>
                                        <div className="min-w-0">
                                            <h3 className="truncate font-medium leading-tight">{trip.name}</h3>
                                            <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                                                <MapPinIcon className="h-3 w-3" />{trip.destination || 'Chưa có điểm đến'}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex shrink-0 gap-0.5 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100" onClick={e => e.stopPropagation()}>
                                        <Button isIconOnly size="sm" variant="light" aria-label={`Sửa ${trip.name}`} title="Chỉnh sửa" onClick={() => openEdit(trip)}>
                                            <PencilIcon className="h-4 w-4 text-muted-foreground" />
                                        </Button>
                                        <Button isIconOnly size="sm" variant="light" color="danger" aria-label={`Xóa ${trip.name}`} title="Xóa" onClick={() => setConfirmDel(trip.id)}>
                                            <TrashIcon className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </div>
                                <div className="mt-auto">
                                    <p className="truncate text-2xl font-semibold tabular-nums tracking-tight">{formatAmount(trip.total_cost)}</p>
                                    <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                                        <CalendarIcon className="h-3 w-3" />
                                        {format(parseISO(trip.start_date), 'dd/MM/yyyy')} → {format(parseISO(trip.end_date), 'dd/MM/yyyy')} · {tripDuration(trip)} ngày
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
                        {isEditMode ? 'Chỉnh sửa chuyến đi' : 'Thêm chuyến đi mới'}
                    </ModalHeader>
                    <ModalBody className="px-6 py-4 space-y-4">
                        <Input
                            label="Tên chuyến đi"
                            placeholder="VD: Đi Đà Lạt tháng 6"
                            variant="flat"
                            value={form.name}
                            onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                            isRequired
                        />
                        <Input
                            label="Điểm đến"
                            placeholder="VD: Đà Lạt, Lâm Đồng"
                            variant="flat"
                            value={form.destination}
                            onChange={e => setForm(p => ({ ...p, destination: e.target.value }))}
                        />
                        <div className="grid grid-cols-2 gap-4">
                            <CustomDatePicker
                                label="Ngày bắt đầu"
                                value={form.startDate}
                                onChange={(val) => setForm(p => ({ ...p, startDate: val || '' }))}
                            />
                            <CustomDatePicker
                                label="Ngày kết thúc"
                                value={form.endDate}
                                onChange={(val) => setForm(p => ({ ...p, endDate: val || '' }))}
                            />
                        </div>
                        {form.startDate && form.endDate && (
                            <p className="text-center text-sm text-muted-foreground">
                                {Math.max(differenceInDays(new Date(form.endDate), new Date(form.startDate)) + 1, 0)} ngày
                            </p>
                        )}
                    </ModalBody>
                    <ModalFooter className="px-6 pb-6 pt-2">
                        <Button variant="light" onClick={() => onOpenChange(false)}>Hủy</Button>
                        <Button
                            color="primary"
                            onClick={handleSave}
                            className="font-bold"
                            isLoading={create.isPending || update.isPending}
                        >
                            {isEditMode ? 'Lưu thay đổi' : 'Tạo chuyến đi'}
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </HeroModal>

            {/* Confirm Delete */}
            <ConfirmModal
                open={!!confirmDel}
                title="Xóa chuyến đi"
                description="Chuyến đi sẽ bị xóa vĩnh viễn. Các giao dịch liên quan vẫn được giữ lại nhưng sẽ không còn gắn với chuyến đi này nữa."
                onConfirm={handleDelete}
                onCancel={() => setConfirmDel(null)}
            />
        </div>
    );
}
