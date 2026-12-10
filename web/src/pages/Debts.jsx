import React from 'react';
import { useDebts } from '@/features/contacts/hooks';
import { EmptyState, CountUp, PageHeader, Panel, Tile } from '@/components/ui';
import { UsersIcon, ExclamationCircleIcon, ArrowUpRightIcon, ArrowDownLeftIcon } from '@heroicons/react/24/outline';
import { useFormatAmount, useT } from '@/hooks/useTranslation';
import { Skeleton } from "@/components/ui/compat";

export function Debts() {
    const { data: debts = [], isLoading, error } = useDebts();
    const fmt = useFormatAmount();
    const t = useT();

    if (isLoading) {
         return (
             <div className="space-y-8">
                <Skeleton className="h-10 w-48 rounded-lg" />
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <Skeleton className="col-span-2 h-32 rounded-[22px]" />
                    <Skeleton className="h-32 rounded-[22px]" />
                    <Skeleton className="h-32 rounded-[22px]" />
                </div>
                <Skeleton className="h-64 rounded-[28px]" />
            </div>
         );
    }

    if (error) {
        return (
            <div>
                <div className="flex items-center gap-4 rounded-[22px] bg-destructive/10 p-5 text-destructive">
                    <ExclamationCircleIcon className="h-6 w-6" />
                    <div>
                        <h3 className="font-semibold text-foreground tracking-tight">{t('debts.loadError')}</h3>
                        <p className="text-sm opacity-90">{error.message}</p>
                    </div>
                </div>
            </div>
        );
    }

    const totalOwedToYou = debts.filter(d => d.balance > 0).reduce((s, d) => s + d.balance, 0);
    const totalYouOwe = debts.filter(d => d.balance < 0).reduce((s, d) => s + Math.abs(d.balance), 0);

    const net = totalOwedToYou - totalYouOwe;

    return (
        <div className="space-y-6">
            <PageHeader title={t('debts.title')} subtitle={t('debts.subtitle')} />

            <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Tile inverse className="col-span-2 flex flex-col gap-6">
                    <span className="text-sm font-medium">Net position</span>
                    <div>
                        <p className="text-xs text-inverse-foreground/60">{net >= 0 ? 'Others owe you more than you owe' : 'You owe more than others owe you'}</p>
                        <p className="mt-0.5 truncate text-3xl font-semibold tabular-nums tracking-tight">{net > 0 ? '+' : ''}<CountUp value={net} format={fmt} /></p>
                    </div>
                </Tile>
                <div className="rounded-[22px] bg-panel p-4 sm:p-5">
                    <div className="flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-3 text-primary"><ArrowDownLeftIcon className="h-4 w-4" /></span>
                        <span className="text-sm font-medium">{t('debts.owedToYou')}</span>
                    </div>
                    <p className="mt-5 truncate text-xl font-semibold tabular-nums tracking-tight text-success sm:text-2xl">{fmt(totalOwedToYou)}</p>
                </div>
                <div className="rounded-[22px] bg-panel p-4 sm:p-5">
                    <div className="flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-destructive/10 text-destructive"><ArrowUpRightIcon className="h-4 w-4" /></span>
                        <span className="text-sm font-medium">{t('debts.youOwe')}</span>
                    </div>
                    <p className="mt-5 truncate text-xl font-semibold tabular-nums tracking-tight text-destructive sm:text-2xl">{fmt(totalYouOwe)}</p>
                </div>
            </div>

            <Panel title={t('debts.contact')} subtitle={`${debts.length} ${debts.length === 1 ? 'person' : 'people'}`}>
                <Tile className="!p-2">
                    {debts.length === 0 ? (
                        <EmptyState icon={UsersIcon} title={t('debts.emptyTitle')} description={t('debts.emptyDesc')} />
                    ) : (
                        <ul className="divide-y divide-border">
                            {debts.map((debt) => (
                                <li key={debt.id} className="flex items-center justify-between gap-3 px-2 py-3">
                                    <div className="flex min-w-0 items-center gap-3">
                                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-3 text-sm font-semibold text-primary">
                                            {(debt.name || '?').charAt(0).toUpperCase()}
                                        </span>
                                        <div className="min-w-0">
                                            <p className="truncate font-medium">{debt.name}</p>
                                            <p className="text-xs text-muted-foreground">
                                                {debt.debtTxs.length} {debt.debtTxs.length === 1 ? t('debts.record') : t('debts.recordPlural')}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="shrink-0 text-right">
                                        <p className={`font-semibold tabular-nums ${debt.balance > 0 ? 'text-success' : debt.balance < 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
                                            {debt.balance > 0 ? '+' : ''}{fmt(debt.balance)}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            {debt.balance > 0 ? t('debts.owesYou') : debt.balance < 0 ? t('debts.youOwe') : t('debts.settled')}
                                        </p>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </Tile>
            </Panel>
        </div>
    );
}
