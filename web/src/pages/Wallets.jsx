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
, PageHeader, Panel, Tile, ViewToggle, useViewMode } from '@/components/ui';
import { useToast } from '@/components/ui/useToast';
import { useFormatAmount } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/stores/settingsStore';
import { parseMoneyInput } from '@/lib/money';

const WALLET_TYPES = [
    { value: 'checking', label: 'Checking', icon: WalletIcon },
    { value: 'savings', label: 'Savings', icon: ArchiveBoxIcon },
    { value: 'cash', label: 'Cash', icon: BanknotesIcon },
    { value: 'credit', label: 'Credit Card', icon: CreditCardIcon },
    { value: 'investment', label: 'Investment', icon: ArrowTrendingUpIcon },
    { value: 'other', label: 'Other', icon: CurrencyDollarIcon },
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

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            const payload = { name: form.name, type: form.type };
            if (isEdit) await update.mutateAsync({ id: wallet.id, ...payload });
            else await create.mutateAsync({ ...payload, balance: parseMoneyInput(form.balance) });
            toast(`Wallet ${isEdit ? 'updated' : 'created'}!`, 'success');
            onClose();
        } catch (err) { toast(err.message || 'Error', 'error'); }
    };

    useEffect(() => {
        setForm(buildFormState());
    }, [buildFormState]);

    return (
        <Modal open={open} onClose={onClose} title={isEdit ? `Edit "${wallet.name}"` : 'New wallet'}>
            <form onSubmit={handleSubmit} className="space-y-5">
                <HeroInput 
                    label="Wallet Name"
                    placeholder="e.g. Main Checking" 
                    value={form.name} 
                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))} 
                    required 
                    variant="flat"
                />

                <HeroSelect
                    label="Wallet Type"
                    selectedKeys={[form.type]}
                    onSelectionChange={keys => setForm(f => ({ ...f, type: Array.from(keys)[0] }))}
                    variant="flat"
                >
                    {WALLET_TYPES.map(t => <SelectItem key={t.value} textValue={t.label}>{t.label}</SelectItem>)}
                </HeroSelect>

                <Field label="Opening Balance">
                    <AmountInput
                        value={form.balance}
                        onChange={e => setForm(f => ({ ...f, balance: e.target.value }))}
                        isDisabled={isEdit}
                        required={!isEdit}
                    />
                    {isEdit && (
                        <p className="mt-2 text-xs text-muted-foreground">
                            Opening balance is locked after creation; live balance comes from transactions.
                        </p>
                    )}
                </Field>

                <div className="flex gap-2 justify-end pt-4 border-t border-border">
                    <Button variant="light" onClick={onClose} isDisabled={create.isPending || update.isPending}>Cancel</Button>
                    <Button color="primary" type="submit" isLoading={create.isPending || update.isPending}>{isEdit ? 'Save Changes' : 'Create Wallet'}</Button>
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
    const fmt = useFormatAmount();
    const { hideBalances, walletOrder } = useSettingsStore();

    const fmtMasked = (amount) => hideBalances ? '***' : fmt(amount);

    const handleDelete = async (wallet) => {
        try {
            await remove.mutateAsync(wallet.id);
            toast('Wallet removed', 'success');
        } catch (err) {
            toast(err instanceof Error && err.message ? err.message : 'Error deleting wallet', 'error');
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
                title="Wallets"
                subtitle="Bank accounts, cash, cards and investments"
                actions={
                    <>
                        <Button color="primary" startContent={<PlusIcon className="h-4 w-4" />} onClick={() => setModal('new')}>
                            New wallet
                        </Button>
                    </>
                }
            />

            {wallets.length > 0 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <Tile inverse className="col-span-2 flex flex-col justify-between gap-6 sm:col-span-1">
                        <div className="flex items-center gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10"><WalletIcon className="h-4 w-4" /></span>
                            <span className="text-sm font-medium">Total balance</span>
                        </div>
                        <div>
                            <p className="text-xs text-inverse-foreground/60">{wallets.length} active wallet{wallets.length !== 1 ? 's' : ''}</p>
                            <p className="mt-0.5 truncate text-3xl font-semibold tabular-nums tracking-tight">{fmtMasked(totalBalance)}</p>
                        </div>
                    </Tile>
                    <div className="rounded-[22px] bg-panel p-4 sm:p-5">
                        <p className="text-sm font-medium">What you own</p>
                        <p className="mt-4 text-xs text-muted-foreground sm:mt-6">Wallets above zero</p>
                        <p className="mt-0.5 truncate text-xl font-semibold tabular-nums tracking-tight sm:text-2xl">{fmtMasked(assets)}</p>
                    </div>
                    <div className="rounded-[22px] bg-panel p-4 sm:p-5">
                        <p className="text-sm font-medium">What you owe</p>
                        <p className="mt-4 text-xs text-muted-foreground sm:mt-6">Below zero</p>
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
                    <EmptyState icon={WalletIcon} title="No wallets yet"
                        description="Add your bank accounts, cards and cash to start tracking where your money is."
                        action={<Button color="primary" onClick={() => setModal('new')} startContent={<PlusIcon className="h-4 w-4" />}>Add first wallet</Button>} />
                </Tile>
            ) : viewMode === 'list' ? (
                <Panel title="Your wallets" subtitle="Live balances include every transaction" actions={<ViewToggle value={viewMode} onChange={setViewMode} />}>
                    <Tile className="!p-0 overflow-hidden">
                        <ul className="divide-y divide-border">
                            {wallets.map(acc => {
                                const typeInfo = WALLET_TYPES.find(t => t.value === acc.type) || WALLET_TYPES[0];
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
                                            <p className="text-xs text-muted-foreground">{typeInfo.label}</p>
                                        </div>
                                        <div className="hidden min-w-0 flex-1 items-center gap-3 sm:flex">
                                            {share > 0 && (
                                                <>
                                                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                                                        <div className="h-full rounded-full bg-primary-2" style={{ width: `${Math.min(share, 100)}%` }} />
                                                    </div>
                                                    <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">{share.toFixed(0)}%</span>
                                                </>
                                            )}
                                        </div>
                                        <p className={`shrink-0 text-right text-sm font-semibold tabular-nums ${isNegative ? 'text-destructive' : ''}`}>{fmtMasked(acc.liveBalance)}</p>
                                        <div className="flex shrink-0 gap-1 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                                            <Button isIconOnly size="sm" variant="light" aria-label={`Edit ${acc.name}`} title="Edit" onClick={() => setModal(acc)}>
                                                <PencilIcon className="h-4 w-4 text-muted-foreground" />
                                            </Button>
                                            <Button isIconOnly size="sm" variant="light" color="danger" aria-label={`Delete ${acc.name}`} title="Delete" onClick={() => setConfirmDel(acc)}>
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
                <Panel title="Your wallets" subtitle="Live balances include every transaction" actions={<ViewToggle value={viewMode} onChange={setViewMode} />}>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {wallets.map(acc => {
                            const typeInfo = WALLET_TYPES.find(t => t.value === acc.type) || WALLET_TYPES[0];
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
                                                <p className="text-xs text-muted-foreground">{typeInfo.label}</p>
                                            </div>
                                        </div>
                                        {/* Always visible on touch screens; revealed on hover/focus with a mouse. */}
                                        <div className="flex shrink-0 gap-1 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                                            <Button isIconOnly size="sm" variant="light" aria-label={`Edit ${acc.name}`} title="Edit" onClick={() => setModal(acc)}>
                                                <PencilIcon className="h-4 w-4 text-muted-foreground" />
                                            </Button>
                                            <Button isIconOnly size="sm" variant="light" color="danger" aria-label={`Delete ${acc.name}`} title="Delete" onClick={() => setConfirmDel(acc)}>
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
                                                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                                                    <div className="h-full rounded-full bg-primary-2" style={{ width: `${Math.min(share, 100)}%` }} />
                                                </div>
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
                title={`Remove "${confirmDel?.name}"?`}
                description="The wallet will be hidden from lists and balances. Its past transactions stay in history and still count toward income and expense reports."
                onConfirm={() => handleDelete(confirmDel)}
                onCancel={() => setConfirmDel(null)}
            />
        </div>
    );
}
