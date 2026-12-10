import React from 'react';
import { useDebts } from '@/features/contacts/hooks';
import { EmptyState, AmountDisplay, GlassCard, PageHeader } from '@/components/ui';
import { UsersIcon, ExclamationCircleIcon, ArrowUpRightIcon, ArrowDownLeftIcon } from '@heroicons/react/24/outline';
import { useFormatAmount, useT } from '@/hooks/useTranslation';
import { Skeleton } from "@/components/ui/compat";
import { Table, TableHeader, TableColumn, TableBody, TableRow, TableCell } from "@/components/ui/compat";
import { Chip } from "@/components/ui/compat";
import { Card } from "@/components/ui/compat";

export function Debts() {
    const { data: debts = [], isLoading, error } = useDebts();
    const fmt = useFormatAmount();
    const t = useT();

    if (isLoading) {
         return (
             <div className="space-y-8">
                <Skeleton className="h-10 w-48 rounded-lg" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <Skeleton className="h-32 rounded-3xl" />
                    <Skeleton className="h-32 rounded-3xl" />
                </div>
                <Skeleton className="h-64 rounded-3xl" />
            </div>
         );
    }

    if (error) {
        return (
            <div>
                <div className="p-6 bg-danger/10 text-danger rounded-3xl flex items-center gap-4 border border-danger/20">
                    <ExclamationCircleIcon className="h-6 w-6" />
                    <div>
                        <h3 className="font-black text-neutral-900 dark:text-white tracking-tight">{t('debts.loadError')}</h3>
                        <p className="text-sm opacity-90">{error.message}</p>
                    </div>
                </div>
            </div>
        );
    }

    const totalOwedToYou = debts.filter(d => d.balance > 0).reduce((s, d) => s + d.balance, 0);
    const totalYouOwe = debts.filter(d => d.balance < 0).reduce((s, d) => s + Math.abs(d.balance), 0);

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            <PageHeader title={t('debts.title')} subtitle={t('debts.subtitle')} />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-primary text-white p-8 rounded-[2rem] shadow-xl shadow-primary/20 relative overflow-hidden flex flex-col justify-end min-h-[160px]">
                    <ArrowDownLeftIcon className="absolute -right-6 -top-6 w-32 h-32 opacity-20 rotate-12" />
                    <p className="text-white/80 font-black uppercase tracking-widest text-xs mb-1">{t('debts.owedToYou')}</p>
                    <h2 className="text-4xl font-black tabular-nums">
                        <AmountDisplay amount={totalOwedToYou} type="income" className="!text-white" />
                    </h2>
                </div>
                
                <div className="bg-danger text-white p-8 rounded-[2rem] shadow-xl shadow-danger/20 relative overflow-hidden flex flex-col justify-end min-h-[160px]">
                    <ArrowUpRightIcon className="absolute -right-6 -top-6 w-32 h-32 opacity-20 -rotate-12" />
                    <p className="text-white/80 font-black uppercase tracking-widest text-xs mb-1">{t('debts.youOwe')}</p>
                    <h2 className="text-4xl font-black tabular-nums">
                        <AmountDisplay amount={totalYouOwe} type="expense" className="!text-white" />
                    </h2>
                </div>
            </div>

            <GlassCard className="p-0 overflow-hidden">
                {debts.length === 0 ? (
                    <EmptyState icon={UsersIcon} title={t('debts.emptyTitle')} description={t('debts.emptyDesc')} />
                ) : (
                    <Table 
                        aria-label="Debts table"
                        removeWrapper
                        className="bg-transparent"
                    >
                        <TableHeader>
                            <TableColumn className="bg-neutral-100/50 dark:bg-neutral-800/50 text-[10px] font-black text-neutral-500 uppercase tracking-widest py-4 px-6">{t('debts.contact')}</TableColumn>
                            <TableColumn className="bg-neutral-100/50 dark:bg-neutral-800/50 text-[10px] font-black text-neutral-500 uppercase tracking-widest py-4 px-6">{t('debts.records')}</TableColumn>
                            <TableColumn className="bg-neutral-100/50 dark:bg-neutral-800/50 text-[10px] font-black text-neutral-500 uppercase tracking-widest py-4 px-6 text-right">{t('debts.balance')}</TableColumn>
                        </TableHeader>
                        <TableBody>
                            {debts.map((debt) => (
                                <TableRow key={debt.id} className="border-b border-white/10 dark:border-neutral-800/20 hover:bg-white/40 dark:hover:bg-white/5 transition-colors">
                                    <TableCell className="py-5 px-6 font-black text-neutral-900 dark:text-white tracking-tight">{debt.name}</TableCell>
                                    <TableCell className="py-5 px-6">
                                        <Chip size="sm" variant="flat" className="font-bold text-[10px] uppercase">
                                            {debt.debtTxs.length} {debt.debtTxs.length === 1 ? t('debts.record') : t('debts.recordPlural')}
                                        </Chip>
                                    </TableCell>
                                    <TableCell className="py-5 px-6 text-right">
                                        <div className="flex flex-col items-end">
                                            <span className={`text-lg font-black tabular-nums ${debt.balance > 0 ? 'text-primary' : debt.balance < 0 ? 'text-danger' : 'text-neutral-500'}`}>
                                                {debt.balance > 0 ? '+' : ''}{fmt(debt.balance)}
                                            </span>
                                            <span className="text-xs font-semibold text-neutral-500 mt-0.5">
                                                {debt.balance > 0 ? t('debts.owesYou') : debt.balance < 0 ? t('debts.youOwe') : t('debts.settled')}
                                            </span>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </GlassCard>
        </div>
    );
}
