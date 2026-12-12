import { Progress } from "@/components/ui/compat";
import React, { useEffect, useState, useMemo } from 'react';
import { format, startOfMonth, getMonth, getYear } from 'date-fns';
import { 
    PlusIcon, 
    PencilIcon, 
    TrashIcon, 
    ArchiveBoxIcon, 
    EllipsisVerticalIcon 
} from '@heroicons/react/24/outline';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { Button } from "@/components/ui/compat";
import { Input as HeroInput } from "@/components/ui/compat";
import { Select as HeroSelect, SelectItem } from "@/components/ui/compat";
import { Skeleton } from "@/components/ui/compat";
import { useBudgets, useBudgetMutations } from '@/features/budgets/hooks';
import { useCategories } from '@/features/categories/hooks';
import { useSettingsStore } from '@/stores/settingsStore';
import { Modal, AmountInput, Field, EmptyState, ConfirmModal, DatePicker as CustomDatePicker, CountUp, PageHeader, Panel, RingProgress, Tile, ViewToggle, useViewMode } from '@/components/ui';
import { useToast } from '@/components/ui/useToast';
import { useDateFormat, useFormatAmount, useT } from '@/hooks/useTranslation';
import { TransactionModal } from '@/pages/Transactions';
import { toISODate } from '@/lib/date';

function getErrorMessage(err, fallback) {
    return err instanceof Error && err.message ? err.message : fallback;
}

function BudgetModal({ open, onClose, budget }) {
    const buildFormState = React.useCallback(() => budget ? { categoryId: budget.category_id || budget.categoryId, amount: Number(budget.amount), period: budget.period, isYearly: !!budget.is_yearly, startDate: format(new Date(budget.start_date || budget.startDate), 'yyyy-MM-dd') } : { categoryId: '', amount: '', period: 'monthly', isYearly: false, startDate: format(startOfMonth(new Date()), 'yyyy-MM-dd') }, [budget]);
    const [form, setForm] = useState(buildFormState);
    const { create, update } = useBudgetMutations();
    const { data: categoryTree = [] } = useCategories();
    const toast = useToast();
    const t = useT();
    const isEdit = !!budget;

    const flatCats = useMemo(() => {
        const flat = [];
        const traverse = (cats, level = 0) => {
            cats.forEach(c => {
                flat.push({ ...c, label: (level > 0 ? '　' : '') + c.name });
                if (c.children) traverse(c.children, level + 1);
            });
        };
        traverse(categoryTree);
        return flat;
    }, [categoryTree]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            if (isEdit) await update.mutateAsync({ id: budget.id, ...form });
            else await create.mutateAsync(form);
            toast(t(isEdit ? 'budgets.updated' : 'budgets.created'), 'success');
            onClose();
        } catch (err) { toast(getErrorMessage(err, t('budgets.saveError')), 'error'); }
    };

    const handleFormChange = (k, v) => setForm(f => ({ ...f, [k]: v }));

    useEffect(() => {
        setForm(buildFormState());
    }, [buildFormState]);

    return (
        <Modal open={open} onClose={onClose} title={isEdit ? t('budgets.editTitle') : t('budgets.addTitle')}>
            <form onSubmit={handleSubmit} className="pb-4 space-y-6">
                <HeroSelect 
                    label={t('budgets.category')}
                    placeholder={t('budgets.selectCategory')}
                    selectedKeys={form.categoryId ? [form.categoryId] : []}
                    onSelectionChange={keys => handleFormChange('categoryId', Array.from(keys)[0])}
                    variant="flat"
                    required
                >
                    {flatCats.map(cat => <SelectItem key={cat.id} textValue={cat.name}>{cat.label}</SelectItem>)}
                </HeroSelect>

                <div className="grid grid-cols-2 gap-4">
                    <Field label={t('budgets.limitAmount')}>
                        <AmountInput placeholder="0.00" value={form.amount} onChange={e => handleFormChange('amount', e.target.value)} required />
                    </Field>
                    <HeroSelect 
                        label={t('budgets.period')}
                        selectedKeys={[form.period]} 
                        onSelectionChange={keys => handleFormChange('period', Array.from(keys)[0])}
                        variant="flat"
                    >
                        {['monthly', 'weekly', 'biweekly'].map((p) => (
                            <SelectItem key={p} textValue={t(`budgets.periods.${p}`)}>{t(`budgets.periods.${p}`)}</SelectItem>
                        ))}
                    </HeroSelect>
                </div>

                <Field label={t('budgets.startDate')}>
                    <CustomDatePicker value={form.startDate} onChange={(val) => handleFormChange('startDate', val)} />
                </Field>

                <button
                    type="button"
                    role="switch"
                    aria-checked={form.isYearly}
                    onClick={() => handleFormChange('isYearly', !form.isYearly)}
                    className="flex min-h-11 w-full items-center gap-3 rounded-xl bg-muted px-3.5 py-2.5 text-left text-sm"
                >
                    <span className="min-w-0 flex-1">
                        <span className="block font-medium">{t('budgets.yearlyLabel')}</span>
                        <span className="block text-xs text-muted-foreground">{t('budgets.yearlyHint')}</span>
                    </span>
                    <span aria-hidden="true" className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${form.isYearly ? 'bg-primary' : 'bg-border'}`}>
                        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-background shadow transition-transform ${form.isYearly ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
                    </span>
                </button>

                <div className="flex gap-2 justify-end pt-4 border-t border-border">
                    <Button variant="light" onClick={onClose}>{t('common.cancel')}</Button>
                    <Button color="primary" type="submit" isLoading={create.isPending || update.isPending}>{isEdit ? t('common.saveChanges') : t('budgets.createBudget')}</Button>
                </div>
            </form>
        </Modal>
    );
}

export function Budgets() {
    const today = new Date();
    const [month, setMonthIdx] = useState(getMonth(today));
    const [year, setYearIdx] = useState(getYear(today));

    const [modal, setModal] = useState(null);
    const [viewMode, setViewMode] = useViewMode('budgets');
    const [confirmDel, setConfirmDel] = useState(null);
    const [transactionModal, setTransactionModal] = useState(null);
    const toast = useToast();
    const t = useT();
    const fmtDate = useDateFormat();
    const { budgetOrder, setBudgetOrder } = useSettingsStore();

    const { data: budgets = [], isLoading } = useBudgets({ month: month + 1, year });
    const { remove } = useBudgetMutations();
    const fmt = useFormatAmount();

    const sortedBudgets = useMemo(() => {
        if (!budgets || budgets.length === 0) return [];
        const sorted = [...budgets];
        sorted.sort((a, b) => {
            const idxA = budgetOrder.indexOf(a.id);
            const idxB = budgetOrder.indexOf(b.id);
            if (idxA === -1 && idxB === -1) return 0;
            if (idxA === -1) return 1;
            if (idxB === -1) return -1;
            return idxA - idxB;
        });
        return sorted;
    }, [budgets, budgetOrder]);

    const budgetSummary = useMemo(() => {
        // Yearly budgets count as amount vs year-to-date spend / 12 in the month total.
        const totalBudget = sortedBudgets.reduce((sum, budget) => sum + Number(budget.totalLimit || 0), 0);
        const totalSpent = sortedBudgets.reduce((sum, budget) => sum + Number(budget.totalSpent || 0), 0);
        // Negative means the month is over budget; show it instead of clamping to 0.
        const totalRemaining = totalBudget - totalSpent;
        const totalPct = totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : 0;

        return {
            totalBudget,
            totalSpent,
            totalRemaining,
            totalPct,
        };
    }, [sortedBudgets]);

    const handleDragEnd = (result) => {
        if (!result.destination) return;
        const items = Array.from(sortedBudgets);
        const [reorderedItem] = items.splice(result.source.index, 1);
        items.splice(result.destination.index, 0, reorderedItem);
        setBudgetOrder(items.map(b => b.id));
    };

    const handleDelete = async () => {
        try { await remove.mutateAsync(confirmDel); toast(t('budgets.deleted'), 'success'); } catch (err) { toast(getErrorMessage(err, t('budgets.deleteError')), 'error'); }
        setConfirmDel(null);
    };

    const openBudgetExpense = (budget) => {
        setTransactionModal({
            amount: '',
            type: 'expense',
            walletId: '',
            categoryId: budget.category_id || budget.categoryId || '',
            contactId: '',
            tripId: '',
            description: '',
            date: toISODate(new Date()),
            isRecurring: false,
            isDebt: false,
            toWalletId: '',
        });
    };

    const statusOf = (b) => {
        const pct = Math.round(Number(b.percentage || 0));
        const tone = pct >= 100 ? 'danger' : pct >= 80 ? 'warning' : 'success';
        const text = pct >= 100 ? 'text-destructive' : pct >= 80 ? 'text-warning' : 'text-foreground';
        return { pct, tone, text, left: Number(b.limit) - Number(b.spent) };
    };
    const overTone = budgetSummary.totalPct >= 100 ? 'danger' : budgetSummary.totalPct >= 80 ? 'warning' : 'success';

    const actions = (b) => (
        <div className="flex shrink-0 gap-0.5 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
            <Button isIconOnly size="sm" variant="light" color="primary" aria-label={t('budgets.addExpenseTo', { name: b.category?.name })} title={t('budgets.addExpense')} onClick={() => openBudgetExpense(b)}>
                <PlusIcon className="h-4 w-4" />
            </Button>
            <Button isIconOnly size="sm" variant="light" aria-label={t('budgets.editNamed', { name: b.category?.name })} title={t('common.edit')} onClick={() => setModal(b)}>
                <PencilIcon className="h-4 w-4 text-muted-foreground" />
            </Button>
            <Button isIconOnly size="sm" variant="light" color="danger" aria-label={t('budgets.deleteNamed', { name: b.category?.name })} title={t('common.delete')} onClick={() => setConfirmDel(b.id)}>
                <TrashIcon className="h-4 w-4" />
            </Button>
        </div>
    );

    return (
        <div className="space-y-6">
            <PageHeader
                title={t('budgets.title')}
                subtitle={t('budgets.subtitleLong')}
                actions={
                    <>
                        <HeroSelect
                            aria-label={t('dashboard.selectMonth')}
                            className="w-36"
                            triggerClassName="rounded-full border-transparent"
                            selectedKeys={[String(month)]}
                            onSelectionChange={keys => setMonthIdx(Number(Array.from(keys)[0]))}
                        >
                            {Array.from({ length: 12 }).map((_, i) => (
                                <SelectItem key={String(i)} textValue={fmtDate(new Date(2000, i, 1), 'LLLL')}>{fmtDate(new Date(2000, i, 1), 'LLLL')}</SelectItem>
                            ))}
                        </HeroSelect>
                        <HeroSelect
                            aria-label={t('dashboard.selectYear')}
                            className="w-24"
                            triggerClassName="rounded-full border-transparent"
                            selectedKeys={[String(year)]}
                            onSelectionChange={keys => setYearIdx(Number(Array.from(keys)[0]))}
                        >
                            {Array.from({ length: 5 }).map((_, i) => {
                                const y = new Date().getFullYear() - 2 + i;
                                return <SelectItem key={String(y)} textValue={String(y)}>{y}</SelectItem>;
                            })}
                        </HeroSelect>
                        <Button color="primary" startContent={<PlusIcon className="h-4 w-4" />} onClick={() => setModal('new')}>
                            {t('budgets.newBudget')}
                        </Button>
                    </>
                }
            />

            {!isLoading && sortedBudgets.length > 0 && (
                <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <Tile inverse className="col-span-2 flex flex-col gap-4">
                        <div className="flex items-center justify-between gap-3">
                            <span className="text-sm font-medium">{t('budgets.spentThisMonth')}</span>
                            <span className="text-xs text-inverse-foreground/60">{t('budgets.pctOfAll', { pct: budgetSummary.totalPct })}</span>
                        </div>
                        <p className="truncate text-3xl font-semibold tabular-nums tracking-tight">
                            <CountUp value={budgetSummary.totalSpent} format={fmt} />
                            <span className="text-base font-normal text-inverse-foreground/60"> / {fmt(budgetSummary.totalBudget)}</span>
                        </p>
                        <Progress value={Math.min(budgetSummary.totalPct, 100)} color={overTone} size="md" className="bg-white/15" aria-label={t('budgets.allUsed')} />
                    </Tile>
                    <div className="rounded-[22px] bg-panel p-4 sm:p-5">
                        <p className="text-sm font-medium">{t('budgets.totalBudget')}</p>
                        <p className="mt-6 text-xs text-muted-foreground">{t('budgets.categoryCount', { n: sortedBudgets.length })}</p>
                        <p className="mt-0.5 truncate text-xl font-semibold tabular-nums tracking-tight sm:text-2xl">{fmt(budgetSummary.totalBudget)}</p>
                    </div>
                    <div className="rounded-[22px] bg-panel p-4 sm:p-5">
                        <p className="text-sm font-medium">{t(budgetSummary.totalRemaining < 0 ? 'budgets.overBudget' : 'budgets.leftToSpend')}</p>
                        <p className="mt-6 text-xs text-muted-foreground">{t(budgetSummary.totalRemaining < 0 ? 'budgets.aboveLimits' : 'budgets.beforeLimits')}</p>
                        <p className={`mt-0.5 truncate text-xl font-semibold tabular-nums tracking-tight sm:text-2xl ${budgetSummary.totalRemaining < 0 ? 'text-destructive' : ''}`}>
                            {fmt(Math.abs(budgetSummary.totalRemaining))}
                        </p>
                    </div>
                </div>
            )}

            {isLoading ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {Array(6).fill(0).map((_, i) => <Skeleton key={i} className="h-40 rounded-[22px]" />)}
                </div>
            ) : sortedBudgets.length === 0 ? (
                <Tile>
                    <EmptyState icon={ArchiveBoxIcon} title={t('budgets.emptyMonth')} description={t('budgets.emptyMonthDesc')} action={<Button color="primary" onClick={() => setModal('new')} startContent={<PlusIcon className="h-4 w-4" />}>{t('budgets.createBudget')}</Button>} />
                </Tile>
            ) : viewMode === 'grid' ? (
                <Panel title={t('budgets.categoryBudgets')} subtitle={t('budgets.dragHint')} actions={<ViewToggle value={viewMode} onChange={setViewMode} />}>
                    <DragDropContext onDragEnd={handleDragEnd}>
                        <Droppable droppableId="budgets" direction="horizontal" isDropDisabled={false}>
                            {(provided) => (
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" {...provided.droppableProps} ref={provided.innerRef}>
                                    {sortedBudgets.map((b, index) => {
                                        const st = statusOf(b);
                                        return (
                                            <Draggable key={b.id} draggableId={b.id} index={index}>
                                                {(provided, snapshot) => (
                                                    <div ref={provided.innerRef} {...provided.draggableProps} style={provided.draggableProps.style} className={snapshot.isDragging ? 'z-50' : ''}>
                                                        <Tile className={`group flex flex-col gap-5 ${snapshot.isDragging ? 'shadow-2xl ring-2 ring-primary/30' : ''}`}>
                                                            <div className="flex items-start justify-between gap-2">
                                                                <div className="flex min-w-0 items-center gap-2.5">
                                                                    <span {...provided.dragHandleProps} aria-label={t('budgets.dragToReorder')} className="flex h-9 w-9 shrink-0 cursor-grab items-center justify-center rounded-full bg-primary-3 text-primary">
                                                                        <EllipsisVerticalIcon className="h-4 w-4" />
                                                                    </span>
                                                                    <div className="min-w-0">
                                                                        <h3 className="truncate font-medium leading-tight">{b.category?.name}</h3>
                                                                        <p className="text-xs text-muted-foreground">{t(`budgets.periods.${b.period}`)}{b.is_yearly ? ` · ${t('budgets.yearlyShort')}` : ''}</p>
                                                                    </div>
                                                                </div>
                                                                {actions(b)}
                                                            </div>
                                                            <div className="flex items-center gap-4">
                                                                <RingProgress size={72} stroke={8} value={st.pct} tone={st.tone} label={t('budgets.usedNamed', { name: b.category?.name })}>
                                                                    <span className={`text-sm font-semibold tabular-nums ${st.text}`}>{st.pct}%</span>
                                                                </RingProgress>
                                                                <div className="min-w-0">
                                                                    <p className={`truncate text-2xl font-semibold tabular-nums tracking-tight ${st.text}`}>{fmt(b.spent)}</p>
                                                                    <p className="text-xs text-muted-foreground">{t('budgets.ofAmount', { amount: fmt(Number(b.limit)) })}</p>
                                                                    <p className={`mt-1 text-xs font-medium ${st.left < 0 ? 'text-destructive' : 'text-success'}`}>
                                                                        {st.left < 0 ? t('budgets.overAmount', { amount: fmt(Math.abs(st.left)) }) : t('dashboard.amountLeft', { amount: fmt(st.left) })}
                                                                    </p>
                                                                </div>
                                                            </div>
                                                        </Tile>
                                                    </div>
                                                )}
                                            </Draggable>
                                        );
                                    })}
                                    {provided.placeholder}
                                </div>
                            )}
                        </Droppable>
                    </DragDropContext>
                </Panel>
            ) : (
                <Panel title={t('budgets.categoryBudgets')} actions={<ViewToggle value={viewMode} onChange={setViewMode} />}>
                    <Tile className="!p-0 overflow-hidden">
                        <ul className="divide-y divide-border">
                            {sortedBudgets.map(b => {
                                const st = statusOf(b);
                                return (
                                    <li key={b.id} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40 sm:gap-4 sm:px-5">
                                        <div className="min-w-0 flex-1 sm:w-48 sm:flex-none">
                                            <p className="truncate font-medium">{b.category?.name}</p>
                                            <p className="text-xs text-muted-foreground">{t(`budgets.periods.${b.period}`)}{b.is_yearly ? ` · ${t('budgets.yearlyShort')}` : ''}</p>
                                        </div>
                                        <div className="hidden min-w-0 flex-1 items-center gap-3 sm:flex">
                                            <Progress value={Math.min(st.pct, 100)} color={st.tone} size="sm" className="flex-1" aria-label={t('budgets.usedNamed', { name: b.category?.name })} />
                                            <span className={`w-10 text-right text-xs tabular-nums ${st.text}`}>{st.pct}%</span>
                                        </div>
                                        <div className="shrink-0 text-right">
                                            <p className={`text-sm font-semibold tabular-nums ${st.text}`}>{fmt(b.spent)}</p>
                                            <p className="text-xs tabular-nums text-muted-foreground">{t('budgets.ofAmount', { amount: fmt(Number(b.limit)) })}</p>
                                        </div>
                                        {actions(b)}
                                    </li>
                                );
                            })}
                        </ul>
                    </Tile>
                </Panel>
            )}

            {modal === 'new' && <BudgetModal open onClose={() => setModal(null)} />}
            {modal && modal !== 'new' && <BudgetModal open onClose={() => setModal(null)} budget={modal} />}
            {transactionModal && <TransactionModal open onClose={() => setTransactionModal(null)} transaction={transactionModal} />}
            <ConfirmModal open={!!confirmDel} title={t('budgets.deleteTitle')} description={t('budgets.deleteDesc')} onConfirm={handleDelete} onCancel={() => setConfirmDel(null)} />
        </div>
    );
}
