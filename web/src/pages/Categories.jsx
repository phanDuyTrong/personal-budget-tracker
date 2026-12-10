import React, { useEffect, useState } from 'react';
import { PlusIcon, PencilIcon, TrashIcon, ChevronRightIcon, ChevronDownIcon, TagIcon } from '@heroicons/react/24/outline';
import { Button } from "@/components/ui/compat";
import { Tabs, Tab } from "@/components/ui/compat";
import { Input as HeroInput } from "@/components/ui/compat";
import { Select as HeroSelect, SelectItem } from "@/components/ui/compat";
import { Skeleton } from "@/components/ui/compat";
import { Tooltip } from "@/components/ui/compat";
import { Chip } from "@/components/ui/compat";
import { Modal as HeroModal, ModalContent, ModalHeader, ModalBody, ModalFooter } from "@/components/ui/compat";
import { useCategories, useCategoryMutations } from '@/features/categories/hooks';
import { Modal, Field, EmptyState, ConfirmModal, DynamicIcon,  PageHeader , Panel, Tile, ViewToggle, useViewMode } from '@/components/ui';
import { useToast } from '@/components/ui/useToast';

const ICONS = [
    'HomeIcon', 'ShoppingCartIcon', 'TruckIcon', 'PaperAirplaneIcon', 'PuzzlePieceIcon', 
    'BeakerIcon', 'BookOpenIcon', 'BriefcaseIcon', 'GiftIcon', 'LightBulbIcon', 
    'DevicePhoneMobileIcon', 'MusicalNoteIcon', 'HeartIcon', 'FaceSmileIcon', 
    'SparklesIcon', 'BanknotesIcon', 'BuildingLibraryIcon', 'CreditCardIcon', 'ChartBarIcon', 'WrenchIcon'
];
const COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6', '#a855f7', '#64748b', '#0ea5e9'];
const DEFAULT_EXPENSE_COLOR = '#64748b';
const DEFAULT_INCOME_COLOR = '#3b82f6';

function colorForCategoryType(type) {
    return type === 'expense' ? DEFAULT_EXPENSE_COLOR : DEFAULT_INCOME_COLOR;
}

function displayCategoryColor(category) {
    return category.color || colorForCategoryType(category.type);
}

function getErrorMessage(err, fallback = 'Error') {
    return err instanceof Error && err.message ? err.message : fallback;
}

function CategoryModal({ open, onClose, category, parentCategory }) {
    const isEdit = !!category;
    const initialType = category?.type || parentCategory?.type || 'expense';
    const buildFormState = React.useCallback(() => (
        isEdit
            ? { name: category.name, icon: category.icon || '', color: category.color || colorForCategoryType(category.type), type: category.type, parentId: category.parent_id || '' }
            : { name: '', icon: '', color: colorForCategoryType(initialType), type: initialType, parentId: parentCategory?.id || '' }
    ), [category, initialType, isEdit, parentCategory?.id]);
    const [form, setForm] = useState(buildFormState);
    const { create, update } = useCategoryMutations();
    const { data: categoryTree = [] } = useCategories();
    const toast = useToast();

    const roots = categoryTree;

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            const payload = {
                ...form,
                parentId: form.parentId || null,
            };
            if (isEdit) await update.mutateAsync({ id: category.id, ...payload });
            else await create.mutateAsync(payload);
            toast(`Category ${isEdit ? 'updated' : 'created'}!`, 'success');
            onClose();
        } catch (err) { toast(getErrorMessage(err), 'error'); }
    };

    useEffect(() => {
        setForm(buildFormState());
    }, [buildFormState]);

    return (
        <Modal open={open} onClose={onClose} title={isEdit ? 'Edit Category' : parentCategory ? `New Sub-category under "${parentCategory.name}"` : 'New Category'}>
            <form onSubmit={handleSubmit} className="pb-4 space-y-6">
                <HeroInput 
                    label="Name"
                    placeholder="Category name" 
                    value={form.name} 
                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))} 
                    required 
                    variant="flat"
                />
                
                <HeroSelect 
                    label="Type"
                    selectedKeys={[form.type]} 
                    onSelectionChange={keys => setForm(f => {
                        const nextType = Array.from(keys)[0];
                        return {
                            ...f,
                            type: nextType,
                            color: nextType === 'expense' ? DEFAULT_EXPENSE_COLOR : (f.color === DEFAULT_EXPENSE_COLOR ? DEFAULT_INCOME_COLOR : f.color),
                        };
                    })}
                    variant="flat"
                    isDisabled={!!parentCategory}
                >
                    <SelectItem key="expense" textValue="Expense">Expense</SelectItem>
                    <SelectItem key="income" textValue="Income">Income</SelectItem>
                </HeroSelect>

                {!parentCategory && !isEdit && (
                    <HeroSelect 
                        label="Parent Category (Optional)"
                        placeholder="None (top-level)"
                        selectedKeys={form.parentId ? [form.parentId] : []}
                        onSelectionChange={keys => setForm(f => ({ ...f, parentId: Array.from(keys)[0] }))}
                        variant="flat"
                    >
                        {roots.map(c => <SelectItem key={c.id} textValue={c.name}>{c.name}</SelectItem>)}
                    </HeroSelect>
                )}

                <div className="space-y-2">
                    <p className="text-sm font-medium text-muted-foreground">Icon</p>
                    <div className="flex flex-wrap gap-2">
                        {ICONS.map(icon => (
                            <button key={icon} type="button" onClick={() => setForm(f => ({ ...f, icon }))} className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all ${form.icon === icon ? 'bg-primary text-white scale-110 shadow-lg' : 'bg-muted text-muted-foreground hover:bg-neutral-200 dark:hover:bg-neutral-700'}`}>
                                <DynamicIcon name={icon} className="h-6 w-6" />
                            </button>
                        ))}
                    </div>
                </div>

                <div className="space-y-2">
                    <p className="text-sm font-medium text-muted-foreground">Color</p>
                    <div className="flex flex-wrap gap-2">
                        {COLORS.map(color => (
                            <button
                                key={color}
                                type="button"
                                onClick={() => setForm(f => ({ ...f, color }))}
                                className="w-8 h-8 rounded-full transition-all hover:scale-110"
                                style={{ background: color, border: form.color === color ? '3px solid white' : 'none', boxShadow: form.color === color ? '0 0 0 2px ' + color : 'none' }}
                            />
                        ))}
                    </div>
                </div>

                <div className="flex gap-2 justify-end pt-4 border-t border-border">
                    <Button variant="light" onClick={onClose}>Cancel</Button>
                    <Button color="primary" type="submit" className="font-bold" isLoading={create.isPending || update.isPending}>{isEdit ? 'Save' : 'Create'}</Button>
                </div>
            </form>
        </Modal>
    );
}

function ReassignModal({ open, onClose, category, onReassign }) {
    const { data: categoryTree = [] } = useCategories();
    const [newId, setNewId] = useState('none');
    const flatCats = categoryTree.flatMap(c => [c, ...(c.children || [])]).filter(c => c.id !== category?.id);
    
    return (
        <Modal open={open} onClose={onClose} title="Reassign Transactions" size="sm">
            <div className="p-6 space-y-6">
                <p className="text-sm text-muted-foreground">"{category?.name}" has linked transactions. Select a new category before deleting:</p>
                <HeroSelect 
                    label="Reassign to"
                    selectedKeys={[newId]}
                    onSelectionChange={keys => setNewId(Array.from(keys)[0])}
                    variant="flat"
                >
                    <SelectItem key="none" textValue="Set to Uncategorized">Set to Uncategorized</SelectItem>
                    {flatCats.map(c => <SelectItem key={c.id} textValue={c.name}>{c.name}</SelectItem>)}
                </HeroSelect>
                <div className="flex gap-2 justify-end pt-4">
                    <Button variant="light" onClick={onClose}>Cancel</Button>
                    <Button color="danger" onClick={() => onReassign(newId === 'none' ? '' : newId)} className="font-bold">Reassign & Delete</Button>
                </div>
            </div>
        </Modal>
    );
}

export function Categories() {
    const [filter, setFilter] = useState('all');
    const [viewMode, setViewMode] = useViewMode('categories');
    const [modal, setModal] = useState(null); // null | 'new' | { category, parentCategory? }
    const [confirmDel, setConfirmDel] = useState(null);
    const [reassignModal, setReassignModal] = useState(null);
    const toast = useToast();

    const { data: categoryTree = [], isLoading } = useCategories();
    const { remove, reassign } = useCategoryMutations();

    const filtered = categoryTree.filter(c => filter === 'all' || c.type === filter);

    const handleDeleteAttempt = async (cat) => {
        try {
            await remove.mutateAsync(cat.id);
            toast('Deleted', 'success');
        } catch (err) {
            const code = err && typeof err === 'object' ? err.code : undefined;
            if (code === 'LINKED_TRANSACTIONS') { setReassignModal(cat); }
            else { toast(getErrorMessage(err), 'error'); }
        }
        setConfirmDel(null);
    };

    const handleReassign = async (newCategoryId) => {
        try {
            await reassign.mutateAsync({ id: reassignModal.id, newCategoryId: newCategoryId || null });
            await remove.mutateAsync(reassignModal.id);
            toast('Category deleted', 'success');
        } catch { toast('Error', 'error'); }
        setReassignModal(null);
    };

    const reveal = 'transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100';

    return (
        <div className="space-y-6">
            <PageHeader
                title="Categories"
                subtitle="How your income and spending are grouped"
                actions={
                    <>
                        <Tabs selectedKey={filter} onSelectionChange={setFilter} aria-label="Category type" className="bg-card">
                            <Tab key="all" title="All" />
                            <Tab key="expense" title="Expense" />
                            <Tab key="income" title="Income" />
                        </Tabs>
                        <Button color="primary" startContent={<PlusIcon className="h-4 w-4" />} onClick={() => setModal({ category: null, parentCategory: null })}>
                            New category
                        </Button>
                    </>
                }
            />

            {isLoading ? (
                <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">{Array(4).fill(0).map((_, i) => <Skeleton key={i} className="h-40 rounded-[22px]" />)}</div>
            ) : filtered.length === 0 ? (
                <Tile>
                    <EmptyState icon={TagIcon} title="No categories" description="Add categories to organize your transactions." action={<Button color="primary" onClick={() => setModal({ category: null, parentCategory: null })} startContent={<PlusIcon className="h-4 w-4" />}>Add category</Button>} />
                </Tile>
            ) : viewMode === 'list' ? (
                <Panel title={`${filtered.length} groups`} subtitle="Sub-categories sit inside their group" actions={<ViewToggle value={viewMode} onChange={setViewMode} />}>
                    <Tile className="!p-0 overflow-hidden">
                        <ul className="divide-y divide-border">
                            {filtered.map(cat => (
                                <li key={cat.id}>
                                    <div className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40 sm:px-5">
                                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: `${displayCategoryColor(cat)}1f`, color: displayCategoryColor(cat) }}>
                                            <DynamicIcon name={cat.icon} className="h-4 w-4" />
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate font-medium">{cat.name}</p>
                                            <p className="text-xs text-muted-foreground">{(cat.children || []).length} sub-categor{(cat.children || []).length === 1 ? 'y' : 'ies'}</p>
                                        </div>
                                        <span className={`hidden rounded-full px-2.5 py-0.5 text-xs font-medium sm:inline ${cat.type === 'income' ? 'bg-success/10 text-success' : 'bg-destructive/10 text-destructive'}`}>
                                            {cat.type === 'income' ? 'Income' : 'Expense'}
                                        </span>
                                        <div className={`flex shrink-0 gap-0.5 ${reveal}`}>
                                            <Button isIconOnly size="sm" variant="light" color="primary" aria-label={`Add sub-category to ${cat.name}`} title="Add sub-category" onClick={() => setModal({ category: null, parentCategory: cat })}>
                                                <PlusIcon className="h-4 w-4" />
                                            </Button>
                                            <Button isIconOnly size="sm" variant="light" aria-label={`Edit ${cat.name}`} title="Edit" onClick={() => setModal({ category: cat, parentCategory: null })}>
                                                <PencilIcon className="h-4 w-4 text-muted-foreground" />
                                            </Button>
                                            <Button isIconOnly size="sm" variant="light" color="danger" aria-label={`Delete ${cat.name}`} title="Delete" onClick={() => setConfirmDel(cat)}>
                                                <TrashIcon className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </div>
                                    {(cat.children || []).map(sub => (
                                        <div key={sub.id} className="group flex items-center gap-3 py-2 pl-14 pr-4 transition-colors hover:bg-muted/40 sm:pl-[68px] sm:pr-5">
                                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: `${displayCategoryColor(sub)}1f`, color: displayCategoryColor(sub) }}>
                                                <DynamicIcon name={sub.icon} className="h-3.5 w-3.5" />
                                            </span>
                                            <span className="min-w-0 flex-1 truncate text-sm">{sub.name}</span>
                                            <div className={`flex shrink-0 gap-0.5 ${reveal}`}>
                                                <Button isIconOnly size="sm" variant="light" aria-label={`Edit ${sub.name}`} title="Edit" onClick={() => setModal({ category: sub, parentCategory: null })}>
                                                    <PencilIcon className="h-4 w-4 text-muted-foreground" />
                                                </Button>
                                                <Button isIconOnly size="sm" variant="light" color="danger" aria-label={`Delete ${sub.name}`} title="Delete" onClick={() => setConfirmDel(sub)}>
                                                    <TrashIcon className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        </div>
                                    ))}
                                </li>
                            ))}
                        </ul>
                    </Tile>
                </Panel>
            ) : (
                <Panel title={`${filtered.length} groups`} subtitle="Sub-categories sit inside their group" actions={<ViewToggle value={viewMode} onChange={setViewMode} />}>
                    <div className="stagger grid grid-cols-1 items-start gap-3 xl:grid-cols-2">
                        {filtered.map(cat => (
                            <Tile key={cat.id} className="space-y-4">
                                <div className="group flex items-center gap-3">
                                    <span
                                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                                        style={{ backgroundColor: `${displayCategoryColor(cat)}1f`, color: displayCategoryColor(cat) }}
                                    >
                                        <DynamicIcon name={cat.icon} className="h-5 w-5" />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <h3 className="truncate font-medium">{cat.name}</h3>
                                        <p className="text-xs text-muted-foreground">
                                            <span className={cat.type === 'income' ? 'text-success' : 'text-destructive'}>{cat.type === 'income' ? 'Income' : 'Expense'}</span>
                                            {' · '}{(cat.children || []).length} sub-categor{(cat.children || []).length === 1 ? 'y' : 'ies'}
                                        </p>
                                    </div>
                                    <div className={`flex shrink-0 gap-0.5 ${reveal}`}>
                                        <Button isIconOnly size="sm" variant="light" color="primary" aria-label={`Add sub-category to ${cat.name}`} title="Add sub-category" onClick={() => setModal({ category: null, parentCategory: cat })}>
                                            <PlusIcon className="h-4 w-4" />
                                        </Button>
                                        <Button isIconOnly size="sm" variant="light" aria-label={`Edit ${cat.name}`} title="Edit" onClick={() => setModal({ category: cat, parentCategory: null })}>
                                            <PencilIcon className="h-4 w-4 text-muted-foreground" />
                                        </Button>
                                        <Button isIconOnly size="sm" variant="light" color="danger" aria-label={`Delete ${cat.name}`} title="Delete" onClick={() => setConfirmDel(cat)}>
                                            <TrashIcon className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </div>

                                {(cat.children || []).length > 0 && (
                                    <ul className="grid grid-cols-1 gap-1 rounded-2xl bg-muted p-1.5 sm:grid-cols-2">
                                        {cat.children.map(sub => (
                                            <li key={sub.id} className="group flex items-center gap-2.5 rounded-xl bg-card py-1.5 pl-1.5 pr-1">
                                                <span
                                                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                                                    style={{ backgroundColor: `${displayCategoryColor(sub)}1f`, color: displayCategoryColor(sub) }}
                                                >
                                                    <DynamicIcon name={sub.icon} className="h-3.5 w-3.5" />
                                                </span>
                                                <span className="min-w-0 flex-1 truncate text-sm">{sub.name}</span>
                                                <div className={`flex shrink-0 ${reveal}`}>
                                                    <Button isIconOnly size="sm" variant="light" className="h-7 w-7" aria-label={`Edit ${sub.name}`} title="Edit" onClick={() => setModal({ category: sub, parentCategory: null })}>
                                                        <PencilIcon className="h-3.5 w-3.5 text-muted-foreground" />
                                                    </Button>
                                                    <Button isIconOnly size="sm" variant="light" color="danger" className="h-7 w-7" aria-label={`Delete ${sub.name}`} title="Delete" onClick={() => setConfirmDel(sub)}>
                                                        <TrashIcon className="h-3.5 w-3.5" />
                                                    </Button>
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </Tile>
                        ))}
                    </div>
                </Panel>
            )}

            {modal !== null && <CategoryModal open onClose={() => setModal(null)} category={modal.category} parentCategory={modal.parentCategory} />}
            <ConfirmModal open={!!confirmDel} title={`Delete "${confirmDel?.name}"?`} description="If transactions use this category, you'll be prompted to reassign them." onConfirm={() => handleDeleteAttempt(confirmDel)} onCancel={() => setConfirmDel(null)} />
            {reassignModal && <ReassignModal key={reassignModal.id} open category={reassignModal} onClose={() => setReassignModal(null)} onReassign={handleReassign} />}
        </div>
    );
}
