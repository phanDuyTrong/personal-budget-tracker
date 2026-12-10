import { Progress } from "@/components/ui/compat";
import React, { useEffect, useState, useMemo } from 'react';
import { format, startOfMonth, getMonth, getYear } from 'date-fns';
import { 
    PlusIcon, 
    PencilIcon, 
    TrashIcon, 
    ArchiveBoxIcon, 
    Squares2X2Icon, 
    ListBulletIcon, 
    EllipsisVerticalIcon 
} from '@heroicons/react/24/outline';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { Button } from "@/components/ui/compat";
import { Input as HeroInput } from "@/components/ui/compat";
import { Select as HeroSelect, SelectItem } from "@/components/ui/compat";
import { Skeleton } from "@/components/ui/compat";
import { Tabs, Tab } from "@/components/ui/compat";
import { Chip } from "@/components/ui/compat";
import { useBudgets, useBudgetMutations } from '@/features/budgets/hooks';
import { useCategories } from '@/features/categories/hooks';
import { useSettingsStore } from '@/stores/settingsStore';
import { Modal, AmountInput, Field, EmptyState, ConfirmModal, DatePicker as CustomDatePicker, PageHeader, Panel, Tile } from '@/components/ui';
import { useToast } from '@/components/ui/useToast';
import { useFormatAmount } from '@/hooks/useTranslation';
import { TransactionModal } from '@/pages/Transactions';
import { toISODate } from '@/lib/date';

function getErrorMessage(err, fallback = 'Error saving budget') {
    return err instanceof Error && err.message ? err.message : fallback;
}

function BudgetModal({ open, onClose, budget }) {
    const buildFormState = React.useCallback(() => budget ? { categoryId: budget.category_id || budget.categoryId, amount: Number(budget.amount), period: budget.period, rollover: budget.rollover, startDate: format(new Date(budget.start_date || budget.startDate), 'yyyy-MM-dd') } : { categoryId: '', amount: '', period: 'monthly', rollover: false, startDate: format(startOfMonth(new Date()), 'yyyy-MM-dd') }, [budget]);
    const [form, setForm] = useState(buildFormState);
    const { create, update } = useBudgetMutations();
    const { data: categoryTree = [] } = useCategories();
    const toast = useToast();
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
            toast(`Budget ${isEdit ? 'updated' : 'created'}!`, 'success');
            onClose();
        } catch (err) { toast(getErrorMessage(err), 'error'); }
    };

    const handleFormChange = (k, v) => setForm(f => ({ ...f, [k]: v }));

    useEffect(() => {
        setForm(buildFormState());
    }, [buildFormState]);

    return (
        <Modal open={open} onClose={onClose} title={isEdit ? 'Edit Budget' : 'New Budget'}>
            <form onSubmit={handleSubmit} className="pb-4 space-y-6">
                <HeroSelect 
                    label="Category"
                    placeholder="Select category"
                    selectedKeys={form.categoryId ? [form.categoryId] : []}
                    onSelectionChange={keys => handleFormChange('categoryId', Array.from(keys)[0])}
                    variant="flat"
                    required
                >
                    {flatCats.map(cat => <SelectItem key={cat.id} textValue={cat.name}>{cat.label}</SelectItem>)}
                </HeroSelect>

                <div className="grid grid-cols-2 gap-4">
                    <Field label="Limit Amount">
                        <AmountInput placeholder="0.00" value={form.amount} onChange={e => handleFormChange('amount', e.target.value)} required />
                    </Field>
                    <HeroSelect 
                        label="Period"
                        selectedKeys={[form.period]} 
                        onSelectionChange={keys => handleFormChange('period', Array.from(keys)[0])}
                        variant="flat"
                    >
                        <SelectItem key="monthly" textValue="Monthly">Monthly</SelectItem>
                        <SelectItem key="weekly" textValue="Weekly">Weekly</SelectItem>
                        <SelectItem key="biweekly" textValue="Biweekly">Biweekly</SelectItem>
                    </HeroSelect>
                </div>

                <Field label="Start Date">
                    <CustomDatePicker value={form.startDate} onChange={(val) => handleFormChange('startDate', val)} />
                </Field>

                <label htmlFor="rollover" className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-muted px-3.5 text-sm">
                    <input type="checkbox" id="rollover" checked={form.rollover} onChange={e => handleFormChange('rollover', e.target.checked)} className="h-4 w-4 accent-[var(--primary)]" />
                    Roll unused budget into the next period
                </label>

                <div className="flex gap-2 justify-end pt-4 border-t border-border">
                    <Button variant="light" onClick={onClose}>Cancel</Button>
                    <Button color="primary" type="submit" isLoading={create.isPending || update.isPending}>{isEdit ? 'Save Changes' : 'Create Budget'}</Button>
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
    const [viewMode, setViewMode] = useState('grid');
    const [confirmDel, setConfirmDel] = useState(null);
    const [transactionModal, setTransactionModal] = useState(null);
    const toast = useToast();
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
        const totalBudget = sortedBudgets.reduce((sum, budget) => sum + Number(budget.amount || 0), 0);
        const totalSpent = sortedBudgets.reduce((sum, budget) => sum + Number(budget.spent || 0), 0);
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
        try { await remove.mutateAsync(confirmDel); toast('Budget deleted', 'success'); } catch (err) { toast(getErrorMessage(err, 'Error deleting budget'), 'error'); }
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
        const pct = Number(b.amount) > 0 ? Math.round((Number(b.spent) / Number(b.amount)) * 100) : 0;
        const tone = pct >= 100 ? 'danger' : pct >= 80 ? 'warning' : 'primary';
        const text = pct >= 100 ? 'text-destructive' : pct >= 80 ? 'text-warning' : 'text-foreground';
        return { pct, tone, text, left: Number(b.amount) - Number(b.spent) };
    };
    const overTone = budgetSummary.totalPct >= 100 ? 'danger' : budgetSummary.totalPct >= 80 ? 'warning' : 'primary';

    const actions = (b) => (
        <div className="flex shrink-0 gap-0.5 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
            <Button isIconOnly size="sm" variant="light" color="primary" aria-label={`Add expense to ${b.category?.name}`} title="Add expense" onClick={() => openBudgetExpense(b)}>
                <PlusIcon className="h-4 w-4" />
            </Button>
            <Button isIconOnly size="sm" variant="light" aria-label={`Edit ${b.category?.name} budget`} title="Edit" onClick={() => setModal(b)}>
                <PencilIcon className="h-4 w-4 text-muted-foreground" />
            </Button>
            <Button isIconOnly size="sm" variant="light" color="danger" aria-label={`Delete ${b.category?.name} budget`} title="Delete" onClick={() => setConfirmDel(b.id)}>
                <TrashIcon className="h-4 w-4" />
            </Button>
        </div>
    );

    return (
        <div className="space-y-6">
            <PageHeader
                title="Budgets"
                subtitle="Spending limits per category, month by month"
                actions={
                    <>
                        <HeroSelect
                            aria-label="Month"
                            className="w-36"
                            triggerClassName="rounded-full border-transparent"
                            selectedKeys={[String(month)]}
                            onSelectionChange={keys => setMonthIdx(Number(Array.from(keys)[0]))}
                        >
                            {Array.from({ length: 12 }).map((_, i) => (
                                <SelectItem key={String(i)} textValue={format(new Date(2000, i, 1), 'MMMM')}>{format(new Date(2000, i, 1), 'MMMM')}</SelectItem>
                            ))}
                        </HeroSelect>
                        <HeroSelect
                            aria-label="Year"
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
                        <Tabs selectedKey={viewMode} onSelectionChange={setViewMode} aria-label="View" className="bg-card">
                            <Tab key="grid" title={<Squares2X2Icon className="h-4 w-4" aria-label="Cards" />} />
                            <Tab key="table" title={<ListBulletIcon className="h-4 w-4" aria-label="Table" />} />
                        </Tabs>
                        <Button color="primary" startContent={<PlusIcon className="h-4 w-4" />} onClick={() => setModal('new')}>
                            New budget
                        </Button>
                    </>
                }
            />

            {!isLoading && sortedBudgets.length > 0 && (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <Tile inverse className="col-span-2 flex flex-col gap-4">
                        <div className="flex items-center justify-between gap-3">
                            <span className="text-sm font-medium">Spent this month</span>
                            <span className="text-xs text-inverse-foreground/60">{budgetSummary.totalPct}% of all budgets</span>
                        </div>
                        <p className="truncate text-3xl font-semibold tabular-nums tracking-tight">
                            {fmt(budgetSummary.totalSpent)}
                            <span className="text-base font-normal text-inverse-foreground/60"> / {fmt(budgetSummary.totalBudget)}</span>
                        </p>
                        <Progress value={Math.min(budgetSummary.totalPct, 100)} color={overTone} size="md" className="bg-white/10" aria-label="All budgets used" />
                    </Tile>
                    <div className="rounded-[22px] bg-panel p-4 sm:p-5">
                        <p className="text-sm font-medium">Total budget</p>
                        <p className="mt-6 text-xs text-muted-foreground">{sortedBudgets.length} categories</p>
                        <p className="mt-0.5 truncate text-xl font-semibold tabular-nums tracking-tight sm:text-2xl">{fmt(budgetSummary.totalBudget)}</p>
                    </div>
                    <div className="rounded-[22px] bg-panel p-4 sm:p-5">
                        <p className="text-sm font-medium">{budgetSummary.totalRemaining < 0 ? 'Over budget' : 'Left to spend'}</p>
                        <p className="mt-6 text-xs text-muted-foreground">{budgetSummary.totalRemaining < 0 ? 'Above your limits' : 'Before hitting limits'}</p>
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
                    <EmptyState icon={ArchiveBoxIcon} title="No budgets for this month" description="Set a spending limit for a category to see how the month is pacing." action={<Button color="primary" onClick={() => setModal('new')} startContent={<PlusIcon className="h-4 w-4" />}>Create budget</Button>} />
                </Tile>
            ) : viewMode === 'grid' ? (
                <Panel title="Category budgets" subtitle="Drag the handle to reorder">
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
                                                                    <span {...provided.dragHandleProps} aria-label="Drag to reorder" className="flex h-9 w-9 shrink-0 cursor-grab items-center justify-center rounded-full bg-primary-3 text-primary">
                                                                        <EllipsisVerticalIcon className="h-4 w-4" />
                                                                    </span>
                                                                    <div className="min-w-0">
                                                                        <h3 className="truncate font-medium leading-tight">{b.category?.name}</h3>
                                                                        <p className="text-xs capitalize text-muted-foreground">{b.period}{b.rollover ? ' · rollover' : ''}</p>
                                                                    </div>
                                                                </div>
                                                                {actions(b)}
                                                            </div>
                                                            <div>
                                                                <div className="flex items-end justify-between gap-3">
                                                                    <p className={`truncate text-2xl font-semibold tabular-nums tracking-tight ${st.text}`}>{fmt(b.spent)}</p>
                                                                    <span className={`text-sm font-medium tabular-nums ${st.text}`}>{st.pct}%</span>
                                                                </div>
                                                                <p className="mt-0.5 text-xs text-muted-foreground">of {fmt(Number(b.amount))}</p>
                                                                <Progress value={Math.min(st.pct, 100)} color={st.tone} size="sm" className="mt-3" aria-label={`${b.category?.name} used`} />
                                                                <p className={`mt-2 text-xs ${st.left < 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
                                                                    {st.left < 0 ? `${fmt(Math.abs(st.left))} over` : `${fmt(st.left)} left`}
                                                                </p>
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
                <Panel title="Category budgets">
                    <Tile className="!p-0 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full whitespace-nowrap text-left text-sm">
                                <thead className="border-b border-border">
                                    <tr className="text-xs text-muted-foreground">
                                        <th className="px-5 py-3 font-medium">Category</th>
                                        <th className="px-5 py-3 font-medium">Period</th>
                                        <th className="px-5 py-3 text-right font-medium">Limit</th>
                                        <th className="px-5 py-3 text-right font-medium">Spent</th>
                                        <th className="px-5 py-3 font-medium">Progress</th>
                                        <th className="px-5 py-3 text-right font-medium"><span className="sr-only">Actions</span></th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {sortedBudgets.map(b => {
                                        const st = statusOf(b);
                                        return (
                                            <tr key={b.id} className="group transition-colors hover:bg-muted/50">
                                                <td className="px-5 py-3.5 font-medium">{b.category?.name}{b.rollover && <Chip size="sm" color="primary" className="ml-2 h-5">Rollover</Chip>}</td>
                                                <td className="px-5 py-3.5 capitalize text-muted-foreground">{b.period}</td>
                                                <td className="px-5 py-3.5 text-right tabular-nums">{fmt(Number(b.amount))}</td>
                                                <td className={`px-5 py-3.5 text-right font-medium tabular-nums ${st.text}`}>{fmt(b.spent)}</td>
                                                <td className="px-5 py-3.5">
                                                    <div className="flex items-center gap-3">
                                                        <Progress value={Math.min(st.pct, 100)} color={st.tone} size="sm" className="w-28" aria-label={`${b.category?.name} used`} />
                                                        <span className={`w-10 text-xs tabular-nums ${st.text}`}>{st.pct}%</span>
                                                    </div>
                                                </td>
                                                <td className="px-5 py-3.5"><div className="flex justify-end">{actions(b)}</div></td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </Tile>
                </Panel>
            )}

            {modal === 'new' && <BudgetModal open onClose={() => setModal(null)} />}
            {modal && modal !== 'new' && <BudgetModal open onClose={() => setModal(null)} budget={modal} />}
            {transactionModal && <TransactionModal open onClose={() => setTransactionModal(null)} transaction={transactionModal} />}
            <ConfirmModal open={!!confirmDel} title="Delete Budget" description="This budget will be deleted. Transactions will not be affected." onConfirm={handleDelete} onCancel={() => setConfirmDel(null)} />
        </div>
    );
}
