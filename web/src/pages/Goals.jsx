import { Progress } from "@/components/ui/compat";
import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { 
    PlusIcon, 
    PencilIcon, 
    TrashIcon, 
    CheckBadgeIcon, 
    ExclamationTriangleIcon,
    ChevronDownIcon, 
    ChevronUpIcon,
    ArrowPathIcon,
    ArchiveBoxIcon as ArchiveIcon
} from '@heroicons/react/24/outline';
import { Button } from "@/components/ui/compat";
import { Input as HeroInput } from "@/components/ui/compat";
import { Select as HeroSelect, SelectItem } from "@/components/ui/compat";
import { Skeleton } from "@/components/ui/compat";
import { Chip } from "@/components/ui/compat";
import { Card } from "@/components/ui/compat";
import { useLocation, useNavigate } from 'react-router-dom';
import { useGoals, useGoalMutations } from '@/features/goals/hooks';
import { useWallets } from '@/features/wallets/hooks';
import { useTransactionMutations } from '@/features/transactions/hooks';
import { Modal, AmountInput, Field, EmptyState, ConfirmModal, CountUp, PageHeader, Panel, Tile, DatePicker as CustomDatePicker } from '@/components/ui';
import { useToast } from '@/components/ui/useToast';
import { useFormatAmount, useT } from '@/hooks/useTranslation';
import { parseMoneyInput } from '@/lib/money';
import { toISODate } from '@/lib/date';

function GoalModal({ open, onClose, goal, initialValues = null }) {
    const buildFormState = React.useCallback(() => {
        if (goal?.id) {
            return {
                name: goal.name,
                targetAmount: Number(goal.targetAmount),
                currentAmount: Number(goal.currentAmount),
                deadline: goal.deadline ? format(new Date(goal.deadline), 'yyyy-MM-dd') : '',
                walletId: goal.walletId || '',
            };
        }

        return {
            name: initialValues?.name || '',
            targetAmount: initialValues?.targetAmount || '',
            currentAmount: initialValues?.currentAmount || '',
            deadline: initialValues?.deadline || '',
            walletId: initialValues?.walletId || '',
        };
    }, [goal, initialValues]);
    const [form, setForm] = useState(buildFormState);
    const { create, update } = useGoalMutations();
    const { data: wallets = [] } = useWallets();
    const toast = useToast();
    const t = useT();
    const isEdit = !!goal?.id;

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            if (isEdit) await update.mutateAsync({ id: goal.id, ...form });
            else await create.mutateAsync(form);
            toast(t(isEdit ? 'goals.updated' : 'goals.created'), 'success');
            onClose();
        } catch (err) {
            toast(err instanceof Error ? err.message : t('goals.saveError'), 'error');
        }
    };

    const handleFormChange = (k, v) => setForm(f => ({ ...f, [k]: v }));

    useEffect(() => {
        setForm(buildFormState());
    }, [buildFormState]);

    return (
        <Modal open={open} onClose={onClose} title={isEdit ? t('goals.editTitle') : t('goals.addTitle')}>
            <form onSubmit={handleSubmit} className="pb-4 space-y-6">
                <HeroInput 
                    label={t('goals.goalName')}
                    placeholder={t('goals.goalNamePlaceholder')} 
                    value={form.name} 
                    onChange={e => handleFormChange('name', e.target.value)} 
                    required 
                    variant="flat"
                />
                
                <div className="grid grid-cols-2 gap-4">
                    <Field label={t('goals.targetAmount')}>
                        <AmountInput placeholder="10000" value={form.targetAmount} onChange={e => handleFormChange('targetAmount', e.target.value)} required />
                    </Field>
                    <Field label={t('goals.currentAmount')}>
                        <AmountInput placeholder="0.00" value={form.currentAmount} onChange={e => handleFormChange('currentAmount', e.target.value)} />
                    </Field>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                    <Field label={t('goals.deadline')}>
                        <CustomDatePicker
                            value={form.deadline}
                            onChange={(val) => handleFormChange('deadline', val || '')}
                        />
                    </Field>
                    <HeroSelect 
                        label={t('goals.linkedWalletLabel')}
                        placeholder={t('common.none')}
                        selectedKeys={form.walletId ? [form.walletId] : []}
                        onSelectionChange={keys => handleFormChange('walletId', Array.from(keys)[0])}
                        variant="flat"
                    >
                        {wallets.map(a => <SelectItem key={a.id} textValue={a.name}>{a.name}</SelectItem>)}
                    </HeroSelect>
                </div>

                <div className="flex gap-2 justify-end pt-4 border-t border-border">
                    <Button variant="light" onClick={onClose} isDisabled={create.isPending || update.isPending}>{t('common.cancel')}</Button>
                    <Button color="primary" type="submit" className="font-bold" isLoading={create.isPending || update.isPending}>{isEdit ? t('common.saveChanges') : t('goals.createGoal')}</Button>
                </div>
            </form>
        </Modal>
    );
}

function UpdateAmountModal({ open, onClose, goal }) {
    const [amount, setAmount] = useState('');
    const [mode, setMode] = useState('add');
    const [logTransaction, setLogTransaction] = useState(!!goal?.walletId);
    const [transactionDate, setTransactionDate] = useState(toISODate(new Date()));
    const { updateAmount } = useGoalMutations();
    const { create: createTransaction } = useTransactionMutations();
    const toast = useToast();
    const t = useT();
    const fmt = useFormatAmount();
    const currentAmount = Number(goal?.currentAmount || 0);
    const enteredAmount = amount === '' ? 0 : parseMoneyInput(amount);
    const previewAmount = mode === 'add' ? currentAmount + enteredAmount : enteredAmount;
    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            await updateAmount.mutateAsync({ id: goal.id, currentAmount: amount, mode });
            if (mode === 'add' && logTransaction && goal?.walletId) {
                await createTransaction.mutateAsync({
                    amount,
                    type: 'income',
                    walletId: goal.walletId,
                    categoryId: '',
                    contactId: '',
                    tripId: '',
                    description: t('goals.contributionTo', { name: goal.name }),
                    date: transactionDate,
                    isRecurring: false,
                    isDebt: false,
                    toWalletId: '',
                });
            }
            toast(
                mode === 'add'
                    ? t(logTransaction && goal?.walletId ? 'goals.contributionLogged' : 'goals.contributionAdded')
                    : t('goals.progressUpdated'),
                'success',
            );
            onClose();
        }
        catch (err) { toast(err instanceof Error ? err.message : t('goals.amountError'), 'error'); }
    };
    return (
        <Modal open={open} onClose={onClose} title={t('goals.updateTitle')} size="sm">
            <form onSubmit={handleSubmit} className="pb-4 space-y-6">
                <HeroSelect
                    label={t('goals.mode')}
                    selectedKeys={[mode]}
                    onSelectionChange={keys => setMode(Array.from(keys)[0])}
                    variant="flat"
                >
                    <SelectItem key="add" textValue={t('goals.modeAdd')}>{t('goals.modeAdd')}</SelectItem>
                    <SelectItem key="set" textValue={t('goals.modeSet')}>{t('goals.modeSet')}</SelectItem>
                </HeroSelect>
                <Field label={t('goals.currentAmount')}>
                    <AmountInput
                        value={amount}
                        onChange={e => setAmount(e.target.value)}
                        placeholder={t(mode === 'add' ? 'goals.addPlaceholder' : 'goals.setPlaceholder')}
                        required
                    />
                </Field>
                <div className="rounded-2xl border border-primary/15 bg-primary/5 p-4">
                    <p className="text-xs font-semibold text-muted-foreground">
                        {t('goals.preview')}
                    </p>
                    <p className="mt-2 text-lg font-semibold text-foreground">
                        {fmt(currentAmount)} → {fmt(previewAmount)}
                    </p>
                    {goal?.walletId && (
                        <p className="mt-1 text-xs text-muted-foreground">
                            {t('goals.linkedHint')}
                        </p>
                    )}
                </div>
                {goal?.walletId && mode === 'add' && (
                    <div className="space-y-4 rounded-2xl border border-success/15 bg-success/5 p-4">
                        <div className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                id="log-goal-transaction"
                                checked={logTransaction}
                                onChange={(e) => setLogTransaction(e.target.checked)}
                                className="h-4 w-4 accent-[var(--primary)]"
                            />
                            <label htmlFor="log-goal-transaction" className="text-sm font-medium text-muted-foreground">
                                {t('goals.alsoLog')}
                            </label>
                        </div>
                        {logTransaction && (
                            <Field label={t('goals.txDate')}>
                                <CustomDatePicker
                                    value={transactionDate}
                                    onChange={(value) => setTransactionDate(value || toISODate(new Date()))}
                                />
                            </Field>
                        )}
                    </div>
                )}
                <div className="flex gap-2 justify-end pt-4">
                    <Button variant="light" onClick={onClose} isDisabled={updateAmount.isPending || createTransaction.isPending}>{t('common.cancel')}</Button>
                    <Button color="primary" type="submit" className="font-bold" isLoading={updateAmount.isPending || createTransaction.isPending}>
                        {t(mode === 'add' ? 'goals.addContribution' : 'goals.saveTotal')}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}

export function Goals() {
    const location = useLocation();
    const navigate = useNavigate();
    const [modal, setModal] = useState(null);
    const [updateModal, setUpdateModal] = useState(null);
    const [confirmDel, setConfirmDel] = useState(null);
    const [showArchived, setShowArchived] = useState(false);
    const toast = useToast();
    const t = useT();
    const fmt = useFormatAmount();
    const queryClient = useQueryClient();
    const routePrefillGoal = location.state?.prefillGoal || null;

    const {
        data: visibleGoals = [],
        isLoading,
        isError: isVisibleGoalsError,
        error: visibleGoalsError,
    } = useGoals({ excludeStatus: 'archived' });
    const {
        data: archivedGoals = [],
        isError: isArchivedGoalsError,
        error: archivedGoalsError,
    } = useGoals({ status: 'archived' });
    const { data: wallets = [] } = useWallets();
    const { remove, update } = useGoalMutations();
    const walletNameById = React.useMemo(
        () => Object.fromEntries(wallets.map((wallet) => [wallet.id, wallet.name])),
        [wallets],
    );
    const goalsErrorMessage =
        (visibleGoalsError instanceof Error && visibleGoalsError.message) ||
        (archivedGoalsError instanceof Error && archivedGoalsError.message) ||
        t('goals.loadErrorDesc');

    const handleDelete = async () => { try { await remove.mutateAsync(confirmDel); toast(t('goals.deleted'), 'success'); } catch (err) { toast(err instanceof Error ? err.message : t('goals.deleteError'), 'error'); } setConfirmDel(null); };
    const handleArchive = async (g) => {
        const nextStatus = g.status === 'archived' ? 'active' : 'archived';
        try {
            await update.mutateAsync({ id: g.id, status: nextStatus });
            toast(t(nextStatus === 'archived' ? 'goals.archived' : 'goals.restored'), 'success');
        } catch (err) {
            toast(err instanceof Error ? err.message : t('goals.updateError'), 'error');
        }
    };

    const handleGoalModalClose = React.useCallback(() => {
        setModal(null);
        if (routePrefillGoal) {
            navigate(location.pathname, { replace: true, state: null });
        }
    }, [location.pathname, navigate, routePrefillGoal]);

    const totalSaved = visibleGoals.reduce((sum, g) => sum + Number(g.currentAmount || 0), 0);
    const totalTarget = visibleGoals.reduce((sum, g) => sum + Number(g.targetAmount || 0), 0);
    const totalPct = totalTarget > 0 ? Math.round((totalSaved / totalTarget) * 100) : 0;
    const completedCount = visibleGoals.filter((g) => g.percentage >= 100).length;

    const logContribution = (g) => navigate('/transactions', {
        state: {
            openTransaction: {
                amount: '',
                type: 'income',
                walletId: g.walletId,
                categoryId: '',
                contactId: '',
                tripId: '',
                description: t('goals.contributionTo', { name: g.name }),
                date: toISODate(new Date()),
                isRecurring: false,
                isDebt: false,
                toWalletId: '',
            },
        },
    });

    return (
        <div className="space-y-6">
            <PageHeader
                title={t('goals.title')}
                subtitle={t('goals.subtitle')}
                actions={
                    <Button color="primary" startContent={<PlusIcon className="h-4 w-4" />} onClick={() => setModal('new')}>
                        {t('goals.newGoal')}
                    </Button>
                }
            />

            {!isLoading && visibleGoals.length > 0 && (
                <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <Tile inverse className="col-span-2 flex flex-col gap-4">
                        <div className="flex items-center justify-between gap-3">
                            <span className="text-sm font-medium">{t('goals.savedToward')}</span>
                            <span className="text-xs text-inverse-foreground/60">{t('goals.pctOfAll', { pct: totalPct })}</span>
                        </div>
                        <p className="truncate text-3xl font-semibold tabular-nums tracking-tight">
                            <CountUp value={totalSaved} format={fmt} />
                            <span className="text-base font-normal text-inverse-foreground/60"> / {fmt(totalTarget)}</span>
                        </p>
                        <Progress value={Math.min(totalPct, 100)} color="white" size="md" className="bg-white/15" aria-label={t('goals.allProgress')} />
                    </Tile>
                    <div className="rounded-[22px] bg-panel p-4 sm:p-5">
                        <p className="text-sm font-medium">{t('goals.activeGoals')}</p>
                        <p className="mt-6 text-xs text-muted-foreground">{t('goals.inProgress')}</p>
                        <p className="mt-0.5 text-2xl font-semibold tabular-nums tracking-tight">{visibleGoals.length - completedCount}</p>
                    </div>
                    <div className="rounded-[22px] bg-panel p-4 sm:p-5">
                        <p className="text-sm font-medium">{t('goals.reached')}</p>
                        <p className="mt-6 text-xs text-muted-foreground">{t('goals.targetHit')}</p>
                        <p className="mt-0.5 text-2xl font-semibold tabular-nums tracking-tight text-success">{completedCount}</p>
                    </div>
                </div>
            )}

            {isLoading ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {Array(3).fill(0).map((_, i) => <Skeleton key={i} className="h-64 rounded-[22px]" />)}
                </div>
            ) : isVisibleGoalsError || isArchivedGoalsError ? (
                <Tile>
                    <EmptyState
                        icon={ExclamationTriangleIcon}
                        title={t('goals.loadError')}
                        description={goalsErrorMessage}
                        action={
                            <Button color="primary" onClick={() => {
                                queryClient.invalidateQueries({ queryKey: ['goals'] });
                                queryClient.invalidateQueries({ queryKey: ['wallets'] });
                            }}>
                                {t('goals.reload')}
                            </Button>
                        }
                    />
                </Tile>
            ) : visibleGoals.length === 0 ? (
                <Tile>
                    <EmptyState icon={CheckBadgeIcon} title={t('goals.noGoals')} description={t('goals.emptyDesc')} action={<Button color="primary" onClick={() => setModal('new')} startContent={<PlusIcon className="h-4 w-4" />}>{t('goals.createGoal')}</Button>} />
                </Tile>
            ) : (
                <Panel title={t('goals.yours')} subtitle={t('goals.yoursSub')}>
                    <div className="stagger grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {visibleGoals.map(g => {
                            const isCompleted = g.percentage >= 100;
                            const walletName = g.wallet?.name || walletNameById[g.walletId];

                            return (
                                <Tile key={g.id} className="group flex flex-col gap-5">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex min-w-0 items-center gap-2.5">
                                            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${isCompleted ? 'bg-success/15 text-success' : 'bg-primary-3 text-primary'}`}>
                                                <CheckBadgeIcon className="h-4 w-4" />
                                            </span>
                                            <div className="min-w-0">
                                                <h3 className="truncate font-medium leading-tight">{g.name}</h3>
                                                {walletName ? (
                                                    <p className="flex items-center gap-1 truncate text-xs text-muted-foreground"><ArchiveIcon className="h-3 w-3" />{walletName}</p>
                                                ) : (
                                                    <p className="text-xs text-warning">{t('goals.noWallet')}</p>
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex shrink-0 gap-0.5 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                                            <Button isIconOnly size="sm" variant="light" aria-label={t('wallets.editNamed', { name: g.name })} title={t('common.edit')} onClick={() => setModal(g)}>
                                                <PencilIcon className="h-4 w-4 text-muted-foreground" />
                                            </Button>
                                            <Button isIconOnly size="sm" variant="light" color="danger" aria-label={t('wallets.deleteNamed', { name: g.name })} title={t('common.delete')} onClick={() => setConfirmDel(g.id)}>
                                                <TrashIcon className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </div>

                                    <div>
                                        <div className="flex items-end justify-between gap-3">
                                            <p className="truncate text-2xl font-semibold tabular-nums tracking-tight">{fmt(g.currentAmount)}</p>
                                            <span className={`text-sm font-medium tabular-nums ${isCompleted ? 'text-success' : 'text-primary'}`}>{g.percentage}%</span>
                                        </div>
                                        <p className="mt-0.5 text-xs text-muted-foreground">
                                            {t('budgets.ofAmount', { amount: fmt(g.targetAmount) })}
                                            {g.daysLeft !== null && (
                                                <span className={g.daysLeft < 30 ? 'text-destructive' : ''}> · {t('goals.daysLeftN', { n: g.daysLeft })}</span>
                                            )}
                                        </p>
                                        <Progress value={Math.min(g.percentage, 100)} color={isCompleted ? 'success' : 'primary'} size="sm" className="mt-3" aria-label={t('goals.progressNamed', { name: g.name })} />
                                        {g.requiredMonthlySaving && !isCompleted && (
                                            <p className="mt-3 rounded-xl bg-primary-3/60 px-3 py-2 text-xs text-foreground">
                                                {t('goals.saveMonthlyPre')}<span className="font-medium tabular-nums">{fmt(g.requiredMonthlySaving)}</span>{t('goals.saveMonthlyPost')}
                                            </p>
                                        )}
                                        {g.status === 'completed' && (
                                            <Chip size="sm" color="success" className="mt-3">{t('goals.completed')}</Chip>
                                        )}
                                    </div>

                                    <div className="mt-auto flex flex-wrap gap-2 border-t border-border pt-4">
                                        <Button size="sm" color="primary" variant="flat" className="flex-1" startContent={<ArrowPathIcon className="h-4 w-4" />} onClick={() => setUpdateModal(g)}>
                                            {t('goals.modeAdd')}
                                        </Button>
                                        {g.walletId ? (
                                            <Button size="sm" variant="light" onClick={() => logContribution(g)}>{t('goals.logTx')}</Button>
                                        ) : (
                                            <Button size="sm" variant="light" onClick={() => setModal({ mode: 'edit', goal: g })}>{t('goals.linkWallet')}</Button>
                                        )}
                                        <Button size="sm" variant="light" className="text-muted-foreground" onClick={() => handleArchive(g)} isLoading={update.isPending}>
                                            {t('goals.archive')}
                                        </Button>
                                    </div>
                                </Tile>
                            );
                        })}
                    </div>
                </Panel>
            )}

            {archivedGoals.length > 0 && (
                <Panel
                    title={t('goals.archivedCount', { n: archivedGoals.length })}
                    actions={
                        <Button size="sm" color="surface" aria-expanded={showArchived} onPress={() => setShowArchived(s => !s)} endContent={showArchived ? <ChevronUpIcon className="h-4 w-4" /> : <ChevronDownIcon className="h-4 w-4" />}>
                            {t(showArchived ? 'goals.hide' : 'goals.show')}
                        </Button>
                    }
                >
                    {showArchived && (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            {archivedGoals.map(g => (
                                <Tile key={g.id} className="flex items-center justify-between gap-3">
                                    <div className="min-w-0">
                                        <h4 className="truncate text-sm font-medium">{g.name}</h4>
                                        <p className="text-xs tabular-nums text-muted-foreground">{fmt(g.currentAmount)} / {fmt(g.targetAmount)}</p>
                                    </div>
                                    <Button size="sm" variant="light" color="primary" onClick={() => handleArchive(g)} isLoading={update.isPending}>
                                        {t('goals.restore')}
                                    </Button>
                                </Tile>
                            ))}
                        </div>
                    )}
                </Panel>
            )}

            {modal === 'new' && <GoalModal open onClose={handleGoalModalClose} />}
            {!modal && routePrefillGoal && <GoalModal open onClose={handleGoalModalClose} initialValues={routePrefillGoal} />}
            {modal?.mode === 'new' && <GoalModal open onClose={handleGoalModalClose} initialValues={modal.initialValues} />}
            {modal?.mode === 'edit' && <GoalModal open onClose={handleGoalModalClose} goal={modal.goal} />}
            {modal && modal !== 'new' && !modal?.mode && <GoalModal open onClose={handleGoalModalClose} goal={modal} />}
            {updateModal && <UpdateAmountModal key={updateModal.id} open onClose={() => setUpdateModal(null)} goal={updateModal} />}
            <ConfirmModal open={!!confirmDel} title={t('goals.deleteTitle')} description={t('goals.deleteDesc')} onConfirm={handleDelete} onCancel={() => setConfirmDel(null)} />
        </div>
    );
}
