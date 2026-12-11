import { Progress } from "@/components/ui/compat";
import React, { useEffect, useState } from 'react';
import { 
    PlusIcon, 
    PencilIcon, 
    TrashIcon, 
    WalletIcon, 
    CreditCardIcon, 
    ArchiveBoxIcon, 
    ArrowTrendingUpIcon, 
    BanknotesIcon, 
    CurrencyDollarIcon 
} from '@heroicons/react/24/outline';
import { Button } from "@/components/ui/compat";
import { Input as HeroInput } from "@/components/ui/compat";
import { Select as HeroSelect, SelectItem } from "@/components/ui/compat";
import { Skeleton } from "@/components/ui/compat";
import { useCalculatedWallets, useWalletMutations } from '@/features/wallets/hooks';
import { 
    Modal, 
    AmountInput, 
    Field, 
    EmptyState, 
    ConfirmModal
, CountUp, PageHeader, Panel, Tile, ViewToggle, useViewMode } from '@/components/ui';
import { useToast } from '@/components/ui/useToast';
import { useFormatAmount, useT } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/stores/settingsStore';
import { parseMoneyInput } from '@/lib/money';

const WALLET_TYPES = [
    { value: 'checking', icon: WalletIcon },
    { value: 'savings', icon: ArchiveBoxIcon },
    { value: 'cash', icon: BanknotesIcon },
    { value: 'credit', icon: CreditCardIcon },
    { value: 'investment', icon: ArrowTrendingUpIcon },
    { value: 'other', icon: CurrencyDollarIcon },
];

function WalletModal({ open, onClose, wallet }) {
    const isEdit = !!wallet;
    const buildFormState = React.useCallback(() => isEdit
        ? { name: wallet.name, type: wallet.type || 'checking', balance: String(wallet.balance ?? 0) }
        : { name: '', type: 'checking', balance: '0' }
    , [isEdit, wallet]);
    const [form, setForm] = useState(buildFormState);
    const { create, update } = useWalletMutations();
    const toast = useToast();
    const t = useT();

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            const payload = { name: form.name, type: form.type };
            if (isEdit) await update.mutateAsync({ id: wallet.id, ...payload });
            else await create.mutateAsync({ ...payload, balance: parseMoneyInput(form.balance) });
            toast(t(isEdit ? 'wallets.updated' : 'wallets.created'), 'success');
            onClose();
        } catch (err) { toast(err.message || t('common.error'), 'error'); }
    };

    useEffect(() => {
        setForm(buildFormState());
    }, [buildFormState]);

    return (
        <Modal open={open} onClose={onClose} title={isEdit ? t('wallets.editTitle', { name: wallet.name }) : t('wallets.newWallet')}>
            <form onSubmit={handleSubmit} className="space-y-5">
                <HeroInput 
                    label={t('wallets.nameLabel')}
                    placeholder={t('wallets.namePlaceholder')} 
                    value={form.name} 
                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))} 
                    required 
                    variant="flat"
                />

                <HeroSelect
                    label={t('wallets.typeLabel')}
                    selectedKeys={[form.type]}
                    onSelectionChange={keys => setForm(f => ({ ...f, type: Array.from(keys)[0] }))}
                    variant="flat"
                >
                    {WALLET_TYPES.map(wt => <SelectItem key={wt.value} textValue={t(`wallets.types.${wt.value}`)}>{t(`wallets.types.${wt.value}`)}</SelectItem>)}
                </HeroSelect>

                <Field label={t('wallets.openingBalance')}>
                    <AmountInput
                        value={form.balance}
                        onChange={e => setForm(f => ({ ...f, balance: e.target.value }))}
                        isDisabled={isEdit}
                        required={!isEdit}
                    />
                    {isEdit && (
                        <p className="mt-2 text-xs text-muted-foreground">
                            {t('wallets.openingLocked')}
                        </p>
                    )}
                </Field>

                <div className="flex gap-2 justify-end pt-4 border-t border-border">
                    <Button variant="light" onClick={onClose} isDisabled={create.isPending || update.isPending}>{t('common.cancel')}</Button>
                    <Button color="primary" type="submit" isLoading={create.isPending || update.isPending}>{isEdit ? t('common.saveChanges') : t('wallets.createWallet')}</Button>
                </div>
            </form>
        </Modal>
    );
}

export function Wallets() {
    const [modal, setModal] = useState(null); // null | 'new' | wallet object
    const [confirmDel, setConfirmDel] = useState(null);
    const { data: walletsRaw = [], isLoading } = useCalculatedWallets();
    const { remove } = useWalletMutations();
    const toast = useToast();
    const t = useT();
    const fmt = useFormatAmount();
    const { hideBalances, walletOrder } = useSettingsStore();

    const fmtMasked = (amount) => hideBalances ? '***' : fmt(amount);

    const handleDelete = async (wallet) => {
        try {
            await remove.mutateAsync(wallet.id);
            toast(t('wallets.removed'), 'success');
        } catch (err) {
            toast(err instanceof Error && err.message ? err.message : t('wallets.deleteError'), 'error');
        }
        setConfirmDel(null);
    };

    const wallets = [...walletsRaw].sort((a, b) => {
        const indexA = walletOrder?.indexOf(a.id) ?? -1;
        const indexB = walletOrder?.indexOf(b.id) ?? -1;
        if (indexA === -1 && indexB === -1) return 0;
        if (indexA === -1) return 1;
        if (indexB === -1) return -1;
        return indexA - indexB;
    });

    const [viewMode, setViewMode] = useViewMode('wallets');
    const totalBalance = wallets.reduce((s, a) => s + Number(a.liveBalance), 0);
    const assets = wallets.reduce((s, a) => s + Math.max(Number(a.liveBalance), 0), 0);
    const owed = wallets.reduce((s, a) => s + Math.min(Number(a.liveBalance), 0), 0);

    return (
        <div className="space-y-6">
            <PageHeader
                title={t('wallets.title')}
                subtitle={t('wallets.subtitle')}
                actions={
                    <>
                        <Button color="primary" startContent={<PlusIcon className="h-4 w-4" />} onClick={() => setModal('new')}>
                            {t('wallets.newWallet')}
                        </Button>
                    </>
                }
            />

            {wallets.length > 0 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <Tile inverse className="col-span-2 flex flex-col justify-between gap-6 sm:col-span-1">
                        <div className="flex items-center gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10"><WalletIcon className="h-4 w-4" /></span>
                            <span className="text-sm font-medium">{t('wallets.totalBalance')}</span>
                        </div>
                        <div>
                            <p className="text-xs text-inverse-foreground/60">{t(wallets.length === 1 ? 'wallets.activeOne' : 'wallets.active', { n: wallets.length })}</p>
                            <p className="mt-0.5 truncate text-3xl font-semibold tabular-nums tracking-tight"><CountUp value={totalBalance} format={fmtMasked} /></p>
                        </div>
                    </Tile>
                    <div className="rounded-[22px] bg-panel p-4 sm:p-5">
                        <p className="text-sm font-medium">{t('wallets.own')}</p>
                        <p className="mt-4 text-xs text-muted-foreground sm:mt-6">{t('wallets.ownHint')}</p>
                        <p className="mt-0.5 truncate text-xl font-semibold tabular-nums tracking-tight sm:text-2xl">{fmtMasked(assets)}</p>
                    </div>
                    <div className="rounded-[22px] bg-panel p-4 sm:p-5">
                        <p className="text-sm font-medium">{t('wallets.owe')}</p>
                        <p className="mt-4 text-xs text-muted-foreground sm:mt-6">{t('wallets.oweHint')}</p>
                        <p className={`mt-0.5 truncate text-xl font-semibold tabular-nums tracking-tight sm:text-2xl ${owed < 0 ? 'text-destructive' : ''}`}>{fmtMasked(owed)}</p>
                    </div>
                </div>
            )}

            {isLoading ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {Array(4).fill(0).map((_, i) => <Skeleton key={i} className="h-40 rounded-[22px]" />)}
                </div>
            ) : wallets.length === 0 ? (
                <Tile>
                    <EmptyState icon={WalletIcon} title={t('wallets.emptyTitle')}
                        description={t('wallets.emptyDesc')}
                        action={<Button color="primary" onClick={() => setModal('new')} startContent={<PlusIcon className="h-4 w-4" />}>{t('wallets.addFirst')}</Button>} />
                </Tile>
            ) : viewMode === 'list' ? (
                <Panel title={t('wallets.yours')} subtitle={t('wallets.yoursSub')} actions={<ViewToggle value={viewMode} onChange={setViewMode} />}>
                    <Tile className="!p-0 overflow-hidden">
                        <ul className="divide-y divide-border">
                            {wallets.map(acc => {
                                const typeInfo = WALLET_TYPES.find(wt => wt.value === acc.type) || WALLET_TYPES[0];
                                const isNegative = Number(acc.liveBalance) < 0;
                                const Icon = typeInfo.icon;
                                const share = assets > 0 && !isNegative ? (Number(acc.liveBalance) / assets) * 100 : 0;
                                return (
                                    <li key={acc.id} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40 sm:gap-4 sm:px-5">
                                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-3 text-primary">
                                            <Icon className="h-4 w-4" />
                                        </span>
                                        <div className="min-w-0 flex-1 sm:w-48 sm:flex-none">
                                            <p className="truncate font-medium">{acc.name}</p>
                                            <p className="text-xs text-muted-foreground">{t(`wallets.types.${typeInfo.value}`)}</p>
                                        </div>
                                        <div className="hidden min-w-0 flex-1 items-center gap-3 sm:flex">
                                            {share > 0 && (
                                                <>
                                                    <Progress value={Math.min(share, 100)} color="primary" size="sm" className="flex-1" aria-label={t('dashboard.shareLabel', { name: acc.name })} />
                                                    <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">{share.toFixed(0)}%</span>
                                                </>
                                            )}
                                        </div>
                                        <p className={`shrink-0 text-right text-sm font-semibold tabular-nums ${isNegative ? 'text-destructive' : ''}`}>{fmtMasked(acc.liveBalance)}</p>
                                        <div className="flex shrink-0 gap-1 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                                            <Button isIconOnly size="sm" variant="light" aria-label={t('wallets.editNamed', { name: acc.name })} title={t('common.edit')} onClick={() => setModal(acc)}>
                                                <PencilIcon className="h-4 w-4 text-muted-foreground" />
                                            </Button>
                                            <Button isIconOnly size="sm" variant="light" color="danger" aria-label={t('wallets.deleteNamed', { name: acc.name })} title={t('common.delete')} onClick={() => setConfirmDel(acc)}>
                                                <TrashIcon className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    </Tile>
                </Panel>
            ) : (
                <Panel title={t('wallets.yours')} subtitle={t('wallets.yoursSub')} actions={<ViewToggle value={viewMode} onChange={setViewMode} />}>
                    <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {wallets.map(acc => {
                            const typeInfo = WALLET_TYPES.find(wt => wt.value === acc.type) || WALLET_TYPES[0];
                            const isNegative = Number(acc.liveBalance) < 0;
                            const Icon = typeInfo.icon;
                            const share = assets > 0 && !isNegative ? (Number(acc.liveBalance) / assets) * 100 : 0;

                            return (
                                <Tile key={acc.id} className="group flex min-h-[168px] flex-col">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex min-w-0 items-center gap-3">
                                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-3 text-primary">
                                                <Icon className="h-5 w-5" />
                                            </span>
                                            <div className="min-w-0">
                                                <h3 className="truncate font-medium leading-tight">{acc.name}</h3>
                                                <p className="text-xs text-muted-foreground">{t(`wallets.types.${typeInfo.value}`)}</p>
                                            </div>
                                        </div>
                                        {/* Always visible on touch screens; revealed on hover/focus with a mouse. */}
                                        <div className="flex shrink-0 gap-1 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                                            <Button isIconOnly size="sm" variant="light" aria-label={t('wallets.editNamed', { name: acc.name })} title={t('common.edit')} onClick={() => setModal(acc)}>
                                                <PencilIcon className="h-4 w-4 text-muted-foreground" />
                                            </Button>
                                            <Button isIconOnly size="sm" variant="light" color="danger" aria-label={t('wallets.deleteNamed', { name: acc.name })} title={t('common.delete')} onClick={() => setConfirmDel(acc)}>
                                                <TrashIcon className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </div>
                                    <div className="mt-auto pt-6">
                                        <p className={`truncate text-2xl font-semibold tabular-nums tracking-tight ${isNegative ? 'text-destructive' : ''}`}>
                                            {fmtMasked(acc.liveBalance)}
                                        </p>
                                        {share > 0 && (
                                            <div className="mt-3 flex items-center gap-2">
                                                <Progress value={Math.min(share, 100)} color="primary" size="sm" className="flex-1" aria-label={t('dashboard.shareLabel', { name: acc.name })} />
                                                <span className="text-xs tabular-nums text-muted-foreground">{share.toFixed(0)}%</span>
                                            </div>
                                        )}
                                    </div>
                                </Tile>
                            );
                        })}
                    </div>
                </Panel>
            )}

            {modal && (
                <WalletModal open onClose={() => setModal(null)} wallet={modal === 'new' ? null : modal} />
            )}
            <ConfirmModal
                open={!!confirmDel}
                title={t('wallets.removeTitle', { name: confirmDel?.name })}
                description={t('wallets.removeDesc')}
                onConfirm={() => handleDelete(confirmDel)}
                onCancel={() => setConfirmDel(null)}
            />
        </div>
    );
}
